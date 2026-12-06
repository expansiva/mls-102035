/// <mls fileReference="_102035_/l2/newRelease/lessHeaders.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, sep } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

test('New Release LESS files start with their own MLS file reference', () => {
    const root = fileURLToPath(new URL('.', import.meta.url));
    const paths = readdirSync(root, { recursive: true, withFileTypes: true });
    const invalidHeaders = paths
        .filter(entry => entry.isFile() && entry.name.endsWith('.less'))
        .map(entry => join(entry.parentPath, entry.name))
        .filter(path => {
            const relativePath = path.slice(root.length).split(sep).join('/');
            const [firstLine] = readFileSync(path, 'utf8').split('\n', 1);
            return !firstLine.startsWith(`/// <mls fileReference="_102035_/l2/newRelease/${relativePath}"`);
        });

    assert.deepEqual(invalidHeaders, []);
});
