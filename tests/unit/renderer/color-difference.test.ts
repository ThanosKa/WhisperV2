import { describe, expect, test } from 'vitest';
import { ciede2000, colorDifferenceOver, parseCssColor, srgbToLab } from '@/tests/support/color-difference';

// Expected values from Sharma, Wu and Dalal (2005), "The CIEDE2000 Color-Difference Formula:
// Implementation Notes, Supplementary Test Data, and Mathematical Observations", table 1.
const SHARMA_PAIRS = [
    { pair: 1, first: { l: 50, a: 2.6772, b: -79.7751 }, second: { l: 50, a: 0, b: -82.7485 }, deltaE: 2.0425 },
    { pair: 7, first: { l: 50, a: 0, b: 0 }, second: { l: 50, a: -1, b: 2 }, deltaE: 2.3669 },
    { pair: 17, first: { l: 50, a: 2.5, b: 0 }, second: { l: 73, a: 25, b: -18 }, deltaE: 27.1492 },
    { pair: 25, first: { l: 60.2574, a: -34.0099, b: 36.2677 }, second: { l: 60.4626, a: -34.1751, b: 39.4387 }, deltaE: 1.2644 },
    { pair: 34, first: { l: 2.0776, a: 0.0795, b: -1.135 }, second: { l: 0.9033, a: -0.0636, b: -0.5514 }, deltaE: 0.9082 },
];

describe('ciede2000', () => {
    test.each(SHARMA_PAIRS)('matches Sharma pair $pair', ({ first, second, deltaE }) => {
        expect(ciede2000({ first, second })).toBeCloseTo(deltaE, 4);
        expect(ciede2000({ first: second, second: first })).toBeCloseTo(deltaE, 4);
    });
});

describe('srgbToLab', () => {
    test('white, black and middle gray land on their known L*', () => {
        expect(srgbToLab({ r: 255, g: 255, b: 255 }).l).toBeCloseTo(100, 2);
        expect(srgbToLab({ r: 0, g: 0, b: 0 }).l).toBeCloseTo(0, 2);
        expect(srgbToLab({ r: 128, g: 128, b: 128 }).l).toBeCloseTo(53.585, 2);
        const gray = srgbToLab({ r: 128, g: 128, b: 128 });
        expect(Math.abs(gray.a) + Math.abs(gray.b)).toBeLessThan(0.01);
    });
});

describe('parseCssColor', () => {
    test('reads hex, rgb(), rgba() and the named colors the UI uses', () => {
        expect(parseCssColor('#fff')).toEqual({ r: 255, g: 255, b: 255, alpha: 1 });
        expect(parseCssColor('#4A9EFF')).toEqual({ r: 74, g: 158, b: 255, alpha: 1 });
        expect(parseCssColor('rgb(229, 229, 231)')).toEqual({ r: 229, g: 229, b: 231, alpha: 1 });
        expect(parseCssColor('rgba(11,11,11, 0.55)')).toEqual({ r: 11, g: 11, b: 11, alpha: 0.55 });
        expect(parseCssColor('white')).toEqual({ r: 255, g: 255, b: 255, alpha: 1 });
        expect(parseCssColor('transparent')).toEqual({ r: 0, g: 0, b: 0, alpha: 0 });
        expect(parseCssColor('var(--x)')).toBeUndefined();
    });
});

describe('colorDifferenceOver', () => {
    test('a translucent color is measured as drawn over the surface', () => {
        const white = { r: 255, g: 255, b: 255, alpha: 1 };
        const black = { r: 0, g: 0, b: 0, alpha: 1 };
        // Half-transparent white over white is white; over black it is far from opaque white.
        const halfWhite = { r: 255, g: 255, b: 255, alpha: 0.5 };
        expect(colorDifferenceOver({ first: halfWhite, second: white, surface: white })).toBeCloseTo(0, 6);
        expect(colorDifferenceOver({ first: halfWhite, second: white, surface: black })).toBeGreaterThan(20);
    });
});
