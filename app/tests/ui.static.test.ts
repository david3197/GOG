import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(__dirname, '..');
const FORBIDDEN = ['createGame', 'applyAction', 'getLegalActions', 'getPlayerView', 'chooseBotAction'];

function listSources(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listSources(full));
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

const files = [...listSources(path.join(ROOT, 'app')), ...listSources(path.join(ROOT, 'src/ui'))];

/** Every import statement that names the engine, with its text. */
function engineImports(source: string): string[] {
  const found: string[] = [];
  const re = /(?:import|export)\s+(?:type\s+)?[^;]*?from\s+['"]gog-engine['"]|import\s+['"]gog-engine['"]|require\(\s*['"]gog-engine['"]\s*\)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source)) !== null) found.push(m[0]);
  return found;
}

describe('UI sources never touch the engine at runtime', () => {
  it('finds the UI sources', () => {
    expect(files.length).toBeGreaterThan(10);
  });

  it.each(files.map((f) => [path.relative(ROOT, f), f]))('%s imports gog-engine only as types', (_name, file) => {
    const source = fs.readFileSync(file as string, 'utf8');
    for (const statement of engineImports(source)) {
      expect(statement).toMatch(/^(import|export)\s+type\s/);
    }
  });

  it.each(files.map((f) => [path.relative(ROOT, f), f]))('%s never calls an engine function', (_name, file) => {
    const source = fs.readFileSync(file as string, 'utf8');
    for (const name of FORBIDDEN) {
      expect(new RegExp(`(?<![.\\w])${name}\\b`).test(source)).toBe(false);
    }
  });

  it('does not import the controller implementation or engine internals from the UI', () => {
    for (const file of files) {
      const source = fs.readFileSync(file, 'utf8');
      expect(/from\s+['"][^'"]*LocalGameController['"]/.test(source)).toBe(false);
      expect(/from\s+['"][^'"]*engine\/src/.test(source)).toBe(false);
    }
  });
});
