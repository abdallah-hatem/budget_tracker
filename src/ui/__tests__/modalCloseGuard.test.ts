/**
 * Static guard: every <Modal> in app/ and src/ renders a close control, so no
 * sheet can trap the user (the owner's "a sheet that I can't close", 2026-12-08).
 *
 * A close control is a PRESSABLE element with an onPress:
 *   - <SheetCloseButton … onPress=…> (src/ui/SheetCloseButton.tsx — its testID
 *     is typed to end in "-close"; the loans SheetFrame uses it), or
 *   - <Pressable | PressableScale | TouchableOpacity … onPress=… testID="…-close">
 *     (or "-cancel" / "-dismiss").
 * It must be inside the Modal's own JSX block (<Modal …>…</Modal>), or inside
 * the body of the specific component that block renders (the same-named
 * export of the imported file, or a function of the same file) — one level,
 * never "anywhere in an imported file".
 *
 * Also: `Modal` imported under another name (`Modal as X`) is checked as X, and
 * a <Modal> with no closing </Modal> fails.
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

const PRESSABLES = new Set(['Pressable', 'PressableScale', 'TouchableOpacity']);
const CLOSE_ID = /-(?:close|cancel|dismiss)$/;

// ---------------------------------------------------------------------------
// Tiny JSX scanner
// ---------------------------------------------------------------------------

interface Tag {
  name: string;
  attrs: string;
  start: number;
  /** Index just past the tag's closing ">". */
  end: number;
  selfClosing: boolean;
}

/** Every opening JSX tag in `src` (`<Name …>` / `<Name … />`), attributes kept raw. */
function openTags(src: string): Tag[] {
  const out: Tag[] = [];
  const re = /<([A-Z][\w.]*)\b/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    let i = m.index + m[0].length;
    let depth = 0;
    let quote: string | null = null;
    for (; i < src.length; i++) {
      const c = src[i];
      if (quote) {
        if (c === '\\') i++;
        else if (c === quote) quote = null;
        continue;
      }
      if (c === '"' || c === "'" || c === '`') quote = c;
      else if (c === '{') depth++;
      else if (c === '}') depth--;
      else if (c === '>' && depth === 0) break;
    }
    const attrs = src.slice(m.index + m[0].length, i);
    out.push({ name: m[1], attrs, start: m.index, end: i + 1, selfClosing: attrs.trimEnd().endsWith('/') });
  }
  return out;
}

function literalTestID(attrs: string): string | null {
  const m = /\btestID=\{?\s*(["'`])([^"'`]*)\1\s*\}?/.exec(attrs);
  return m ? m[2] : null;
}

/** Is this tag a close control (pressable + onPress + close-ish testID)? */
function isCloseControl(tag: Tag): boolean {
  if (!/\bonPress=/.test(tag.attrs)) return false;
  if (tag.name === 'SheetCloseButton') return true;
  if (!PRESSABLES.has(tag.name)) return false;
  const id = literalTestID(tag.attrs);
  return id !== null && CLOSE_ID.test(id);
}

const hasCloseControl = (jsx: string) => openTags(jsx).some(isCloseControl);

/** The source of component `name` defined in `src` (to the next top-level declaration). */
function componentBody(src: string, name: string): string | null {
  const re = new RegExp(`^(?:export\\s+)?(?:default\\s+)?(?:function\\s+${name}\\b|const\\s+${name}\\b)`, 'm');
  const m = re.exec(src);
  if (!m) return null;
  const rest = src.slice(m.index + m[0].length);
  const next = /^(?:export\s|function\s|const\s|class\s|interface\s|type\s)/m.exec(rest);
  return src.slice(m.index, m.index + m[0].length + (next ? next.index : rest.length));
}

// ---------------------------------------------------------------------------
// Imports
// ---------------------------------------------------------------------------

interface Imported {
  /** The name it is exported under in its module. */
  exported: string;
  spec: string;
}

function importsOf(src: string): Record<string, Imported> {
  const out: Record<string, Imported> = {};
  const re = /import\s+(?:type\s+)?([\s\S]*?)\s+from\s+['"]([^'"]+)['"]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    const [, what, spec] = m;
    const named = /\{([\s\S]*)\}/.exec(what);
    if (named) {
      for (const part of named[1].split(',')) {
        const [exported, local] = part.trim().replace(/^type\s+/, '').split(/\s+as\s+/).map((s) => s.trim());
        if (exported) out[local ?? exported] = { exported, spec };
      }
    }
    const def = /^\s*([A-Za-z_]\w*)/.exec(what.replace(/\{[\s\S]*\}/, ''));
    if (def) out[def[1]] = { exported: 'default', spec };
  }
  return out;
}

export type Loader = (spec: string, fromFile: string) => { file: string; src: string } | null;

const fsLoader: Loader = (spec, fromFile) => {
  let base: string | null = null;
  if (spec.startsWith('.')) base = path.resolve(path.dirname(fromFile), spec);
  else if (spec.startsWith('@/')) base = path.join(ROOT, spec.slice(2));
  if (!base) return null;
  const file = [`${base}.tsx`, `${base}.ts`, path.join(base, 'index.tsx'), path.join(base, 'index.ts')].find((f) =>
    fs.existsSync(f),
  );
  return file ? { file, src: fs.readFileSync(file, 'utf8') } : null;
};

/** Follow a barrel's `export { X } from './Y'` once. */
function bodyOf(name: string, loaded: { file: string; src: string }, load: Loader): string | null {
  const direct = componentBody(loaded.src, name);
  if (direct) return direct;
  const re = new RegExp(`export\\s*\\{[^}]*\\b${name}\\b[^}]*\\}\\s*from\\s*['"]([^'"]+)['"]`);
  const m = re.exec(loaded.src);
  if (!m) return null;
  const next = load(m[1], loaded.file);
  return next ? componentBody(next.src, name) : null;
}

// ---------------------------------------------------------------------------
// The check
// ---------------------------------------------------------------------------

export interface ModalFinding {
  file: string;
  line: number;
  reason: 'no close control' | 'missing closing tag';
}

export function modalsWithoutClose(file: string, src: string, load: Loader = fsLoader): ModalFinding[] {
  const imports = importsOf(src);
  const modalNames = new Set(['Modal']);
  for (const [local, imp] of Object.entries(imports)) {
    if (imp.spec === 'react-native' && imp.exported === 'Modal') modalNames.add(local);
  }
  const rel = path.relative(ROOT, file);
  const lineOf = (i: number) => src.slice(0, i).split('\n').length;
  const bad: ModalFinding[] = [];

  for (const tag of openTags(src).filter((t) => modalNames.has(t.name))) {
    let block: string;
    if (tag.selfClosing) {
      block = src.slice(tag.start, tag.end);
    } else {
      const close = src.indexOf(`</${tag.name}>`, tag.end);
      if (close === -1) {
        bad.push({ file: rel, line: lineOf(tag.start), reason: 'missing closing tag' });
        continue;
      }
      block = src.slice(tag.start, close);
    }
    if (hasCloseControl(block)) continue;

    // One level down: the specific component(s) the block renders.
    const rendered = new Set(openTags(block).map((t) => t.name).filter((n) => !modalNames.has(n)));
    const viaChild = [...rendered].some((name) => {
      const imp = imports[name];
      let body: string | null = null;
      if (imp) {
        const loaded = load(imp.spec, file);
        if (loaded && imp.exported !== 'default') body = bodyOf(imp.exported, loaded, load);
      } else {
        body = componentBody(src, name);
      }
      return body !== null && hasCloseControl(body);
    });
    if (!viaChild) bad.push({ file: rel, line: lineOf(tag.start), reason: 'no close control' });
  }
  return bad;
}

function walk(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === '__tests__' || e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.tsx$/.test(e.name) && !/\.test\.tsx$/.test(e.name)) out.push(p);
  }
  return out;
}

const files = [...walk(path.join(ROOT, 'app')), ...walk(path.join(ROOT, 'src'))];

// ---------------------------------------------------------------------------
// The real app
// ---------------------------------------------------------------------------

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
      'src/features/capture/CaptureProvider.tsx',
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

// ---------------------------------------------------------------------------
// Fixtures: the guard catches bad sheets
// ---------------------------------------------------------------------------

describe('fixtures', () => {
  const FILE = path.join(ROOT, 'src/features/fake/Sheet.tsx');
  const REL = 'src/features/fake/Sheet.tsx';
  const sheet = (inner: string, head = "import { Modal, Pressable, View } from 'react-native';") => `${head}
export function S({ onClose }) {
  return (
    <Modal visible transparent onRequestClose={onClose}>
      <Pressable onPress={onClose} />
      ${inner}
    </Modal>
  );
}`;
  const noFiles: Loader = () => null;

  it('backdrop-only sheet is caught; a real × passes', () => {
    expect(modalsWithoutClose(FILE, sheet('<View />'), noFiles)).toEqual([{ file: REL, line: 4, reason: 'no close control' }]);
    expect(modalsWithoutClose(FILE, sheet('<SheetCloseButton testID="s-close" onPress={onClose} />'), noFiles)).toEqual([]);
    expect(modalsWithoutClose(FILE, sheet('<PressableScale testID="s-cancel" onPress={() => onClose()}><Text>x</Text></PressableScale>'), noFiles)).toEqual([]);
  });

  it('a close testID on something that is not pressable, or has no onPress, is not a close control', () => {
    expect(modalsWithoutClose(FILE, sheet('<View testID="s-close" />'), noFiles)).toHaveLength(1);
    expect(modalsWithoutClose(FILE, sheet('<Text testID="s-close" onPress={onClose}>x</Text>'), noFiles)).toHaveLength(1);
    expect(modalsWithoutClose(FILE, sheet('<Pressable testID="s-close" />'), noFiles)).toHaveLength(1);
    expect(modalsWithoutClose(FILE, sheet('<SheetCloseButton testID="s-close" />'), noFiles)).toHaveLength(1);
    expect(modalsWithoutClose(FILE, sheet('<Pressable testID="s-open" onPress={onClose} />'), noFiles)).toHaveLength(1);
  });

  it('an aliased Modal is checked', () => {
    const src = sheet('<View />', "import { Modal as Popup, Pressable, View } from 'react-native';").replace(/Modal visible/, 'Popup visible').replace('</Modal>', '</Popup>');
    expect(modalsWithoutClose(FILE, src, noFiles)).toEqual([{ file: REL, line: 4, reason: 'no close control' }]);
  });

  it('a <Modal> with no </Modal> fails', () => {
    const src = sheet('<SheetCloseButton testID="s-close" onPress={onClose} />').replace('</Modal>', '');
    expect(modalsWithoutClose(FILE, src, noFiles)).toEqual([{ file: REL, line: 4, reason: 'missing closing tag' }]);
  });

  it('a close control elsewhere in an imported file does not count — only the rendered component', () => {
    const other = `
export function Body({ onCancel }) {
  return <View><Text>no way out</Text></View>;
}
export function Unrelated({ onClose }) {
  return <PressableScale testID="u-close" onPress={onClose} />;
}`;
    const load: Loader = (spec) => (spec === './Body' ? { file: path.join(ROOT, 'src/features/fake/Body.tsx'), src: other } : null);
    const head = "import { Modal, Pressable, View } from 'react-native';\nimport { Body } from './Body';";
    expect(modalsWithoutClose(FILE, sheet('<Body onCancel={onClose} />', head), load)).toHaveLength(1);
    const good = other.replace('<View><Text>no way out</Text></View>', '<SheetCloseButton testID="b-close" onPress={onCancel} />');
    const loadGood: Loader = (spec) => (spec === './Body' ? { file: path.join(ROOT, 'src/features/fake/Body.tsx'), src: good } : null);
    expect(modalsWithoutClose(FILE, sheet('<Body onCancel={onClose} />', head), loadGood)).toEqual([]);
    // Aliased component import resolves to its exported name.
    const aliased = "import { Modal, Pressable, View } from 'react-native';\nimport { Body as Inner } from './Body';";
    expect(modalsWithoutClose(FILE, sheet('<Inner onCancel={onClose} />', aliased), loadGood)).toEqual([]);
  });
});
