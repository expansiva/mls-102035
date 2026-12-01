/// <mls fileReference="_102035_/l2/newRelease/tobeOpenReads.test.ts" enhancement="_blank" />
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { readNs5Overlay } from './tobe.js';

const project = 102047;
const fixtureRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures/siblingSystemsCandidate');

test('opening reads the module in two waves and skips sibling modules and catalog sources', async () => {
  const requested: string[] = [];
  let active = 0;
  let waves = 0;
  const files: Record<string, unknown> = {};
  const keyOf = (info: { project: number; level: number; folder?: string; shortName: string; extension: string }) =>
    `${info.project}:${info.level}:${info.folder || ''}:${info.shortName}${info.extension}`;
  const walk = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
  for (const full of walk(fixtureRoot)) {
    const rel = path.relative(fixtureRoot, full).split(path.sep).join('/');
    const match = /^l4\/(.+)\/([^/]+)\.defs\.ts$/u.exec(rel);
    if (!match) continue;
    const info = { project, level: 4, folder: match[1], shortName: match[2], extension: '.defs.ts' };
    let content = fs.readFileSync(full, 'utf8');
    if (rel === 'l4/conteudo/ontology/ContentFile.defs.ts') content = content.replace('"connectionId": "github"', '"connectionId": "cm"');
    if (rel === 'l4/conteudo/integration.defs.ts') {
      content = content.replace('"connections": [', `"connections": [
    {
      "connectionId": "cm",
      "operationId": "listAgents",
      "direction": "call",
      "usedBy": ["editarConteudo.navegarPastas"],
      "entityRefs": ["ContentFile"],
      "effect": "list",
      "description": "Lista agentes no catálogo cm para a conferência de campo da entidade externa."
    },`);
    }
    files[keyOf(info)] = {
      ...info,
      status: 'unchanged',
      versionRef: '1',
      getValueInfo: async () => {
        if (active === 0) waves += 1;
        active += 1;
        await Promise.resolve();
        active -= 1;
        return { content };
      },
      getContent: async () => content,
    };
  }
  (globalThis as { mls: unknown }).mls = {
    actualProject: project,
    stor: {
      files,
      getKeyToFile: (info: { project: number; level: number; folder?: string; shortName: string; extension: string }) => {
        requested.push(`${info.project}:${info.folder || ''}/${info.shortName}${info.extension}`);
        return keyOf(info);
      },
    },
  };

  const overlay = await readNs5Overlay(project, 'conteudo');
  const moduleReads = requested.filter(item => item === `${project}:conteudo/module.defs.ts`);
  const outside = requested.filter(item => item.startsWith(`${project}:`) && !item.includes(':conteudo/') && !item.includes(':organization/'));
  assert.equal(moduleReads.length, 1, requested.join('\n'));
  assert.deepEqual(outside, [], outside.join('\n'));
  assert.equal(requested.some(item => item.startsWith('102034:')), false, requested.join('\n'));
  assert.ok(waves <= 2, `waves=${waves}`);
  const codes = overlay.validation.issues.map(issue => issue.code);
  assert.equal(codes.includes('NS5_INTEGRATION_CONNECTION_UNKNOWN'), false, codes.join(','));
  assert.equal(codes.includes('NS5_INTEGRATION_ENTITY_SYSTEM_MISSING'), false, codes.join(','));
  assert.equal(codes.includes('EXTERNAL_FIELDS_NOT_CHECKED'), false, codes.join(','));
});
