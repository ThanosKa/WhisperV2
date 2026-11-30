import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from 'vitest';

// The React renderer imports only from src/shared and its own folders, never from main or preload
// (preload's type reaches it once, through src/preload/window-api.d.ts), and never Electron or Node.

const ROOT = path.resolve(__dirname, '../../..');
const RENDERER = path.join(ROOT, 'src/renderer');
const SHARED = path.join(ROOT, 'src/shared');

const reactFiles = fs
    .readdirSync(RENDERER, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile() && /\.tsx?$/.test(entry.name))
    .map(entry => path.join(entry.parentPath, entry.name));

const specifiers = (source: string) =>
    [...source.matchAll(/\b(?:import|export)\b[^'"]*?\bfrom\s*['"]([^'"]+)['"]|\bimport\s*\(?\s*['"]([^'"]+)['"]/g)].map(
        match => match[1] ?? match[2] ?? ''
    );

function outsideImport({ file, specifier }: { file: string; specifier: string }): boolean {
    if (specifier === 'electron' || specifier.startsWith('node:')) return true;
    if (specifier.startsWith('@renderer/')) return false;
    if (!specifier.startsWith('.') && !specifier.startsWith('@/')) return false; // a package
    const target = specifier.startsWith('@/')
        ? path.join(ROOT, 'src', specifier.slice(2))
        : path.resolve(path.dirname(file), specifier);
    return !target.startsWith(RENDERER + path.sep) && !target.startsWith(SHARED + path.sep);
}

test('the renderer has React files', () => {
    expect(reactFiles.length).toBeGreaterThan(0);
});

test.each(reactFiles.map(file => path.relative(ROOT, file)))('%s imports only from src/shared, the renderer and packages', file => {
    const outside = specifiers(fs.readFileSync(path.join(ROOT, file), 'utf8')).filter(specifier =>
        outsideImport({ file: path.join(ROOT, file), specifier })
    );
    expect(outside).toEqual([]);
});
