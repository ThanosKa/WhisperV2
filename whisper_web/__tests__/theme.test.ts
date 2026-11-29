import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const appDir = path.resolve(__dirname, '../app');
const readCss = (name: string) => readFileSync(path.join(appDir, name), 'utf8');

/** The declarations (`--name: value;`) inside the first block that starts with `selector {`. */
function declarationsOf({ css, selector }: { css: string; selector: string }) {
    const start = css.indexOf(`${selector} {`);
    if (start === -1) return new Map<string, string>();
    const end = css.indexOf('}', start);
    const body = css.slice(start + selector.length + 2, end);
    return new Map(
        [...body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map(([, name = '', value = '']) => [name, value.trim()] as const)
    );
}

// The shadcn neutral values the dashboard had before the theme file (HSL triplets), as full hsl() colors.
const LIGHT = {
    '--background': 'hsl(0 0% 100%)',
    '--foreground': 'hsl(0 0% 3.9%)',
    '--card': 'hsl(0 0% 100%)',
    '--card-foreground': 'hsl(0 0% 3.9%)',
    '--popover': 'hsl(0 0% 100%)',
    '--popover-foreground': 'hsl(0 0% 3.9%)',
    '--primary': 'hsl(0 0% 9%)',
    '--primary-foreground': 'hsl(0 0% 98%)',
    '--secondary': 'hsl(0 0% 96.1%)',
    '--secondary-foreground': 'hsl(0 0% 9%)',
    '--muted': 'hsl(0 0% 96.1%)',
    '--muted-foreground': 'hsl(0 0% 45.1%)',
    '--accent': 'hsl(0 0% 96.1%)',
    '--accent-foreground': 'hsl(0 0% 9%)',
    '--destructive': 'hsl(0 84.2% 60.2%)',
    '--destructive-foreground': 'hsl(0 0% 98%)',
    '--border': 'hsl(0 0% 89.8%)',
    '--input': 'hsl(0 0% 89.8%)',
    '--ring': 'hsl(0 0% 3.9%)',
    '--chart-1': 'hsl(12 76% 61%)',
    '--chart-2': 'hsl(173 58% 39%)',
    '--chart-3': 'hsl(197 37% 24%)',
    '--chart-4': 'hsl(43 74% 66%)',
    '--chart-5': 'hsl(27 87% 67%)',
    '--radius': '0.5rem',
};
const DARK = {
    '--background': 'hsl(0 0% 3.9%)',
    '--foreground': 'hsl(0 0% 98%)',
    '--card': 'hsl(0 0% 3.9%)',
    '--card-foreground': 'hsl(0 0% 98%)',
    '--popover': 'hsl(0 0% 3.9%)',
    '--popover-foreground': 'hsl(0 0% 98%)',
    '--primary': 'hsl(0 0% 98%)',
    '--primary-foreground': 'hsl(0 0% 9%)',
    '--secondary': 'hsl(0 0% 14.9%)',
    '--secondary-foreground': 'hsl(0 0% 98%)',
    '--muted': 'hsl(0 0% 14.9%)',
    '--muted-foreground': 'hsl(0 0% 63.9%)',
    '--accent': 'hsl(0 0% 14.9%)',
    '--accent-foreground': 'hsl(0 0% 98%)',
    '--destructive': 'hsl(0 62.8% 30.6%)',
    '--destructive-foreground': 'hsl(0 0% 98%)',
    '--border': 'hsl(0 0% 14.9%)',
    '--input': 'hsl(0 0% 14.9%)',
    '--ring': 'hsl(0 0% 83.1%)',
    '--chart-1': 'hsl(220 70% 50%)',
    '--chart-2': 'hsl(160 60% 45%)',
    '--chart-3': 'hsl(30 80% 55%)',
    '--chart-4': 'hsl(280 65% 60%)',
    '--chart-5': 'hsl(340 75% 55%)',
};

describe('dashboard theme file', () => {
    const theme = readCss('theme.css');

    it('keeps the light values under the Kosmos variable names', () => {
        const light = declarationsOf({ css: theme, selector: ':root' });
        expect(Object.fromEntries(light)).toMatchObject(LIGHT);
    });

    it('keeps the dark values under the Kosmos variable names', () => {
        const dark = declarationsOf({ css: theme, selector: '.dark' });
        expect(Object.fromEntries(dark)).toMatchObject(DARK);
    });

    it('points every Tailwind color at its variable without wrapping it in hsl()', () => {
        const mapped = declarationsOf({ css: theme, selector: '@theme inline' });
        for (const name of Object.keys(LIGHT).filter((n) => n !== '--radius')) {
            expect(mapped.get(`--color-${name.slice(2)}`)).toBe(`var(${name})`);
        }
    });

    it('is the one place the values live: globals.css defines none of them', () => {
        const globals = readCss('globals.css');
        expect(globals).toContain("@import './theme.css'");
        expect(globals).not.toMatch(/hsl\(var\(/);
        expect(globals).not.toMatch(/--(background|foreground|primary|border|chart-1|radius):/);
    });
});
