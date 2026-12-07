/**
 * Static guard: every <Modal> in app/ and src/ renders a close control, so no
 * sheet can trap the user (the owner's "a sheet that I can't close", 2026-12-08).
 *
 * A close control is one of:
 *   - <SheetCloseButton …> (src/ui/SheetCloseButton.tsx — the shared 44pt ×;
 *     the loans SheetFrame uses it, so every loan sheet is covered);
 *   - an element whose testID ends in "-close", "-cancel" or "-dismiss".
 * It may sit inside the <Modal>…</Modal> block itself or in a component that
 * block renders (one import level: e.g. pending.tsx's Modal renders
 * EditTransactionSheet, which carries "edit-close").
 *
 * Exceptions live in ALLOW, each with its reason. A stale entry fails too.
 */
import * as fs from 'fs';
import * as path from 'path';

const ROOT = path.resolve(__dirname, '../../..');

const ALLOW: Record<string, string> = {
  'src/ui/MicHoldHint.tsx':
    'A one-time full-screen tooltip, not a sheet: the whole screen is the dismiss target and it says "tap anywhere to dismiss".',
};

const CLOSE = /<SheetCloseButton\b|testID=\{?\s*["'`][^"'`\n]*-(?:close|cancel|dismiss)["'`]/;

function walk(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === '__tests__' || e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.tsx$/.test(e.name) && !/\.test\.tsx$/.test(e.name)) out.push(p);
  }
  return out;
}

/** Map of imported identifier → resolved file, for relative and "@/" imports. */
function importsOf(file: string, src: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /import\s+(?:type\s+)?([\s\S]*?)\s+from\s+['"]([^'"]+)['"]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    const [, what, spec] = m;
    let base: string | null = null;
    if (spec.startsWith('.')) base = path.resolve(path.dirname(file), spec);
    else if (spec.startsWith('@/')) base = path.join(ROOT, spec.slice(2));
    if (!base) continue;
    const resolved = [`${base}.tsx`, `${base}.ts`, path.join(base, 'index.ts'), path.join(base, 'index.tsx')].find((f) =>
      fs.existsSync(f),
    );
    if (!resolved) continue;
    const names = what
      .replace(/[{}]/g, ',')
      .split(',')
      .map((s) => s.trim().split(/\s+as\s+/).pop()!.trim())
      .filter(Boolean);
    for (const n of names) out[n] = resolved;
  }
  return out;
}

export interface ModalFinding {
  file: string;
  line: number;
}

/** Every <Modal> block in `src` (of `file`) with no close control. */
export function modalsWithoutClose(file: string, src: string): ModalFinding[] {
  const bad: ModalFinding[] = [];
  const imports = importsOf(file, src);
  const re = /<Modal\b/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    const end = src.indexOf('</Modal>', m.index);
    const block = src.slice(m.index, end === -1 ? undefined : end);
    if (CLOSE.test(block)) continue;
    const rendered = new Set([...block.matchAll(/<([A-Z]\w*)/g)].map((x) => x[1]));
    const viaChild = [...rendered].some((name) => {
      const f = imports[name];
      return f !== undefined && f !== file && CLOSE.test(fs.readFileSync(f, 'utf8'));
    });
    if (!viaChild) bad.push({ file: path.relative(ROOT, file), line: src.slice(0, m.index).split('\n').length });
  }
  return bad;
}

const files = [...walk(path.join(ROOT, 'app')), ...walk(path.join(ROOT, 'src'))];

it('every <Modal> in app/ and src/ renders a close control (or is allow-listed with a reason)', () => {
  const bad = files
    .filter((f) => !(path.relative(ROOT, f) in ALLOW))
    .flatMap((f) => modalsWithoutClose(f, fs.readFileSync(f, 'utf8')));
  expect(bad).toEqual([]);
});

it('the sweep actually finds the app’s sheets (guards the guard)', () => {
  const withModal = files.filter((f) => /<Modal\b/.test(fs.readFileSync(f, 'utf8'))).map((f) => path.relative(ROOT, f));
  expect(withModal).toEqual(
    expect.arrayContaining([
      'src/features/loans/LoanSheets.tsx',
      'app/(tabs)/pending.tsx',
      'app/(tabs)/transactions.tsx',
      'src/ui/MonthPicker.tsx',
    ]),
  );
});

it('allow-list entries are real, still have a <Modal>, and give a reason', () => {
  for (const [rel, reason] of Object.entries(ALLOW)) {
    const f = path.join(ROOT, rel);
    expect(fs.existsSync(f)).toBe(true);
    expect(fs.readFileSync(f, 'utf8')).toMatch(/<Modal\b/);
    expect(reason.length).toBeGreaterThan(20);
  }
});

it('a sheet whose only way out is the backdrop is caught', () => {
  const file = path.join(ROOT, 'src/features/fake/Sheet.tsx');
  const src = `
    export function S({ onClose }) {
      return (
        <Modal visible transparent onRequestClose={onClose}>
          <Pressable onPress={onClose} />
          <View><Text>Title</Text></View>
        </Modal>
      );
    }`;
  expect(modalsWithoutClose(file, src)).toEqual([{ file: 'src/features/fake/Sheet.tsx', line: 4 }]);
  expect(modalsWithoutClose(file, src.replace('<View>', '<SheetCloseButton testID="s-close" onPress={onClose} /><View>'))).toEqual([]);
});
