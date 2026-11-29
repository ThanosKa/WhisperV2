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

const HTML_PAGES = ['src/renderer/app/content.html', 'src/renderer/app/header.html', 'src/renderer/app/recovery-toast.html'];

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

    test('is found: the css templates and the three pages', () => {
        expect(sources.length).toBeGreaterThanOrEqual(17);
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

    test.each(Object.entries(before.files))('%s reads, through the theme, the values it wrote before', (file, oldValues) => {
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
    });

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
