/// <mls fileReference="_102035_/l2/newRelease/tobeSaveSiblings.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import test from 'node:test';
import { integrationFile, registryFile } from '/_102035_/l2/solution/fs.js';
import { loadNs5Entities, loadNs5OracleSources } from '/_102035_/l2/solution/testing/ns5RealFixtures.test.js';
import { tobeArtifactFileInfo, type NewReleaseArtifact } from '/_102035_/l2/solution/candidate/tobePaths.js';
import { NewReleaseSaveValidationError, saveTobeArtifact } from './tobe.js';

function installStorFixture(project: number, moduleName: string) {
  const source = loadNs5OracleSources(moduleName);
  const files: Record<string, any> = {};
  const contents = new Map<string, string>();
  const keyOf = (info: any) => `${info.project}:${info.level}:${info.folder || ''}:${info.shortName}${info.extension}`;
  const add = (path: NewReleaseArtifact<unknown>['path'], value: unknown) => {
    const info = tobeArtifactFileInfo(project, moduleName, path, 'asis');
    const key = keyOf(info);
    contents.set(key, `export const fixture = ${JSON.stringify(value, null, 2)} as const;\n`);
    files[key] = {
      ...info, status: 'unchanged', versionRef: '1',
      getContent: async () => contents.get(key) || '',
      getValueInfo: async () => ({ content: contents.get(key) || '' }),
    };
  };
  add('module.defs.ts', source.module);
  add('journeys/index.defs.ts', source.journeyIndex);
  source.journeys.forEach(value => add(`journeys/${value.journeyId}.defs.ts`, value));
  add('ontology/index.defs.ts', source.ontologyIndex);
  loadNs5Entities(moduleName).forEach(value => add(`ontology/${value.entityId}.defs.ts`, value));
  add('rules.defs.ts', source.rules);
  add('workflows.defs.ts', source.workflows);
  add('access.defs.ts', source.access);
  add('integration.defs.ts', source.integration);
  (globalThis as any).mls = {
    actualProject: project,
    stor: {
      files,
      getKeyToFile: keyOf,
      addOrUpdateFile: async (info: any) => {
        const key = keyOf(info);
        const file = {
          ...info, status: 'new', versionRef: '0',
          getContent: async () => contents.get(key) || '',
          getValueInfo: async () => ({ content: contents.get(key) || '' }),
        };
        files[key] = file;
        return file;
      },
      localStor: {
        setContent: async (file: any, value: { content: string }) => {
          contents.set(keyOf(file), value.content);
          files[keyOf(file)] = file;
          if (file.status !== 'new') file.status = 'changed';
        },
        listFolder: (wantedProject: number, level: number, folder: string) => Object.values(files)
          .filter((file: any) => file.project === wantedProject && file.level === level && (file.folder === folder || file.folder.startsWith(`${folder}/`))),
        deleteFile: async (file: any) => { delete files[keyOf(file)]; contents.delete(keyOf(file)); },
      },
    },
    editor: { models: {}, getKeyModel: () => '' },
  };
  return { source, files, contents, keyOf };
}

const SIBLING_SYSTEM = {
  id: 'siblingHost',
  title: 'Sibling host',
  description: 'A system the other module declares.',
  settings: [],
  operations: [{ operationId: 'lookup', direction: 'call', description: 'Look up a record.' }],
};

function plantCounted(fixture: ReturnType<typeof installStorFixture>, info: { project: number; level: number; folder: string; shortName: string; extension: string }, content: string): () => number {
  const key = fixture.keyOf(info);
  let reads = 0;
  fixture.contents.set(key, content);
  fixture.files[key] = {
    ...info, status: 'unchanged', versionRef: '1',
    getContent: async () => { reads += 1; return content; },
    getValueInfo: async () => { reads += 1; return { content }; },
  };
  return () => reads;
}

function plantSibling(fixture: ReturnType<typeof installStorFixture>, project: number) {
  const registry = plantCounted(fixture, registryFile(), `export const organizationRegistry = ${JSON.stringify({
    modules: [
      { moduleName: 'ordenServicio5', roles: [], entities: [], events: [] },
      { moduleName: 'siblingMod', roles: [], entities: [], events: [] },
    ],
  })} as const;\n`);
  const sibling = plantCounted(fixture, { ...integrationFile('siblingMod'), project }, `export const siblingModIntegration = ${JSON.stringify({
    externalSystems: [SIBLING_SYSTEM],
  })} as const;\n`);
  return { registry, sibling };
}

void test('saving integration refuses a system a sibling already declares and reads that file once', async () => {
  const project = 102047;
  const moduleName = 'ordenServicio5';
  const fixture = installStorFixture(project, moduleName);
  const reads = plantSibling(fixture, project);
  const integration = {
    ...fixture.source.integration,
    externalSystems: [...(fixture.source.integration.externalSystems || []), SIBLING_SYSTEM],
  };
  await assert.rejects(
    () => saveTobeArtifact(project, moduleName, 'integration.defs.ts', integration, { author: 'tester', expectedRevisionId: null }),
    (error: unknown) => {
      assert.ok(error instanceof NewReleaseSaveValidationError);
      assert.equal(error.reason, 'invalid');
      assert.ok(error.issues.some(issue => issue.code === 'NS5_INTEGRATION_SYSTEM_ID' && /siblingHost/.test(issue.message)));
      return true;
    },
  );
  assert.equal(reads.sibling(), 1);
});

void test('saving integration accepts a connection to a system a sibling declares', async () => {
  const project = 102047;
  const moduleName = 'ordenServicio5';
  const fixture = installStorFixture(project, moduleName);
  plantSibling(fixture, project);
  const journey = fixture.source.journeys[0];
  const step = journey.business.steps[0];
  const integration = {
    ...fixture.source.integration,
    connections: [...(fixture.source.integration.connections || []), {
      connectionId: 'siblingHost',
      operationId: 'lookup',
      direction: 'call',
      usedBy: [`${journey.journeyId}.${step.stepId}`],
      description: 'Looks up a record through a system the other module declares.',
    }],
  };
  const saved = await saveTobeArtifact(project, moduleName, 'integration.defs.ts', integration, { author: 'tester', expectedRevisionId: null });
  assert.equal(saved.changes.at(-1)?.path, 'integration.defs.ts');
});

void test('saving rules does not read another module or a platform catalog file', async () => {
  const project = 102047;
  const moduleName = 'ordenServicio5';
  const fixture = installStorFixture(project, moduleName);
  const reads = plantSibling(fixture, project);
  const catalog = plantCounted(fixture, {
    project: 102034, level: 2, folder: 'shared/contracts/connections', shortName: 'cm', extension: '.ts',
  }, 'export const cm = {};\n');
  await saveTobeArtifact(project, moduleName, 'rules.defs.ts', fixture.source.rules, { author: 'tester', expectedRevisionId: null });
  assert.equal(reads.sibling(), 0);
  assert.equal(catalog(), 0);
});
