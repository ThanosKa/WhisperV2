import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, test } from 'vitest';
import { z } from 'zod';
import { colorDifferenceOver, parseCssColor, type Rgba } from '../../support/colorDifference';
import { cssRegions, cssSources, findLiterals, varReferences } from '../../support/litCss';

const ROOT = path.resolve(__dirname, '../../..');
const RENDERER = path.join(ROOT, 'src/renderer');
const read = (file: string) => fs.readFileSync(path.join(ROOT, file), 'utf8');

// The literal values the Lit CSS held before the theme file, file by file in document order, and the
// colors that were merged into a near-identical token. Written once by the migration (ticket 03).
const BEFORE_FILE = 'tests/unit/renderer/theme-literals.before.json';
const Before = z.object({
    files: z.record(z.string(), z.array(z.string())),
    merges: z.array(z.object({ from: z.string(), token: z.string() })),
});

// The windows are translucent, so what is under a color is the desktop: unknown. A merge must stay
// under a CIEDE2000 of 2 over black, over white, and over the gray the screenshots show under a window.
const SURFACES: Rgba[] = [
    { r: 0, g: 0, b: 0, alpha: 1 },
    { r: 255, g: 255, b: 255, alpha: 1 },
    { r: 102, g: 102, b: 102, alpha: 1 },
];
const MERGE_LIMIT = 2;

/** The custom properties the theme file defines, name (without `--`) to value. */
function themeTokens(): Map<string, string> {
    const css = read('src/renderer/styles/theme.css').replace(/\/\*[\s\S]*?\*\//g, '');
    return new Map([...css.matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)].map(([, name = '', value = '']) => [name, value.replace(/\s+/g, ' ').trim()]));
}

const normalize = (value: string) => value.replace(/\s+/g, ' ').trim();

function worstDifference({ first, second }: { first: Rgba; second: Rgba }): number {
    return Math.max(...SURFACES.map(surface => colorDifferenceOver({ first, second, surface })));
}

// The Lit pages left. A React window loads the theme through its CSS (see 'the React windows' below).
const HTML_PAGES = ['src/renderer/app/content.html', 'src/renderer/app/header.html'];

// A Lit file deleted by its window's React ticket (step 6) has nothing left to check.
const exists = (file: string) => fs.existsSync(path.join(ROOT, file));

describe('the Electron theme file', () => {
    test.each(HTML_PAGES)('%s loads it before its own styles', page => {
        const html = read(page);
        const link = html.indexOf('<link rel="stylesheet" href="../styles/theme.css" />');
        expect(link).toBeGreaterThan(-1);
        const ownStyle = html.indexOf('<style>');
        if (ownStyle > -1) expect(link).toBeLessThan(ownStyle);
        expect(fs.existsSync(path.join(RENDERER, 'styles/theme.css'))).toBe(true);
    });
});

describe('the Lit CSS', () => {
    const sources = cssSources({ root: ROOT });

    test('is found: the css templates and the Lit pages', () => {
        expect(sources.length).toBeGreaterThanOrEqual(15);
    });

    test.each(sources.map(source => [source.file, source] as const))(
        '%s writes no color, shadow, radius, type or motion value itself',
        (_file, source) => {
            const text = read(source.file);
            const left = source.regions.flatMap(region =>
                findLiterals({ css: text.slice(region.start, region.end) }).map(literal => `${literal.property}: ${literal.text}`)
            );
            expect(left).toEqual([]);
        }
    );
});

describe('the theme file keeps every value as it was', () => {
    const before = Before.parse(JSON.parse(read(BEFORE_FILE)));
    const tokens = themeTokens();

    test.each(Object.entries(before.files).filter(([file]) => exists(file)))(
        '%s reads, through the theme, the values it wrote before',
        (file, oldValues) => {
            const text = read(file);
            const used = cssRegions({ text, file }).flatMap(region =>
                varReferences({ css: text.slice(region.start, region.end) }).filter(name => tokens.has(name))
            );
            expect(used).toHaveLength(oldValues.length);

            const changed = oldValues.flatMap((oldValue, index) => {
                const token = used[index] ?? '';
                const value = tokens.get(token) ?? '';
                const oldColor = parseCssColor(normalize(oldValue));
                const newColor = parseCssColor(value);
                if (!oldColor || !newColor) return normalize(oldValue) === value ? [] : [`${oldValue} -> --${token} (${value})`];
                if (JSON.stringify(oldColor) === JSON.stringify(newColor)) return [];
                const merged = before.merges.some(merge => merge.from === normalize(oldValue) && merge.token === token);
                const difference = worstDifference({ first: oldColor, second: newColor });
                return merged && difference < MERGE_LIMIT
                    ? []
                    : [`${oldValue} -> --${token} (${value}), ΔE ${difference.toFixed(2)}, recorded: ${merged}`];
            });
            expect(changed).toEqual([]);
        }
    );

    test('every recorded merge is under the limit over every surface', () => {
        const over = before.merges.flatMap(merge => {
            const from = parseCssColor(merge.from);
            const to = parseCssColor(tokens.get(merge.token) ?? '');
            if (!from || !to) return [`${merge.from} -> --${merge.token}: not a color`];
            const difference = worstDifference({ first: from, second: to });
            return difference < MERGE_LIMIT ? [] : [`${merge.from} -> --${merge.token}: ΔE ${difference.toFixed(2)}`];
        });
        expect(over).toEqual([]);
    });

    test('every variable the Lit CSS reads without a fallback is defined in the theme file', () => {
        const undefinedNames = cssSources({ root: ROOT }).flatMap(source => {
            const text = read(source.file);
            return source.regions.flatMap(region =>
                varReferences({ css: text.slice(region.start, region.end) })
                    .filter(name => !tokens.has(name))
                    .map(name => `${source.file}: --${name}`)
            );
        });
        expect(undefinedNames).toEqual([]);
    });

    test('src/renderer/DESIGN.md records every token of the theme file', () => {
        const design = read('src/renderer/DESIGN.md');
        const missing = [...tokens.keys()].filter(name => !design.includes(`--${name}`));
        expect(missing).toEqual([]);
    });
});

// ── The React windows (step 6) ───────────────────────────────────────────────────────────────────

/** Files under src/renderer with one of these extensions, relative to the repo root; not the vendored assets. */
function rendererFiles(extensions: string[]): string[] {
    return fs
        .readdirSync(RENDERER, { recursive: true, withFileTypes: true })
        .filter(entry => entry.isFile() && extensions.some(extension => entry.name.endsWith(extension)))
        .filter(entry => !path.relative(RENDERER, entry.parentPath).split(path.sep).includes('assets'))
        .map(entry => path.relative(ROOT, path.join(entry.parentPath, entry.name)))
        .sort();
}

const THEME_FILE = 'src/renderer/styles/theme.css';
const TAILWIND_ENTRY = 'src/renderer/styles/tailwind.css';
// The React windows' CSS: the shared Tailwind entry and each window's own file.
const reactCss = () => rendererFiles(['.css']).filter(file => file !== THEME_FILE && file !== 'src/renderer/styles/glass-bypass.css');
const reactEntries = () => rendererFiles(['index.html']);

// A Tailwind class with a bracketed value for a color, shadow, radius, font, duration or easing
// (`bg-[#111]`, `rounded-[10px]`, `text-[13px]`, `duration-[300ms]`), a bare duration (`duration-300`)
// or a color literal. A class reads a token by name (`bg-warning`, `duration-(--transition-duration-fast)`).
const ARBITRARY_THEME_VALUE =
    /(?<![\w-])(?:bg|text|border(?:-[a-z]+)?|outline|ring|fill|stroke|from|via|to|decoration|caret|accent|shadow|text-shadow|drop-shadow|inset-shadow|rounded(?:-[a-z]+)?|font|duration|ease|animate)-\[[^\]]*\]|(?<![\w-])duration-\d+|#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?)\(/g;

// Tailwind reads each theme token through a utility of its namespace: a color `--x` as `--color-x`
// (`bg-x`), `--radius-x` as `rounded-x`, `--text-x` as `text-x`, `--font-x` as `font-x`, a box-shadow
// `--shadow-x` as `shadow-x`, the text-shadow as `text-shadow-glow`, `--ease-x` as `ease-x`.
// Durations have no namespace (`duration-(--transition-duration-x)`), nor does the drop-shadow filter.
function expectedTailwindNames(tokens: Iterable<string>): Map<string, string> {
    const names = new Map<string, string>();
    for (const token of tokens) {
        if (/^(transition|animation)-duration-/.test(token) || token === 'shadow-drop-glow') continue;
        if (token === 'shadow-text-glow') names.set('text-shadow-glow', token);
        else if (/^(radius|text|font|shadow|ease)-/.test(token)) names.set(token, token);
        else names.set(`color-${token}`, token);
    }
    return names;
}

describe('the React windows', () => {
    const tokens = themeTokens();

    test('are found: the Tailwind entry and a window', () => {
        expect(reactCss()).toContain(TAILWIND_ENTRY);
        expect(reactEntries().length).toBeGreaterThanOrEqual(1);
    });

    test.each(reactCss())('%s writes no color, shadow, radius, type or motion value itself', file => {
        const left = findLiterals({ css: read(file) }).map(literal => `${literal.property}: ${literal.text}`);
        expect(left).toEqual([]);
    });

    test.each(reactCss())('%s reads only variables the theme file or its own @theme defines', file => {
        const css = read(file);
        const own = new Set([...css.matchAll(/(--[\w-]+)\s*:/g)].map(([, name = '']) => name.slice(2)));
        const unknown = varReferences({ css }).filter(name => !tokens.has(name) && !own.has(name) && !name.startsWith('tw-'));
        expect(unknown).toEqual([]);
    });

    test.each(rendererFiles(['.tsx', '.ts']))('%s writes no theme value in its classes', file => {
        expect(read(file).match(ARBITRARY_THEME_VALUE) ?? []).toEqual([]);
    });

    test('the Tailwind entry imports the theme file and gives Tailwind every token, and only those, by reference', () => {
        const entry = read(TAILWIND_ENTRY);
        expect(entry).toContain(`@import './theme.css';`);
        const block = /@theme inline reference \{([^}]*)\}/.exec(entry.replace(/\/\*[\s\S]*?\*\//g, ''))?.[1] ?? '';
        const mapped = new Map([...block.matchAll(/--([\w-]+)\s*:\s*var\(--([\w-]+)\)\s*;/g)].map(([, name = '', token = '']) => [name, token]));
        expect(mapped).toEqual(expectedTailwindNames(tokens.keys()));
    });

    test("the Tailwind entry leaves out Tailwind's own colors, radii, type, shadows, easings and preflight", () => {
        const entry = read(TAILWIND_ENTRY).replace(/\/\*[\s\S]*?\*\//g, '');
        for (const namespace of ['color', 'radius', 'text', 'font', 'shadow', 'text-shadow', 'drop-shadow', 'inset-shadow', 'ease', 'animate']) {
            expect(entry).toContain(`--${namespace}-*: initial;`);
        }
        expect(entry).not.toMatch(/@import ['"]tailwindcss['"]/);
        expect(entry).not.toContain('preflight');
    });

    test.each(reactEntries())('%s loads a window CSS file that imports the Tailwind entry', entry => {
        const dir = path.dirname(entry);
        const windowCss = reactCss().filter(file => path.dirname(file) === dir);
        expect(windowCss).not.toEqual([]);
        for (const file of windowCss) expect(read(file)).toContain(`@import '../styles/tailwind.css';`);
    });
});
