import { LocalGameController } from '../src/controller';
import type { Scheduler } from '../src/controller';
import { resolveSelection, completeTakeARound } from '../src/selection';
import type { Token } from '../src/selection';
import { ENGINE_VERSION } from '../src/controller/engineInfo';
import type { Action } from 'gog-engine';
import fs from 'fs';
import path from 'path';

/** A manual scheduler: timers only run when the test says so. */
class ManualScheduler implements Scheduler {
  private next = 1;
  readonly timers = new Map<number, { fn: () => void; ms: number }>();
  setTimeout(fn: () => void, ms: number): unknown {
    const id = this.next++;
    this.timers.set(id, { fn, ms });
    return id;
  }
  clearTimeout(handle: unknown): void {
    this.timers.delete(handle as number);
  }
  runNext(): boolean {
    const first = this.timers.keys().next();
    if (first.done) return false;
    const t = this.timers.get(first.value)!;
    this.timers.delete(first.value);
    t.fn();
    return true;
  }
}

describe('LocalGameController', () => {
  it('plays every game with the thief rule cancelled, because it is always against the bot', () => {
    const controller = new LocalGameController({ botCount: 3, botLevel: 'easy', seed: 77, scheduler: new ManualScheduler() });
    expect(controller.getView().config.thiefRule).toBe('off');
    controller.dispose();
  });

  it.each([3, 4, 5, 6] as const)('plays a full game against %i bots with a scripted first-legal-action human', (botCount) => {
    const scheduler = new ManualScheduler();
    const controller = new LocalGameController({ botCount, botLevel: 'medium', seed: 100 + botCount, totalRounds: 2, scheduler });
    let steps = 0;
    while (controller.getView().phase !== 'GAME_OVER') {
      if (++steps > 20000) throw new Error('game did not finish');
      const legal = controller.getLegalActions();
      if (legal.length > 0) {
        const result = controller.submit(legal[0]!);
        if (!result.ok) throw new Error(result.error);
      } else {
        expect(scheduler.runNext()).toBe(true);
      }
    }
    const view = controller.getView();
    expect(view.winners.length).toBeGreaterThan(0);
    expect(view.history).toHaveLength(2);
    controller.dispose();
  });

  it('plays a full game with the real selection logic and timers at zero delay', async () => {
    const controller = new LocalGameController({ botCount: 4, botLevel: 'hard', seed: 5, totalRounds: 1, delayScale: 0 });
    for (let i = 0; i < 5000 && controller.getView().phase !== 'GAME_OVER'; i++) {
      const legal = controller.getLegalActions();
      if (legal.length === 0) {
        await new Promise((r) => setTimeout(r, 0));
        continue;
      }
      const sel = legal.filter((a) => a.type === 'RESOLVE_COMMAND' || a.type === 'SWAP_AND_SEE_DECISION' || a.type === 'GUESS_THIEF');
      let action: Action = legal[0]!;
      if (sel.length > 0) {
        const full = completeTakeARound(sel, controller.getView().hands.map((h) => h.length));
        let chosen: Token[] = [];
        for (let k = 0; k < 12; k++) {
          const step = resolveSelection(full, chosen);
          if (step.kind === 'done') {
            action = step.action;
            break;
          }
          if (step.kind === 'none') throw new Error('stuck selection');
          chosen = [...chosen, step.options[step.options.length - 1]!];
        }
      }
      const r = controller.submit(action);
      expect(r).toEqual({ ok: true });
    }
    expect(controller.getView().phase).toBe('GAME_OVER');
    controller.dispose();
  });

  it('applies a bot move only after its suggested delay and never blocks', () => {
    const scheduler = new ManualScheduler();
    const controller = new LocalGameController({ botCount: 3, botLevel: 'easy', seed: 9, scheduler });
    // Make the bot the one to act: the human draws and discards (or keeps) until a bot has a pending timer.
    for (let i = 0; i < 20 && scheduler.timers.size === 0; i++) {
      const legal = controller.getLegalActions();
      controller.submit(legal.find((a) => a.type === 'DRAW') ?? legal.find((a) => a.type === 'DISCARD_DRAWN') ?? legal.find((a) => a.type === 'SKIP_COMMAND') ?? legal[0]!);
    }
    expect(scheduler.timers.size).toBe(1);
    const [timer] = [...scheduler.timers.values()];
    expect(timer!.ms).toBeGreaterThan(0);
    const before = controller.getView();
    expect(controller.getView()).toBe(before); // stable snapshot until something changes
    let notified = 0;
    controller.subscribe(() => notified++);
    scheduler.runNext();
    expect(notified).toBeGreaterThan(0);
    expect(controller.getView()).not.toBe(before);
    controller.dispose();
  });

  it('cancels pending timers on dispose and refuses further actions', () => {
    const scheduler = new ManualScheduler();
    const controller = new LocalGameController({ botCount: 3, botLevel: 'easy', seed: 9, scheduler });
    for (let i = 0; i < 20 && scheduler.timers.size === 0; i++) {
      const legal = controller.getLegalActions();
      controller.submit(legal.find((a) => a.type === 'DRAW') ?? legal.find((a) => a.type === 'DISCARD_DRAWN') ?? legal.find((a) => a.type === 'SKIP_COMMAND') ?? legal[0]!);
    }
    expect(scheduler.timers.size).toBe(1);
    controller.dispose();
    expect(scheduler.timers.size).toBe(0);
    expect(controller.submit({ type: 'DRAW' }).ok).toBe(false);
  });

  it('returns an error for an illegal action and leaves the game unchanged', () => {
    const controller = new LocalGameController({ botCount: 3, botLevel: 'easy', seed: 3, scheduler: new ManualScheduler() });
    const before = controller.getView();
    const result = controller.submit({ type: 'DISCARD_DRAWN' });
    expect(result.ok).toBe(false);
    expect(controller.getView()).toBe(before);
    controller.dispose();
  });

  it('shows the human only events visible to seat 0 and never hidden cards of others', () => {
    const scheduler = new ManualScheduler();
    const controller = new LocalGameController({ botCount: 4, botLevel: 'medium', seed: 21, totalRounds: 1, scheduler });
    for (let i = 0; i < 400 && controller.getView().phase !== 'GAME_OVER'; i++) {
      const legal = controller.getLegalActions();
      if (legal.length > 0) controller.submit(legal[0]!);
      else scheduler.runNext();
    }
    for (const e of controller.recentEvents()) {
      expect(e.visibleTo === 'all' || e.visibleTo.includes(0)).toBe(true);
    }
    const view = controller.getView();
    expect(JSON.stringify(view)).not.toContain('rngState');
    controller.dispose();
  });

  it('keeps ENGINE_VERSION in sync with the engine package.json', () => {
    const pkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../engine/package.json'), 'utf8')) as { version: string };
    expect(ENGINE_VERSION).toBe(pkg.version);
  });
});
