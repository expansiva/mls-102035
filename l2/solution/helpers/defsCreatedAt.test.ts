/// <mls fileReference="_102035_/l2/solution/helpers/defsCreatedAt.test.ts" enhancement="_blank"/>

import test from 'node:test';
import assert from 'node:assert/strict';
import { stampDefsCreatedAt, withoutDefsCreatedAt } from '/_102035_/l2/solution/helpers/defsCreatedAt.js';

const header = '/// <mls fileReference="_102047_/l4/agendaClinica/module.defs.ts" enhancement="_blank"/>';
const iso = '2026-12-30T11:12:19.000Z';
const body = 'export const moduleDefs = {\n  "note": "// createdAt: 2026-12-30T11:12:19.000Z"\n} as const;\n\n// createdAt: 2026-12-30T11:12:19.000Z\n';
const plain = `${header}\n\n${body}`;
const stamped = `${header}\n\n// createdAt: ${iso}\n\n${body}`;

test('withoutDefsCreatedAt removes only the header slot', () => {
  assert.equal(withoutDefsCreatedAt(stamped), plain);
  assert.equal(withoutDefsCreatedAt(plain), plain);
  assert.equal(withoutDefsCreatedAt(`no header\n\n// createdAt: ${iso}\n\n${body}`), `no header\n\n// createdAt: ${iso}\n\n${body}`);
});

test('stampDefsCreatedAt keeps the first equal previous text and stamps the rest', () => {
  const older = `${header}\n\n// createdAt: 2020-01-01T00:00:00.000Z\n\n${body}`;
  assert.equal(stampDefsCreatedAt(stamped, [plain, older], new Date(iso)), plain);
  assert.equal(stampDefsCreatedAt(plain, [older], new Date(iso)), older);
  assert.equal(stampDefsCreatedAt(`${plain}x`, [older], new Date(iso)), `${header}\n\n// createdAt: ${iso}\n\n${body}x`);
  assert.equal(stampDefsCreatedAt(stamped, [], new Date('2024-06-01T00:00:00.000Z')), `${header}\n\n// createdAt: 2024-06-01T00:00:00.000Z\n\n${body}`);
  assert.equal(stampDefsCreatedAt(`no header\n${body}`, [], new Date(iso)), `no header\n${body}`);
});

test('a file saved with the Windows line end is recognized and keeps its own', () => {
  const windows = (text: string): string => text.replace(/\n/g, '\r\n');
  assert.equal(withoutDefsCreatedAt(windows(stamped)), windows(plain));
  assert.equal(withoutDefsCreatedAt(windows(plain)), windows(plain));
  assert.equal(stampDefsCreatedAt(windows(plain), [], new Date(iso)), windows(stamped));
  assert.equal(stampDefsCreatedAt(windows(plain), [windows(stamped)], new Date(0)), windows(stamped));
});
