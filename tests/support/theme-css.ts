// Reads the Electron UI's CSS and finds the literal values that belong in the theme file: colors, shadows, radii, font sizes and
// families, durations and easings.

export type LiteralKind = 'color' | 'shadow' | 'radius' | 'font-size' | 'font-family' | 'duration' | 'easing';
export type Literal = { kind: LiteralKind; property: string; text: string; start: number; end: number };

const NAMED_COLORS = ['white', 'black', 'red', 'green', 'blue', 'yellow', 'orange', 'gray', 'grey', 'silver', 'purple', 'pink'];
const COLOR = new RegExp(String.raw`#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?)\([^)]*\)|(?<![\w-])(?:${NAMED_COLORS.join('|')})(?![\w-])`, 'g');
const LENGTH = /(?<![\w.#-])-?\d*\.?\d+(?:px|%|em|rem)(?![\w-])/g;
const TIME = /(?<![\w.-])-?\d*\.?\d+m?s(?![\w-])/g;
const DURATION_OR_TIME = new RegExp(String.raw`var\(--(?:transition|animation)-duration-[\w-]+\)|` + TIME.source, 'g');
const EASING = /\bcubic-bezier\([^)]*\)|\bsteps\([^)]*\)|(?<![\w-])(?:ease-in-out|ease-in|ease-out|ease|linear|step-start|step-end)(?![\w-])/g;
const DECLARATION = /(?<![\w-])(-?-?[a-zA-Z][\w-]*)\s*:\s*([^;{}]+?)\s*(?=;|\}|$)/g;
const IMPORTANT = /\s*!important\s*$/;

// Comments and url(...) contents are blanked (same length) so nothing inside them matches.
function mask(css: string): string {
    return css
        .replace(/\/\*[\s\S]*?\*\//g, comment => ' '.repeat(comment.length))
        .replace(/url\([^)]*\)/g, url => 'url(' + ' '.repeat(url.length - 5) + ')');
}

// Splits a value on top-level commas, keeping offsets.
function topLevelItems(value: string): { text: string; offset: number }[] {
    const items: { text: string; offset: number }[] = [];
    let depth = 0;
    let start = 0;
    for (let i = 0; i < value.length; i++) {
        const char = value[i];
        if (char === '(') depth++;
        else if (char === ')') depth--;
        else if (char === ',' && depth === 0) {
            items.push({ text: value.slice(start, i), offset: start });
            start = i + 1;
        }
    }
    items.push({ text: value.slice(start), offset: start });
    return items;
}

/** The variables a span of CSS reads without a fallback, in document order (names without `--`). */
export function varReferences({ css }: { css: string }): string[] {
    return [...mask(css).matchAll(/var\(--([\w-]+)\)/g)].flatMap(match => match[1] ?? []);
}

/** The theme-bound literal values in one span of CSS, in document order. */
export function findLiterals({ css }: { css: string }): Literal[] {
    const masked = mask(css);
    const literals: Literal[] = [];
    for (const declaration of masked.matchAll(DECLARATION)) {
        const [whole, name = '', rawValue = ''] = declaration;
        const property = name.toLowerCase();
        if (property.startsWith('--')) continue;
        const value = rawValue.replace(IMPORTANT, '');
        const valueStart = declaration.index + whole.indexOf(rawValue, name.length);
        const add = (kind: LiteralKind, text: string, offset: number) =>
            literals.push({
                kind,
                property,
                text: css.slice(valueStart + offset, valueStart + offset + text.length),
                start: valueStart + offset,
                end: valueStart + offset + text.length,
            });
        const each = (pattern: RegExp, kind: LiteralKind, text = value, base = 0) => {
            for (const match of text.matchAll(pattern)) add(kind, match[0], base + match.index);
        };

        if (/^(-webkit-)?(box|text)-shadow$/.test(property)) {
            if (value.trim() !== 'none' && !value.trim().startsWith('var(')) add('shadow', value, 0);
            continue;
        }
        if (property === 'filter' || property === 'backdrop-filter') {
            each(/drop-shadow\((?:[^()]|\([^)]*\))*\)/g, 'shadow');
            continue;
        }
        if (/^border(-[a-z]+)*-radius$/.test(property)) {
            for (const match of value.matchAll(LENGTH)) {
                if (parseFloat(match[0]) !== 0) add('radius', match[0], match.index);
            }
            continue;
        }
        if (property === 'font-size') {
            each(LENGTH, 'font-size');
            continue;
        }
        if (property === 'font-family') {
            if (!value.trim().startsWith('var(')) add('font-family', value, 0);
            continue;
        }
        if (property === 'transition' || property === 'animation') {
            for (const item of topLevelItems(value)) {
                // The first time is the duration (literal or a duration variable); a later one is the delay.
                const time = [...item.text.matchAll(DURATION_OR_TIME)][0];
                if (time && !time[0].startsWith('var(')) add('duration', time[0], item.offset + time.index);
                each(EASING, 'easing', item.text, item.offset);
            }
            continue;
        }
        if (property === 'transition-duration' || property === 'animation-duration') {
            each(TIME, 'duration');
            continue;
        }
        if (property === 'transition-timing-function' || property === 'animation-timing-function') {
            each(EASING, 'easing');
            continue;
        }
        each(COLOR, 'color');
    }
    return literals.sort((first, second) => first.start - second.start);
}
