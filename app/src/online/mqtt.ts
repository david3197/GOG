/**
 * A very small MQTT 3.1.1 client over a WebSocket, with no dependencies, so the web build and React Native can both
 * reach the public relay that carries the online rooms. Only what the rooms need: connect, subscribe (with `+` and `#`
 * wildcards), publish (QoS 0, optional retain), and a keepalive. It reconnects on its own and resubscribes.
 */
export type MessageHandler = (topic: string, payload: string) => void;

const text = new TextEncoder();
const decoder = new TextDecoder();

function encodeLength(n: number): number[] {
  const out: number[] = [];
  let v = n;
  do {
    let b = v % 128;
    v = Math.floor(v / 128);
    if (v > 0) b |= 0x80;
    out.push(b);
  } while (v > 0);
  return out;
}

function encodeString(s: string): number[] {
  const bytes = text.encode(s);
  return [bytes.length >> 8, bytes.length & 0xff, ...bytes];
}

function packet(header: number, body: number[]): Uint8Array {
  return new Uint8Array([header, ...encodeLength(body.length), ...body]);
}

/** True when `topic` matches the subscription `filter`, which may use `+` (one level) and `#` (the rest). */
export function topicMatches(filter: string, topic: string): boolean {
  const f = filter.split('/');
  const t = topic.split('/');
  for (let i = 0; i < f.length; i++) {
    if (f[i] === '#') return true;
    if (i >= t.length) return false;
    if (f[i] !== '+' && f[i] !== t[i]) return false;
  }
  return f.length === t.length;
}

interface Frame {
  bytes: Uint8Array;
  length: number;
}

export class MqttConnection {
  private ws: WebSocket | null = null;
  private buffer = new Uint8Array(0);
  private readonly subs = new Map<string, Set<MessageHandler>>();
  private connected = false;
  private stopped = false;
  private ping: ReturnType<typeof setInterval> | null = null;
  private retry: ReturnType<typeof setTimeout> | null = null;
  private nextId = 1;
  private fails = 0;

  constructor(private readonly url: string) {
    this.open();
  }

  /** Resolves once the broker accepted the connection, waiting through the retries; throws when it never does. */
  async ready(timeoutMs = 15_000): Promise<void> {
    if (this.connected) return;
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
      await new Promise((r) => setTimeout(r, 120));
      if (this.connected) return;
    }
    throw new Error('relay unreachable');
  }

  private open(): void {
    if (this.stopped) return;
    let ws: WebSocket;
    try {
      ws = new WebSocket(this.url, 'mqtt');
    } catch (e) {
      this.scheduleRetry();
      return;
    }
    ws.binaryType = 'arraybuffer';
    this.ws = ws;
    ws.onopen = () => {
      const clientId = `gog-${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
      const body = [...encodeString('MQTT'), 4, 0x02, 0, 60, ...encodeString(clientId)];
      this.send(packet(0x10, body));
    };
    ws.onerror = () => {
      // The close handler does the retry.
    };
    ws.onclose = () => {
      this.connected = false;
      this.clearPing();
      this.ws = null;
      this.scheduleRetry();
    };
    ws.onmessage = (ev: MessageEvent) => {
      const data = ev.data;
      const chunk = data instanceof ArrayBuffer ? new Uint8Array(data) : new Uint8Array(0);
      if (chunk.length === 0) return;
      const merged = new Uint8Array(this.buffer.length + chunk.length);
      merged.set(this.buffer, 0);
      merged.set(chunk, this.buffer.length);
      this.buffer = merged;
      this.drain();
    };
  }

  private scheduleRetry(): void {
    if (this.stopped || this.retry) return;
    this.fails += 1;
    const wait = Math.min(5000, 600 * this.fails);
    this.retry = setTimeout(() => {
      this.retry = null;
      this.open();
    }, wait);
  }

  private clearPing(): void {
    if (this.ping) clearInterval(this.ping);
    this.ping = null;
  }

  private send(bytes: Uint8Array): void {
    const ws = this.ws;
    if (!ws || ws.readyState !== 1) return;
    ws.send(bytes);
  }

  /** Reads as many whole packets as the buffer holds. */
  private drain(): void {
    for (;;) {
      const frame = this.take();
      if (!frame) return;
      this.handle(frame.bytes.subarray(0, frame.length));
    }
  }

  private take(): Frame | null {
    const buf = this.buffer;
    if (buf.length < 2) return null;
    let multiplier = 1;
    let length = 0;
    let i = 1;
    let byte = 0;
    do {
      if (i >= buf.length) return null;
      byte = buf[i];
      length += (byte & 0x7f) * multiplier;
      multiplier *= 128;
      i += 1;
      if (multiplier > 128 * 128 * 128) return null;
    } while ((byte & 0x80) !== 0);
    const total = i + length;
    if (buf.length < total) return null;
    this.buffer = buf.subarray(total);
    return { bytes: buf, length: total };
  }

  private handle(bytes: Uint8Array): void {
    const type = bytes[0] >> 4;
    if (type === 2) {
      // CONNACK
      if (bytes[3] !== 0) {
        this.ws?.close();
        return;
      }
      this.connected = true;
      this.fails = 0;
      this.clearPing();
      this.ping = setInterval(() => this.send(new Uint8Array([0xc0, 0x00])), 25_000);
      for (const filter of this.subs.keys()) this.sendSubscribe(filter);
      return;
    }
    if (type === 3) {
      // PUBLISH: skip the fixed header byte and the remaining-length field before the topic.
      const qos = (bytes[0] >> 1) & 0x03;
      let i = 1;
      while (i < bytes.length && (bytes[i] & 0x80) !== 0) i += 1;
      i += 1;
      const len = (bytes[i] << 8) | bytes[i + 1];
      i += 2;
      const topic = decoder.decode(bytes.subarray(i, i + len));
      i += len;
      if (qos > 0) i += 2;
      const payload = decoder.decode(bytes.subarray(i));
      this.deliver(topic, payload);
    }
  }

  private deliver(topic: string, payload: string): void {
    for (const [filter, handlers] of this.subs) {
      if (!topicMatches(filter, topic)) continue;
      for (const h of [...handlers]) {
        try {
          h(topic, payload);
        } catch {
          // A handler that throws must not stop the others.
        }
      }
    }
  }

  private sendSubscribe(filter: string): void {
    const id = this.nextId++ & 0xffff;
    this.send(packet(0x82, [id >> 8, id & 0xff, ...encodeString(filter), 0]));
  }

  subscribe(filter: string, handler: MessageHandler): () => void {
    let set = this.subs.get(filter);
    if (!set) {
      set = new Set();
      this.subs.set(filter, set);
      if (this.connected) this.sendSubscribe(filter);
    }
    set.add(handler);
    return () => {
      const handlers = this.subs.get(filter);
      if (!handlers) return;
      handlers.delete(handler);
      if (handlers.size === 0) this.subs.delete(filter);
    };
  }

  async publish(topic: string, payload: string, retain = false): Promise<void> {
    await this.ready();
    const body = [...encodeString(topic), ...text.encode(payload)];
    this.send(packet(retain ? 0x31 : 0x30, body));
  }

  close(): void {
    this.stopped = true;
    this.clearPing();
    if (this.retry) clearTimeout(this.retry);
    this.retry = null;
    this.subs.clear();
    try {
      this.ws?.close();
    } catch {
      // Already closed.
    }
  }
}
