// CIEDE2000 color difference for the Electron theme test: two colors "merge" only when the eye
// cannot tell them apart (a difference under 2), measured as drawn over the surface below them.

export type Rgba = { r: number; g: number; b: number; alpha: number };
export type Lab = { l: number; a: number; b: number };

const NAMED_COLORS: Record<string, Rgba> = {
    white: { r: 255, g: 255, b: 255, alpha: 1 },
    black: { r: 0, g: 0, b: 0, alpha: 1 },
    transparent: { r: 0, g: 0, b: 0, alpha: 0 },
};

const HEX = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const RGB = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/i;

/** Reads a CSS color written as hex, `rgb()`, `rgba()` or one of the named colors the UI uses. */
export function parseCssColor(text: string): Rgba | undefined {
    const value = text.trim();
    const named = NAMED_COLORS[value.toLowerCase()];
    if (named) return named;
    const hex = HEX.exec(value)?.[1];
    if (hex) {
        const full = hex.length <= 4 ? [...hex].map(digit => digit + digit).join('') : hex;
        const channel = (index: number) => parseInt(full.slice(index * 2, index * 2 + 2), 16);
        return { r: channel(0), g: channel(1), b: channel(2), alpha: full.length === 8 ? channel(3) / 255 : 1 };
    }
    const rgb = RGB.exec(value);
    if (rgb) {
        return { r: Number(rgb[1]), g: Number(rgb[2]), b: Number(rgb[3]), alpha: rgb[4] === undefined ? 1 : Number(rgb[4]) };
    }
    return undefined;
}

/** Draws `color` over an opaque `surface`, as the browser does: in gamma-encoded sRGB. */
export function composite({ color, surface }: { color: Rgba; surface: Rgba }): Rgba {
    const mix = (top: number, bottom: number) => top * color.alpha + bottom * (1 - color.alpha);
    return { r: mix(color.r, surface.r), g: mix(color.g, surface.g), b: mix(color.b, surface.b), alpha: 1 };
}

function linear(channel: number): number {
    const c = channel / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** sRGB (0-255 channels) to CIELAB under D65. */
export function srgbToLab({ r, g, b }: { r: number; g: number; b: number }): Lab {
    const [lr, lg, lb] = [linear(r), linear(g), linear(b)];
    const x = (0.4124564 * lr + 0.3575761 * lg + 0.1804375 * lb) / 0.95047;
    const y = 0.2126729 * lr + 0.7151522 * lg + 0.072175 * lb;
    const z = (0.0193339 * lr + 0.119192 * lg + 0.9503041 * lb) / 1.08883;
    const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116);
    const [fx, fy, fz] = [f(x), f(y), f(z)];
    return { l: 116 * fy - 16, a: 500 * (fx - fy), b: 200 * (fy - fz) };
}

const degrees = (radians: number) => (radians * 180) / Math.PI;
const radians = (deg: number) => (deg * Math.PI) / 180;

/** CIEDE2000 (Sharma, Wu and Dalal 2005), with kL = kC = kH = 1. */
export function ciede2000({ first, second }: { first: Lab; second: Lab }): number {
    const c1 = Math.hypot(first.a, first.b);
    const c2 = Math.hypot(second.a, second.b);
    const meanC = (c1 + c2) / 2;
    const g = 0.5 * (1 - Math.sqrt(meanC ** 7 / (meanC ** 7 + 25 ** 7)));
    const a1 = (1 + g) * first.a;
    const a2 = (1 + g) * second.a;
    const cp1 = Math.hypot(a1, first.b);
    const cp2 = Math.hypot(a2, second.b);
    const hue = (a: number, b: number) => (a === 0 && b === 0 ? 0 : (degrees(Math.atan2(b, a)) + 360) % 360);
    const h1 = hue(a1, first.b);
    const h2 = hue(a2, second.b);

    const deltaL = second.l - first.l;
    const deltaC = cp2 - cp1;
    let deltaH = 0;
    if (cp1 * cp2 !== 0) {
        const diff = h2 - h1;
        deltaH = Math.abs(diff) <= 180 ? diff : diff > 180 ? diff - 360 : diff + 360;
    }
    const deltaBigH = 2 * Math.sqrt(cp1 * cp2) * Math.sin(radians(deltaH / 2));

    const meanL = (first.l + second.l) / 2;
    const meanCp = (cp1 + cp2) / 2;
    let meanH = h1 + h2;
    if (cp1 * cp2 !== 0) {
        meanH = Math.abs(h1 - h2) <= 180 ? (h1 + h2) / 2 : h1 + h2 < 360 ? (h1 + h2 + 360) / 2 : (h1 + h2 - 360) / 2;
    }
    const t =
        1 -
        0.17 * Math.cos(radians(meanH - 30)) +
        0.24 * Math.cos(radians(2 * meanH)) +
        0.32 * Math.cos(radians(3 * meanH + 6)) -
        0.2 * Math.cos(radians(4 * meanH - 63));
    const deltaTheta = 30 * Math.exp(-(((meanH - 275) / 25) ** 2));
    const rc = 2 * Math.sqrt(meanCp ** 7 / (meanCp ** 7 + 25 ** 7));
    const sl = 1 + (0.015 * (meanL - 50) ** 2) / Math.sqrt(20 + (meanL - 50) ** 2);
    const sc = 1 + 0.045 * meanCp;
    const sh = 1 + 0.015 * meanCp * t;
    const rt = -Math.sin(radians(2 * deltaTheta)) * rc;
    return Math.sqrt((deltaL / sl) ** 2 + (deltaC / sc) ** 2 + (deltaBigH / sh) ** 2 + rt * (deltaC / sc) * (deltaBigH / sh));
}

/** The CIEDE2000 difference between two colors as drawn over the same opaque surface. */
export function colorDifferenceOver({ first, second, surface }: { first: Rgba; second: Rgba; surface: Rgba }): number {
    return ciede2000({
        first: srgbToLab(composite({ color: first, surface })),
        second: srgbToLab(composite({ color: second, surface })),
    });
}
