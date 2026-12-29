/// <mls fileReference="_102035_/l2/agentPlannerL4/helpers/plDiff.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { prepareL4Change, sealL4Revision } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { sha256Tobe } from '/_102035_/l2/solution/candidate/tobeDiff.js';
import { setModuleRoot } from '/_102035_/l2/solution/fs.js';
import {
  gatherPlEntryFacts,
  loadPlRevision,
  parsePlInvocation,
  plEntryRefusal,
  releaseMissingRefusal,
  revisionMissingRefusal,
  writePlRevision,
} from '/_102035_/l2/agentPlannerL4/helpers/plCore.js';
import {
  diffL4Snapshots,
  L4_DIFF_SCHEMA,
  parseDefsSource,
  resolveBase,
  runPlDiff,
  snapshotFromParsed,
  type L4DiffSnapshot,
} from '/_102035_/l2/agentPlannerL4/helpers/plDiff.js';
import { CHANGE_EFFORT_SCHEMA_VERSION, isTextOnlyChange } from '/_102035_/l2/solution/poolPlan.js';
import { validateChangeEffort } from '/_102035_/l2/solution/gates/changeEffort/gate.js';
import { NS5_INTEGRATION_SCHEMA_VERSION, type Ns5AccessArtifact, type Ns5IntegrationArtifact, type Ns5JourneyArtifact, type Ns5JourneyIndexEntry, type Ns5OntologyAnyEntity, type Ns5RulesAny, type Ns5WorkflowsArtifact } from '/_102035_/l2/solution/types.js';

type Stored = {
  project: number; level: number; folder: string; shortName: string; extension: string;
  status: string; versionRef: string; content: string;
  getValueInfo: () => Promise<{ content: string }>;
  getContent: () => Promise<string>;
};

type Host = { files: Record<string, Stored> };

const PROJECT = 102047;
const MODULE = 'mensalidadesAcademia';
const FIXTURE = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '../steps/diff20/fixtures/mensalidadesAcademia',
);
const RULE_OLD = 'O valor de cada pagamento deve ser positivo.';
const RULE_NEW = 'O valor de cada pagamento deve ser estritamente positivo.';

function keyOf(info: { project: number | string; level: number | string; folder: string; shortName: string; extension: string }): string {
  return `${info.project}_${info.level}_${info.folder}/${info.shortName}${info.extension}`;
}

function installHost(): Host {
  const host: Host = { files: {} };
  (globalThis as unknown as Record<string, unknown>).mls = {
    actualProject: PROJECT,
    events: { addEventListener() {}, removeEventListener() {}, dispatch() {} },
    stor: {
      files: host.files,
      getKeyToFile: keyOf,
      addOrUpdateFile: async (params: { project: number; level: number; folder: string; shortName: string; extension: string }) => {
        const file: Stored = {
          project: params.project, level: params.level, folder: params.folder,
          shortName: params.shortName, extension: params.extension,
          status: 'new', versionRef: '0', content: '',
          getValueInfo: async () => ({ content: file.content }),
          getContent: async () => file.content,
        };
        host.files[keyOf(file)] = file;
        return file;
      },
      localStor: {
        setContent: async (file: Stored, value: { content: string }) => { file.content = value.content; },
        listFolder: () => [],
        deleteFile: (file: Stored) => { file.status = 'deleted'; },
      },
    },
  };
  return host;
}

function seed(
  host: Host,
  info: { level: number; folder: string; shortName: string; extension: string },
  content: string,
): Stored {
  const file: Stored = {
    project: PROJECT, ...info, status: 'changed', versionRef: '1', content,
    getValueInfo: async () => ({ content: file.content }),
    getContent: async () => file.content,
  };
  host.files[keyOf(file)] = file;
  return file;
}

function loadFixtureFiles(): Map<string, string> {
  const out = new Map<string, string>();
  const walk = (dir: string, prefix: string) => {
    for (const name of readdirSync(dir)) {
      const full = path.join(dir, name);
      const rel = prefix ? `${prefix}/${name}` : name;
      if (statSync(full).isDirectory()) walk(full, rel);
      else out.set(rel, readFileSync(full, 'utf8'));
    }
  };
  walk(FIXTURE, '');
  return out;
}

function splitRel(rel: string): { folder: string; shortName: string; extension: string } {
  const last = rel.lastIndexOf('/');
  const folderPart = last < 0 ? '' : rel.slice(0, last);
  const name = last < 0 ? rel : rel.slice(last + 1);
  const dot = name.indexOf('.');
  return {
    folder: folderPart,
    shortName: dot < 0 ? name : name.slice(0, dot),
    extension: dot < 0 ? '' : name.slice(dot),
  };
}

function seedTree(host: Host, root: string, files: Map<string, string>): void {
  for (const [rel, content] of files) {
    const parts = splitRel(rel);
    const folder = parts.folder ? `${root}/${parts.folder}` : root;
    seed(host, { level: 4, folder, shortName: parts.shortName, extension: parts.extension }, content);
  }
}

function fingerprint(files: Map<string, string>): string {
  const hash = createHash('sha256');
  for (const rel of [...files.keys()].sort()) {
    hash.update(rel);
    hash.update('\0');
    hash.update(files.get(rel) || '');
    hash.update('\0');
  }
  return hash.digest('hex');
}

function canonicalFromHost(host: Host, files: Map<string, string>): Map<string, string> {
  const out = new Map<string, string>();
  for (const rel of files.keys()) {
    const parts = splitRel(rel);
    const folder = parts.folder ? `${MODULE}/${parts.folder}` : MODULE;
    const key = keyOf({
      project: PROJECT, level: 4, folder, shortName: parts.shortName, extension: parts.extension,
    });
    out.set(rel, host.files[key]?.content || '');
  }
  return out;
}

function rulesSnapshot(source: string): L4DiffSnapshot {
  const rules = parseDefsSource<Ns5RulesAny>(source);
  assert.ok(rules);
  return snapshotFromParsed({ entities: [], rules, access: null, workflows: null, integration: null });
}

void test('diff of two identical snapshots is empty', () => {
  const source = loadFixtureFiles().get('rules.defs.ts') || '';
  const snap = rulesSnapshot(source);
  assert.deepEqual(diffL4Snapshots(snap, snap), []);
});

void test('one hand-edited rule is exactly one rule:changed item', () => {
  const original = loadFixtureFiles().get('rules.defs.ts') || '';
  const edited = original.replace(RULE_OLD, RULE_NEW);
  assert.notEqual(edited, original);
  const items = diffL4Snapshots(rulesSnapshot(original), rulesSnapshot(edited));
  assert.equal(items.length, 1);
  assert.equal(items[0].kind, 'rule');
  assert.equal(items[0].op, 'changed');
  assert.equal(items[0].changeId, 'rule:paymentAmountPositive');
  assert.equal(items[0].entity, '');
  assert.equal(items[0].source, 'rules.defs.ts');
});

void test('runPlDiff without /candidate writes empty items and does not touch canonical l4', async () => {
  const files = loadFixtureFiles();
  const before = fingerprint(files);
  const host = installHost();
  seedTree(host, MODULE, files);
  try {
    setModuleRoot(MODULE, null);
    const diff = await runPlDiff(MODULE);
    assert.equal(diff.schemaVersion, L4_DIFF_SCHEMA);
    assert.deepEqual(diff.items, []);
    assert.equal(diff.base, '');
    assert.equal(diff.candidate, '');
    assert.equal(diff.revision, null);
    assert.equal(fingerprint(canonicalFromHost(host, files)), before);
  } finally {
    setModuleRoot(MODULE, null);
  }
});

void test('T3: two real l4s of mensalidadesAcademia differ by one rule; canonical fingerprint is unchanged', async () => {
  const files = loadFixtureFiles();
  assert.equal(files.size >= 10, true);
  const originalRules = files.get('rules.defs.ts') || '';
  assert.match(originalRules, new RegExp(RULE_OLD.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  const candidateFiles = new Map(files);
  candidateFiles.set('rules.defs.ts', originalRules.replace(RULE_OLD, RULE_NEW));
  const before = fingerprint(files);
  const host = installHost();
  seedTree(host, MODULE, files);
  seedTree(host, `${MODULE}/pipeline/releases/base1/l4`, files);
  seedTree(host, `${MODULE}/tobe/plan`, candidateFiles);
  seed(
    host,
    { level: 4, folder: `${MODULE}/pipeline/releases`, shortName: 'index', extension: '.json' },
    `${JSON.stringify({
      schemaVersion: '2026-09-20-nr-module-revision-v1',
      releases: [{ baseId: 'base1', createdAt: '2026-09-20T00:00:00.000Z', provenance: { status: 'unverified', label: 'test' } }],
    }, null, 2)}\n`,
  );
  try {
    setModuleRoot(MODULE, `${MODULE}/tobe/plan`);
    const diff = await runPlDiff(MODULE);
    assert.equal(diff.schemaVersion, L4_DIFF_SCHEMA);
    assert.equal(diff.moduleName, MODULE);
    assert.equal(diff.base, `${MODULE}/pipeline/releases/base1/l4`);
    assert.equal(diff.candidate, `${MODULE}/tobe/plan`);
    assert.equal(diff.items.length, 1);
    assert.equal(diff.items[0].kind, 'rule');
    assert.equal(diff.items[0].op, 'changed');
    assert.equal(diff.items[0].changeId, 'rule:paymentAmountPositive');
    assert.equal(fingerprint(canonicalFromHost(host, files)), before);
    const l1 = host.files[keyOf({
      project: PROJECT, level: 4, folder: `${MODULE}/tobe/plan/pool/l1/web`, shortName: 'l4diff', extension: '.json',
    })];
    const l2 = host.files[keyOf({
      project: PROJECT, level: 4, folder: `${MODULE}/tobe/plan/pool/l2/web`, shortName: 'l4diff', extension: '.json',
    })];
    assert.equal(l1?.content, l2?.content);
    const written = JSON.parse(l1?.content || 'null') as { items: unknown[]; revision: unknown };
    assert.equal(written.items.length, 1);
    assert.equal(written.revision, null);
    assert.equal(diff.revision, null);
  } finally {
    setModuleRoot(MODULE, null);
  }
});

void test('without a sealed release, one changed rule against canonical l4 is one rule:changed item', async () => {
  const files = loadFixtureFiles();
  const originalRules = files.get('rules.defs.ts') || '';
  const candidateFiles = new Map(files);
  candidateFiles.set('rules.defs.ts', originalRules.replace(RULE_OLD, RULE_NEW));
  const before = fingerprint(files);
  const host = installHost();
  seedTree(host, MODULE, files);
  seedTree(host, `${MODULE}/tobe/plan`, candidateFiles);
  try {
    setModuleRoot(MODULE, `${MODULE}/tobe/plan`);
    const diff = await runPlDiff(MODULE);
    assert.equal(diff.schemaVersion, L4_DIFF_SCHEMA);
    assert.equal(diff.base, 'canonical');
    assert.equal(diff.candidate, `${MODULE}/tobe/plan`);
    assert.equal(diff.items.length, 1);
    assert.equal(diff.items[0].kind, 'rule');
    assert.equal(diff.items[0].op, 'changed');
    assert.equal(diff.items[0].changeId, 'rule:paymentAmountPositive');
    assert.equal((diff.items[0].before as { description?: string } | undefined)?.description, RULE_OLD);
    assert.equal((diff.items[0].after as { description?: string } | undefined)?.description, RULE_NEW);
    assert.equal(fingerprint(canonicalFromHost(host, files)), before);
    const written = JSON.parse(host.files[keyOf({
      project: PROJECT, level: 4, folder: `${MODULE}/tobe/plan/pool/l2/web`, shortName: 'l4diff', extension: '.json',
    })]?.content || 'null') as { base: string; items: unknown[]; revision: unknown };
    assert.equal(written.base, 'canonical');
    assert.equal(written.items.length, 1);
    assert.equal(written.revision, null);
    assert.equal(diff.revision, null);
    await writePlRevision(MODULE, null);
    const pipeline = JSON.parse(host.files[keyOf({
      project: PROJECT, level: 4, folder: `${MODULE}/tobe/plan/pipeline`, shortName: 'pipeline', extension: '.json',
    })]?.content || 'null') as { revision: unknown };
    assert.equal(pipeline.revision, null);
  } finally {
    setModuleRoot(MODULE, null);
  }
});

void test('identical candidate against canonical base yields empty items', async () => {
  const files = loadFixtureFiles();
  const host = installHost();
  seedTree(host, MODULE, files);
  seedTree(host, `${MODULE}/tobe/plan`, files);
  try {
    setModuleRoot(MODULE, `${MODULE}/tobe/plan`);
    const diff = await runPlDiff(MODULE);
    assert.equal(diff.base, 'canonical');
    assert.equal(diff.candidate, `${MODULE}/tobe/plan`);
    assert.deepEqual(diff.items, []);
  } finally {
    setModuleRoot(MODULE, null);
  }
});

void test('without canonical module, base is empty and every item is added', async () => {
  const files = loadFixtureFiles();
  const host = installHost();
  seedTree(host, `${MODULE}/tobe/plan`, files);
  try {
    setModuleRoot(MODULE, `${MODULE}/tobe/plan`);
    const diff = await runPlDiff(MODULE);
    assert.equal(diff.base, '');
    assert.equal(diff.candidate, `${MODULE}/tobe/plan`);
    assert.equal(diff.items.length > 0, true);
    assert.equal(diff.items.every(item => item.op === 'added'), true);
    assert.equal(diff.revision, null);
  } finally {
    setModuleRoot(MODULE, null);
  }
});

function seedL5(host: Host): void {
  seed(host, { level: 5, folder: '', shortName: 'config', extension: '.json' }, `${JSON.stringify({
    workspaceDependencies: ['102020', '102021'],
  })}\n`);
}

void test('resolveBase uses manifest baseId and refuses when that release folder is missing', async () => {
  const host = installHost();
  const root = `${MODULE}/pipeline/changes/c1/revisions/rev-1/l4`;
  seed(host, { level: 4, folder: MODULE, shortName: 'module', extension: '.defs.ts' }, 'export default {}\n');
  seed(
    host,
    { level: 4, folder: `${MODULE}/pipeline/changes/c1/revisions/rev-1`, shortName: 'manifest', extension: '.json' },
    `${JSON.stringify({ baseId: 'base1' })}\n`,
  );
  seed(host, { level: 4, folder: `${MODULE}/pipeline/releases/base1/l4`, shortName: 'module', extension: '.defs.ts' }, 'export default {}\n');
  try {
    setModuleRoot(MODULE, root);
    const present = await resolveBase(MODULE);
    assert.equal(present.refusal, '');
    assert.equal(present.base, `${MODULE}/pipeline/releases/base1/l4`);
    assert.equal(present.root, present.base);
    const release = host.files[keyOf({
      project: PROJECT, level: 4, folder: `${MODULE}/pipeline/releases/base1/l4`, shortName: 'module', extension: '.defs.ts',
    })];
    release.status = 'deleted';
    const missing = await resolveBase(MODULE);
    assert.equal(missing.refusal, releaseMissingRefusal(MODULE, 'base1'));
    assert.equal(missing.base, '');
    await assert.rejects(runPlDiff(MODULE), new RegExp(releaseMissingRefusal(MODULE, 'base1').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    assert.equal(host.files[keyOf({
      project: PROJECT, level: 4, folder: `${root}/pool/l2/web`, shortName: 'l4diff', extension: '.json',
    })], undefined);
  } finally {
    setModuleRoot(MODULE, null);
  }
});

void test('p4_13: a sealed revision is accepted without pipeline.json and records revision; one altered byte is refused', async () => {
  const files = loadFixtureFiles();
  const host = installHost();
  seedTree(host, MODULE, files);
  seedL5(host);
  const sealed = await (async () => {
    await prepareL4Change(PROJECT, MODULE);
    return sealL4Revision(PROJECT, MODULE, null);
  })();
  const root = `${MODULE}/pipeline/changes/${sealed.changeId}/revisions/${sealed.revisionId}/l4`;
  const pipelineKey = keyOf({
    project: PROJECT, level: 4, folder: `${root}/pipeline`, shortName: 'pipeline', extension: '.json',
  });
  const pipelineBefore = host.files[pipelineKey];
  assert.equal(pipelineBefore, undefined);
  const invocation = parsePlInvocation(`${MODULE} /candidate pipeline/changes/${sealed.changeId}/revisions/${sealed.revisionId}/l4`);
  try {
    setModuleRoot(MODULE, root);
    const facts = await gatherPlEntryFacts(MODULE);
    assert.equal(facts.pipelineStatus, '');
    assert.equal(plEntryRefusal(invocation, facts), '');
    assert.equal(facts.revision?.changeId, sealed.changeId);
    assert.equal(facts.revision?.revisionId, sealed.revisionId);
    assert.equal(facts.revision?.baseId, sealed.baseId);
    assert.equal(facts.revision?.manifestHash, await sha256Tobe(sealed.files));
    await writePlRevision(MODULE, facts.revision ?? null);
    const diff = await runPlDiff(MODULE);
    assert.equal(diff.base, `${MODULE}/pipeline/releases/${sealed.baseId}/l4`);
    assert.equal(diff.candidate, root);
    assert.deepEqual(diff.revision, facts.revision);
    const pipeline = JSON.parse(host.files[pipelineKey]?.content || 'null') as { revision: { revisionId: string } };
    assert.equal(pipeline.revision.revisionId, sealed.revisionId);
    for (const box of ['l1', 'l2'] as const) {
      const written = JSON.parse(host.files[keyOf({
        project: PROJECT, level: 4, folder: `${root}/pool/${box}/web`, shortName: 'l4diff', extension: '.json',
      })]?.content || 'null') as { revision: { revisionId: string }; base: string };
      assert.equal(written.revision.revisionId, sealed.revisionId);
      assert.equal(written.base, diff.base);
    }
    const rules = host.files[keyOf({
      project: PROJECT, level: 4, folder: root, shortName: 'rules', extension: '.defs.ts',
    })];
    assert.ok(rules);
    const beforeKeys = Object.keys(host.files).length;
    rules.content = `${rules.content.slice(0, -1)} `;
    const tampered = await gatherPlEntryFacts(MODULE);
    assert.equal(
      plEntryRefusal(invocation, tampered),
      revisionMissingRefusal(MODULE, sealed.changeId, sealed.revisionId),
    );
    await assert.rejects(
      runPlDiff(MODULE),
      new RegExp(revisionMissingRefusal(MODULE, sealed.changeId, sealed.revisionId).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')),
    );
    assert.equal(Object.keys(host.files).length, beforeKeys);
  } finally {
    setModuleRoot(MODULE, null);
  }
});

function paciente(field: Record<string, unknown>): L4DiffSnapshot {
  const entity = {
    schemaVersion: '2026-09-17-ns5-ontology-v3.1',
    entityId: 'Paciente',
    record: { fields: { sexo: { type: 'enum', derived: false, ...field } } },
    transitions: [],
  } as unknown as Ns5OntologyAnyEntity;
  return snapshotFromParsed({
    entities: [{ entity, source: 'ontology/Paciente.defs.ts' }],
    rules: null, access: null, workflows: null, integration: null,
  });
}

async function sealFromCanonical(files: Map<string, string>, edit?: (host: Host) => void) {
  const host = installHost();
  seedTree(host, MODULE, files);
  seedL5(host);
  await prepareL4Change(PROJECT, MODULE);
  edit?.(host);
  const sealed = await sealL4Revision(PROJECT, MODULE, null);
  const root = `${MODULE}/pipeline/changes/${sealed.changeId}/revisions/${sealed.revisionId}/l4`;
  return { host, sealed, root };
}

function planFile(host: Host, rel: string): Stored {
  const parts = splitRel(rel);
  const folder = parts.folder ? `${MODULE}/tobe/plan/${parts.folder}` : `${MODULE}/tobe/plan`;
  const file = host.files[keyOf({
    project: PROJECT, level: 4, folder, shortName: parts.shortName, extension: parts.extension,
  })];
  assert.ok(file, rel);
  return file;
}

void test('p4_38: a sealed rules-only change keeps the rule item and adds no artifact', async () => {
  const files = loadFixtureFiles();
  const { host, root } = await sealFromCanonical(files, current => {
    const rules = planFile(current, 'rules.defs.ts');
    rules.content = rules.content.replace(RULE_OLD, RULE_NEW);
  });
  try {
    setModuleRoot(MODULE, root);
    const diff = await runPlDiff(MODULE);
    assert.equal(diff.items.length, 1);
    assert.equal(diff.items[0].kind, 'rule');
    assert.equal(diff.items[0].source, 'rules.defs.ts');
    assert.equal(diff.items.some(item => item.kind === 'artifact'), false);
  } finally {
    setModuleRoot(MODULE, null);
  }
  void host;
});

void test('p4_38: a changed journey file becomes one artifact item', async () => {
  const files = loadFixtureFiles();
  const rel = 'journeys/matricularAluno.defs.ts';
  const { root } = await sealFromCanonical(files, current => {
    const journey = planFile(current, rel);
    journey.content = `${journey.content}\n`;
  });
  try {
    setModuleRoot(MODULE, root);
    const diff = await runPlDiff(MODULE);
    assert.equal(diff.items.length, 1);
    assert.deepEqual(diff.items[0], {
      changeId: `artifact:${rel}`,
      kind: 'artifact',
      op: 'changed',
      entity: '',
      source: rel,
    });
  } finally {
    setModuleRoot(MODULE, null);
  }
});

void test('p4_38: a workflows change outside title, description and trigger becomes one artifact', async () => {
  const files = loadFixtureFiles();
  const { root } = await sealFromCanonical(files, current => {
    const workflows = planFile(current, 'workflows.defs.ts');
    assert.equal(workflows.content.includes('"inProcess": false'), true);
    workflows.content = workflows.content.replace('"inProcess": false', '"inProcess": true');
  });
  try {
    setModuleRoot(MODULE, root);
    const diff = await runPlDiff(MODULE);
    assert.equal(diff.items.length, 1);
    assert.equal(diff.items[0].changeId, 'artifact:workflows.defs.ts');
    assert.equal(diff.items[0].kind, 'artifact');
    assert.equal(diff.items[0].op, 'changed');
    assert.equal(diff.items[0].entity, '');
    assert.equal(diff.items[0].source, 'workflows.defs.ts');
  } finally {
    setModuleRoot(MODULE, null);
  }
});

void test('p4_242: a module.defs.ts change that is only sourcePrompt adds no item', async () => {
  const files = loadFixtureFiles();
  const { root } = await sealFromCanonical(files, current => {
    const moduleDefs = planFile(current, 'module.defs.ts');
    moduleDefs.content = moduleDefs.content.replace(
      '"sourcePrompt": "criar mensalidadesAcademia',
      '"sourcePrompt": "pedido corrigido. criar mensalidadesAcademia',
    );
  });
  try {
    setModuleRoot(MODULE, root);
    const diff = await runPlDiff(MODULE);
    assert.equal(diff.items.some(item => item.source === 'module.defs.ts'), false);
    assert.equal(diff.items.length, 0);
  } finally {
    setModuleRoot(MODULE, null);
  }
});

void test('p4_242: sourcePrompt plus another module field stays one artifact', async () => {
  const files = loadFixtureFiles();
  const { root } = await sealFromCanonical(files, current => {
    const moduleDefs = planFile(current, 'module.defs.ts');
    moduleDefs.content = moduleDefs.content
      .replace('"title": "Mensalidades da academia"', '"title": "Mensalidades"')
      .replace(
        '"sourcePrompt": "criar mensalidadesAcademia',
        '"sourcePrompt": "pedido corrigido. criar mensalidadesAcademia',
      );
  });
  try {
    setModuleRoot(MODULE, root);
    const diff = await runPlDiff(MODULE);
    assert.equal(diff.items.length, 1);
    assert.equal(diff.items[0].changeId, 'artifact:module.defs.ts');
    assert.equal(diff.items[0].kind, 'artifact');
    assert.equal(diff.items[0].op, 'changed');
    assert.equal(diff.items[0].source, 'module.defs.ts');
  } finally {
    setModuleRoot(MODULE, null);
  }
});

void test('p4_414: a module.defs.ts change that is only assumptions, with or without sourcePrompt, adds no item', async () => {
  const assumption = '"assumptions": [{ "id": "a1", "text": "One decision.", "origin": "design", "refs": ["rules.one"] }]';
  for (const alsoPrompt of [false, true]) {
    const files = loadFixtureFiles();
    const { root } = await sealFromCanonical(files, current => {
      const moduleDefs = planFile(current, 'module.defs.ts');
      moduleDefs.content = moduleDefs.content.replace('"title": "Mensalidades da academia"', `"title": "Mensalidades da academia",\n  ${assumption}`);
      assert.ok(moduleDefs.content.includes(assumption));
      if (alsoPrompt) {
        moduleDefs.content = moduleDefs.content.replace(
          '"sourcePrompt": "criar mensalidadesAcademia',
          '"sourcePrompt": "pedido corrigido. criar mensalidadesAcademia',
        );
      }
    });
    try {
      setModuleRoot(MODULE, root);
      assert.equal((await runPlDiff(MODULE)).items.length, 0);
    } finally {
      setModuleRoot(MODULE, null);
    }
  }
});

void test('l4_p4_417: a module.defs.ts change that is only laterRequests, with assumptions, adds no item', async () => {
  const later = '"laterRequests": [{ "changeId": "change1", "at": "2026-01-02T03:04:05.000Z", "text": "One more thing." }]';
  const files = loadFixtureFiles();
  const { root } = await sealFromCanonical(files, current => {
    const moduleDefs = planFile(current, 'module.defs.ts');
    moduleDefs.content = moduleDefs.content.replace('"title": "Mensalidades da academia"', `"title": "Mensalidades da academia",\n  "assumptions": [],\n  ${later}`);
    assert.ok(moduleDefs.content.includes(later));
  });
  try {
    setModuleRoot(MODULE, root);
    assert.equal((await runPlDiff(MODULE)).items.length, 0);
  } finally {
    setModuleRoot(MODULE, null);
  }
});

void test('p4_242: an unchanged sealed revision adds no module.defs.ts item', async () => {
  const files = loadFixtureFiles();
  const { root } = await sealFromCanonical(files);
  try {
    setModuleRoot(MODULE, root);
    const diff = await runPlDiff(MODULE);
    assert.equal(diff.items.some(item => item.source === 'module.defs.ts'), false);
    assert.equal(diff.items.length, 0);
  } finally {
    setModuleRoot(MODULE, null);
  }
});

void test('a changed Improve card generates no implementation item', async () => {
  const files = loadFixtureFiles();
  files.set('improve.defs.ts', 'export const definition = {"title": "Old improve"};');
  const { host, sealed, root } = await sealFromCanonical(files, current => {
    seedTree(current, `${MODULE}/tobe/plan`, new Map([
      ['improve.defs.ts', 'export const definition = {"title": "New improve"};'],
    ]));
  });
  const manifest = host.files[keyOf({
    project: PROJECT, level: 4, folder: `${MODULE}/pipeline/changes/${sealed.changeId}/revisions/${sealed.revisionId}`,
    shortName: 'manifest', extension: '.json',
  })]!;
  manifest.content = JSON.stringify({ ...JSON.parse(manifest.content), changedPaths: ['improve.defs.ts'] });
  try {
    setModuleRoot(MODULE, root);
    assert.equal((await runPlDiff(MODULE)).items.some(item => item.changeId === 'artifact:improve.defs.ts'), false);
  } finally {
    setModuleRoot(MODULE, null);
  }
});

void test('a changed catalog card generates no implementation item', async () => {
  const files = loadFixtureFiles();
  files.set('catalog.defs.ts', 'export const definition = {"title": "Old title"};');
  const { host, sealed, root } = await sealFromCanonical(files, current => {
    seedTree(current, `${MODULE}/tobe/plan`, new Map([
      ['catalog.defs.ts', 'export const definition = {"title": "New title"};'],
    ]));
  });
  assert.deepEqual(sealed.changedPaths, []);
  const manifest = host.files[keyOf({
    project: PROJECT, level: 4, folder: `${MODULE}/pipeline/changes/${sealed.changeId}/revisions/${sealed.revisionId}`,
    shortName: 'manifest', extension: '.json',
  })]!;
  // Also exercise the fallback used when an older manifest lists a metadata-only path.
  manifest.content = JSON.stringify({ ...JSON.parse(manifest.content), changedPaths: ['catalog.defs.ts'] });
  try {
    setModuleRoot(MODULE, root);
    assert.deepEqual((await runPlDiff(MODULE)).items, []);
  } finally {
    setModuleRoot(MODULE, null);
  }
});

void test('p4_38: a revision manifest without changedPaths is refused', async () => {
  const files = loadFixtureFiles();
  const { host, sealed, root } = await sealFromCanonical(files);
  const manifest = host.files[keyOf({
    project: PROJECT,
    level: 4,
    folder: `${MODULE}/pipeline/changes/${sealed.changeId}/revisions/${sealed.revisionId}`,
    shortName: 'manifest',
    extension: '.json',
  })];
  assert.ok(manifest);
  const parsed = JSON.parse(manifest.content) as { changedPaths?: unknown };
  delete parsed.changedPaths;
  manifest.content = `${JSON.stringify(parsed, null, 2)}\n`;
  try {
    setModuleRoot(MODULE, root);
    await assert.rejects(runPlDiff(MODULE), /changedPaths/);
  } finally {
    setModuleRoot(MODULE, null);
  }
});

void test('p4_35: a field title change is one text-only field changed item', () => {
  const base = paciente({ title: 'Sexo', description: 'Sexo informado', values: [{ value: 'M', title: 'M' }] });
  const next = paciente({ title: 'Sexo biológico', description: 'Sexo informado', values: [{ value: 'M', title: 'M' }] });
  const items = diffL4Snapshots(base, next);
  assert.equal(items.length, 1);
  assert.equal(items[0].kind, 'field');
  assert.equal(items[0].op, 'changed');
  assert.equal(items[0].changeId, 'field:Paciente.sexo');
  assert.equal(isTextOnlyChange(items[0]), true);
});

void test('p4_35: an enum value label change is one text-only field changed item', () => {
  const base = paciente({ title: 'Sexo', values: [{ value: 'M', title: 'M' }, { value: 'F', title: 'F' }] });
  const next = paciente({ title: 'Sexo', values: [{ value: 'M', title: 'Masculino' }, { value: 'F', title: 'F' }] });
  const items = diffL4Snapshots(base, next);
  assert.equal(items.length, 1);
  assert.equal(items[0].kind, 'field');
  assert.equal(items[0].op, 'changed');
  assert.equal(isTextOnlyChange(items[0]), true);
});

void test('p4_65: required and maxLength changes are field items and not text', () => {
  const required = diffL4Snapshots(
    paciente({ title: 'Prioridade', required: true }),
    paciente({ title: 'Prioridade', required: false }),
  );
  assert.equal(required.length, 1);
  assert.equal(required[0].changeId, 'field:Paciente.sexo');
  assert.equal(required[0].op, 'changed');
  assert.equal((required[0].before as { required: boolean }).required, true);
  assert.equal((required[0].after as { required: boolean }).required, false);
  assert.equal(isTextOnlyChange(required[0]), false);

  const length = diffL4Snapshots(
    paciente({ title: 'Título', maxLength: 200 }),
    paciente({ title: 'Título', maxLength: 100 }),
  );
  assert.equal(length.length, 1);
  assert.equal(length[0].changeId, 'field:Paciente.sexo');
  assert.equal((length[0].before as { maxLength: number }).maxLength, 200);
  assert.equal((length[0].after as { maxLength: number }).maxLength, 100);
  assert.equal(isTextOnlyChange(length[0]), false);
});

void test('l4_p4_478: a precision change is a field item and not text', () => {
  const items = diffL4Snapshots(
    paciente({ title: 'Valor', type: 'money', precision: 2 }),
    paciente({ title: 'Valor', type: 'money', precision: 4 }),
  );
  assert.equal(items.length, 1);
  assert.equal(items[0].kind, 'field');
  assert.equal(items[0].op, 'changed');
  assert.equal((items[0].before as { precision: number }).precision, 2);
  assert.equal((items[0].after as { precision: number }).precision, 4);
  assert.equal(isTextOnlyChange(items[0]), false);
});

void test('p4_65: an attribute the slice does not name still shows up', () => {
  const items = diffL4Snapshots(
    paciente({ title: 'Horas', unique: false }),
    paciente({ title: 'Horas', unique: true }),
  );
  assert.equal(items.length, 1);
  assert.equal((items[0].after as { unique: boolean }).unique, true);
  assert.equal(isTextOnlyChange(items[0]), false);
});

void test('p4_65: a title change stays text when the other attributes match', () => {
  const items = diffL4Snapshots(
    paciente({ title: 'Prazo', description: 'Data', required: true, maxLength: 20 }),
    paciente({ title: 'Prazo final', description: 'Data', required: true, maxLength: 20 }),
  );
  assert.equal(items.length, 1);
  assert.equal(isTextOnlyChange(items[0]), true);
});

void test('p4_65: nested fields stay their own item and leave the parent slice', () => {
  const entity = (marker: string) => ({
    schemaVersion: '2026-09-17-ns5-ontology-v3.1',
    entityId: 'Paciente',
    record: { fields: { details: { type: 'object', fields: { horas: { type: 'number', title: marker } } } } },
    transitions: [],
  }) as unknown as Ns5OntologyAnyEntity;
  const snap = (marker: string) => snapshotFromParsed({
    entities: [{ entity: entity(marker), source: 'ontology/Paciente.defs.ts' }],
    rules: null, access: null, workflows: null, integration: null,
  });
  const items = diffL4Snapshots(snap('Horas'), snap('Estimativa'));
  assert.equal(items.length, 1);
  assert.equal(items[0].changeId, 'field:Paciente.details.horas');
  assert.equal(isTextOnlyChange(items[0]), true);
  assert.equal('fields' in snap('Horas').entities.Paciente.fields.details, false);
});

function processSnap(
  functions?: { functionId: string; description: string }[],
  extra?: { room?: 'exclusive' | 'person' | 'group'; tasks?: Ns5WorkflowsArtifact['processes'][number]['tasks'] },
): L4DiffSnapshot {
  const process = {
    processId: 'cicloTarefa',
    title: 'Ciclo',
    description: 'Ciclo da tarefa',
    trigger: { kind: 'manual' },
    tasks: extra?.tasks || [],
    ...(functions ? { functions } : {}),
    ...(extra?.room ? { room: extra.room } : {}),
  };
  return snapshotFromParsed({
    entities: [],
    rules: null,
    access: null,
    workflows: { processes: [process] } as Ns5WorkflowsArtifact,
    integration: null,
  });
}

void test('p4_45: a function added to a process is one process changed item and no artifact', () => {
  const items = diffL4Snapshots(processSnap(), processSnap([
    { functionId: 'iniciarTarefa', description: 'Abre a ocorrência.' },
  ]));
  assert.equal(items.length, 1);
  assert.equal(items[0].kind, 'process');
  assert.equal(items[0].op, 'changed');
  assert.equal(items[0].changeId, 'process:cicloTarefa');
  assert.equal(items.some(item => item.kind === 'artifact'), false);
});

void test('p4_51: a room added to a process is one process changed item and no artifact', () => {
  const items = diffL4Snapshots(processSnap(), processSnap(undefined, { room: 'group' }));
  assert.equal(items.length, 1);
  assert.equal(items[0].kind, 'process');
  assert.equal(items[0].op, 'changed');
  assert.equal(items[0].changeId, 'process:cicloTarefa');
  assert.equal(items.some(item => item.kind === 'artifact'), false);
});

void test('p4_51: a wake added to a wait is one process changed item and no artifact', () => {
  const wait = { taskId: 'aguardar', kind: 'wait' as const, description: 'Espera.', next: [] as string[] };
  const items = diffL4Snapshots(
    processSnap(undefined, { tasks: [wait] }),
    processSnap(undefined, { tasks: [{ ...wait, wake: { mode: 'periodic' as const, every: 'PT1H' } }] }),
  );
  assert.equal(items.length, 1);
  assert.equal(items[0].kind, 'process');
  assert.equal(items[0].op, 'changed');
  assert.equal(items[0].changeId, 'process:cicloTarefa');
  assert.equal(items.some(item => item.kind === 'artifact'), false);
});

void test('p4_51: the neutral room and wake on a recorded artifact emit no item', () => {
  const wait = { taskId: 'aguardar', kind: 'wait' as const, description: 'Espera.', next: [] as string[] };
  const items = diffL4Snapshots(
    processSnap(undefined, { tasks: [wait] }),
    processSnap(undefined, { room: 'exclusive', tasks: [{ ...wait, wake: { mode: 'none' as const } }] }),
  );
  assert.deepEqual(items, []);
});

function table(initialData?: string): L4DiffSnapshot {
  const entity = {
    schemaVersion: '2026-09-17-ns5-ontology-v3.1',
    entityId: 'Country',
    kind: 'entity',
    record: { fields: {} },
    transitions: [],
    ...(initialData !== undefined ? { initialData } : {}),
  } as unknown as Ns5OntologyAnyEntity;
  return snapshotFromParsed({
    entities: [{ entity, source: 'ontology/Country.defs.ts' }],
    rules: null, access: null, workflows: null, integration: null,
  });
}

void test('p4_57: a table without initialData on both sides emits no item', () => {
  assert.deepEqual(diffL4Snapshots(table(), table()), []);
});

void test('p4_57: initialData from empty to a sentence is one entity item', () => {
  const items = diffL4Snapshots(table(''), table('all ISO 3166-1 countries'));
  assert.equal(items.length, 1);
  assert.equal(items[0].kind, 'entity');
  assert.equal(items[0].op, 'changed');
  assert.equal(items[0].entity, 'Country');
});

// l4_p4_152 s4: the keeping period of a table is `storage.retentionDays`; the diff sees it with no change in plDiff.ts.
function keptTable(retentionDays?: number): L4DiffSnapshot {
  const entity = {
    schemaVersion: '2026-09-17-ns5-ontology-v3.1',
    entityId: 'Log',
    kind: 'entity',
    storage: { target: 'moduleDatabase', table: 'm_log', kind: 'timeSeries', ...(retentionDays !== undefined ? { retentionDays } : {}) },
    record: { fields: {} },
    transitions: [],
  } as unknown as Ns5OntologyAnyEntity;
  return snapshotFromParsed({
    entities: [{ entity, source: 'ontology/Log.defs.ts' }],
    rules: null, access: null, workflows: null, integration: null,
  });
}

void test('p4_152: retentionDays from absent to 90 is one entity item; the same on both sides is none', () => {
  const items = diffL4Snapshots(keptTable(), keptTable(90));
  assert.equal(items.length, 1);
  assert.equal(items[0].kind, 'entity');
  assert.equal(items[0].op, 'changed');
  assert.equal(items[0].entity, 'Log');
  assert.deepEqual(diffL4Snapshots(keptTable(), keptTable()), []);
  assert.deepEqual(diffL4Snapshots(keptTable(90), keptTable(90)), []);
});

// l4_p4_158 s4: `storage.timeField` and `uniqueKeys` of a series are read by the diff as they are.
function timed(timeField?: string, uniqueKeys?: string[][]): L4DiffSnapshot {
  const entity = {
    schemaVersion: '2026-09-17-ns5-ontology-v3.1',
    entityId: 'Log',
    kind: 'entity',
    storage: { target: 'moduleDatabase', table: 'm_log', kind: 'timeSeries', ...(timeField !== undefined ? { timeField } : {}) },
    record: { fields: {} },
    transitions: [],
    ...(uniqueKeys ? { uniqueKeys } : {}),
  } as unknown as Ns5OntologyAnyEntity;
  return snapshotFromParsed({
    entities: [{ entity, source: 'ontology/Log.defs.ts' }],
    rules: null, access: null, workflows: null, integration: null,
  });
}

function markedPlace(kind: 'role' | 'entity', filledBy: string): L4DiffSnapshot {
  const entity = {
    schemaVersion: '2026-09-17-ns5-ontology-v3.1',
    entityId: 'Party',
    kind,
    record: { fields: { status: { type: 'string', title: 'Status', filledBy } } },
    transitions: [],
  } as unknown as Ns5OntologyAnyEntity;
  return snapshotFromParsed({
    entities: [{ entity, source: 'ontology/Party.defs.ts' }],
    rules: null, access: null, workflows: null, integration: null,
  });
}

void test('l4_p4_370: legacy system against platform on a role is zero items', () => {
  assert.deepEqual(diffL4Snapshots(markedPlace('role', 'system'), markedPlace('role', 'platform')), []);
  assert.deepEqual(diffL4Snapshots(markedPlace('entity', 'system'), markedPlace('entity', 'module')), []);
  const crossed = diffL4Snapshots(markedPlace('entity', 'system'), markedPlace('entity', 'platform'));
  assert.equal(crossed.length, 1);
  assert.equal(crossed[0].kind, 'field');
});

void test('p4_158: timeField and uniqueKeys of a series are each one entity item; the same on both sides is none', () => {
  const byTime = diffL4Snapshots(timed(), timed('writtenAt'));
  assert.equal(byTime.length, 1);
  assert.equal(byTime[0].kind, 'entity');
  assert.equal(byTime[0].op, 'changed');
  const byKey = diffL4Snapshots(timed('writtenAt'), timed('writtenAt', [['code', 'writtenAt']]));
  assert.equal(byKey.length, 1);
  assert.deepEqual(diffL4Snapshots(timed('writtenAt'), timed('writtenAt')), []);
});

// l4_p4_127 s3: an entity that lives outside, as the diff sees it. Table to external, another connection and
// fields of the record are each an item; the diff reads `kind`, `connectionId` and `record.fields` as they are.
function outside(patch: { kind?: string; connectionId?: string; fields?: Record<string, unknown> } = {}): L4DiffSnapshot {
  const external = (patch.kind ?? 'external') === 'external';
  const entity = {
    schemaVersion: '2026-09-17-ns5-ontology-v3.1',
    entityId: 'Remote',
    kind: patch.kind ?? 'external',
    ...(external ? { connectionId: patch.connectionId ?? 'cm' } : {}),
    record: { fields: patch.fields ?? { name: { type: 'string', derived: false } } },
    transitions: [],
  } as unknown as Ns5OntologyAnyEntity;
  return snapshotFromParsed({
    entities: [{ entity, source: 'ontology/Remote.defs.ts' }],
    rules: null, access: null, workflows: null, integration: null,
  });
}

void test('p4_127: an external entity with the same connection and fields emits no item', () => {
  assert.deepEqual(diffL4Snapshots(outside(), outside()), []);
});

void test('p4_127: a table that becomes external is one entity item', () => {
  const items = diffL4Snapshots(outside({ kind: 'entity' }), outside());
  assert.deepEqual(items.map(item => [item.changeId, item.op]), [['entity:Remote', 'changed']]);
});

void test('p4_127: another connectionId on an external entity is one entity item', () => {
  const items = diffL4Snapshots(outside({ connectionId: 'cm' }), outside({ connectionId: 'someSystem' }));
  assert.deepEqual(items.map(item => [item.changeId, item.op]), [['entity:Remote', 'changed']]);
  assert.equal(isTextOnlyChange(items[0]), false, 'another connection is never a text change: it goes to the masters');
});

void test('p4_127: a field added to and a field removed from an external record are field items', () => {
  const two = { name: { type: 'string', derived: false }, body: { type: 'string', derived: false } };
  const added = diffL4Snapshots(outside(), outside({ fields: two }));
  assert.deepEqual(added.map(item => [item.kind, item.op]), [['field', 'added']]);
  const removed = diffL4Snapshots(outside({ fields: two }), outside());
  assert.deepEqual(removed.map(item => [item.kind, item.op]), [['field', 'removed']]);
});

void test('p4_35: an unchanged field with text emits no item', () => {
  const snap = paciente({ title: 'Sexo', description: 'Sexo informado', values: [{ value: 'M', title: 'Masculino' }] });
  assert.deepEqual(diffL4Snapshots(snap, snap), []);
});

function grantSnap(patch: Record<string, unknown>): L4DiffSnapshot {
  const grant = {
    grantId: 'membroTarefasProprias',
    actorRef: 'membroEquipe',
    title: 'Tarefas próprias',
    description: 'O membro vê as próprias tarefas.',
    entityRefs: ['Tarefa'],
    dataScope: { mode: 'own' },
    disclosure: { mode: 'fullRecord' },
    ...patch,
  };
  return snapshotFromParsed({
    entities: [],
    rules: null,
    access: { grants: [grant] } as unknown as Ns5AccessArtifact,
    workflows: null,
    integration: null,
  });
}

void test('p4_66: a grant description change is one text-only grant item', () => {
  const items = diffL4Snapshots(grantSnap({}), grantSnap({ description: 'O membro vê só as suas.' }));
  assert.equal(items.length, 1);
  assert.equal(items[0].changeId, 'grant:membroTarefasProprias');
  assert.equal(items[0].kind, 'grant');
  assert.equal(items[0].op, 'changed');
  assert.equal(isTextOnlyChange(items[0]), true);
});

void test('p4_66: a grant actorRef change is one grant item and not text', () => {
  const items = diffL4Snapshots(grantSnap({}), grantSnap({ actorRef: 'gestor' }));
  assert.equal(items.length, 1);
  assert.equal(items[0].kind, 'grant');
  assert.equal(items[0].op, 'changed');
  assert.equal((items[0].after as { actorRef: string }).actorRef, 'gestor');
  assert.equal(isTextOnlyChange(items[0]), false);
});

void test('p4_66: a task actorRef, a process trigger and a transition by are items and not text', () => {
  const task = { taskId: 'abrir', kind: 'act' as const, actorRef: 'membro', description: 'Abre.', next: [] as string[] };
  const tasks = diffL4Snapshots(
    processSnap(undefined, { tasks: [task] }),
    processSnap(undefined, { tasks: [{ ...task, actorRef: 'gestor' }] }),
  );
  assert.equal(tasks.length, 1);
  assert.equal(tasks[0].kind, 'task');
  assert.equal(tasks[0].op, 'changed');
  assert.equal(isTextOnlyChange(tasks[0]), false);

  const baseProcess = processSnap();
  const nextProcess = snapshotFromParsed({
    entities: [],
    rules: null,
    access: null,
    workflows: {
      processes: [{
        processId: 'cicloTarefa',
        title: 'Ciclo',
        description: 'Ciclo da tarefa',
        trigger: { kind: 'schedule' },
        tasks: [],
      }],
    } as Ns5WorkflowsArtifact,
    integration: null,
  });
  const processes = diffL4Snapshots(baseProcess, nextProcess);
  assert.equal(processes.length, 1);
  assert.equal(processes[0].kind, 'process');
  assert.equal(processes[0].changeId, 'process:cicloTarefa');
  assert.equal(isTextOnlyChange(processes[0]), false);

  const entity = (by: string[]) => ({
    schemaVersion: '2026-09-17-ns5-ontology-v3.1',
    entityId: 'Tarefa',
    kind: 'entity',
    record: { fields: {} },
    transitions: [{ transitionId: 'abrir', from: ['nova'], to: 'aberta', by, description: 'Abre.', ruleRefs: [] }],
  }) as unknown as Ns5OntologyAnyEntity;
  const transitionSnap = (by: string[]) => snapshotFromParsed({
    entities: [{ entity: entity(by), source: 'ontology/Tarefa.defs.ts' }],
    rules: null, access: null, workflows: null, integration: null,
  });
  const transitions = diffL4Snapshots(transitionSnap(['membro']), transitionSnap(['gestor']));
  assert.equal(transitions.length, 1);
  assert.equal(transitions[0].kind, 'transition');
  assert.equal(transitions[0].op, 'changed');
  assert.equal(isTextOnlyChange(transitions[0]), false);
});

function journeyRow(
  journeyId: string,
  goal: string,
  steps: Array<{ stepId: string; title?: string; description?: string }>,
  title = journeyId,
  indexTitle = title,
): { journey: Ns5JourneyArtifact; index: Ns5JourneyIndexEntry } {
  return {
    index: { journeyId, actorRef: 'membroEquipe', title: indexTitle },
    journey: {
      schemaVersion: '2026-09-10-ns5-journey-v1',
      journeyId,
      businessHash: 'hash-fora-do-slice',
      business: {
        actorRef: 'membroEquipe',
        title,
        goal,
        entry: { mode: 'coldStart' },
        steps: steps.map(step => ({
          stepId: step.stepId,
          kind: 'act' as const,
          entity: 'Tarefa',
          effect: 'create' as const,
          title: step.title || step.stepId,
          description: step.description || step.stepId,
        })),
        outcome: { statement: 'feito', evidence: [] },
      },
    } as Ns5JourneyArtifact,
  };
}

function journeysSnapshot(
  rows: Array<{ journey: Ns5JourneyArtifact; index: Ns5JourneyIndexEntry }>,
): L4DiffSnapshot {
  return snapshotFromParsed({
    entities: [], rules: null, access: null, workflows: null, integration: null, journeys: rows,
  });
}

void test('journey and step: goal, removed step, new journey, removed journey', () => {
  const base = journeysSnapshot([
    journeyRow('criarTarefa', 'criar', [
      { stepId: 'preencherTarefa' },
      { stepId: 'adicionarChecklist' },
    ]),
    journeyRow('cancelarTarefaCriada', 'cancelar', [{ stepId: 'cancelar' }]),
  ]);
  const goalOnly = journeysSnapshot([
    journeyRow('criarTarefa', 'criar com prazo', [
      { stepId: 'preencherTarefa' },
      { stepId: 'adicionarChecklist' },
    ]),
    journeyRow('cancelarTarefaCriada', 'cancelar', [{ stepId: 'cancelar' }]),
  ]);
  const goalItems = diffL4Snapshots(base, goalOnly);
  assert.equal(goalItems.length, 1);
  assert.equal(goalItems[0].changeId, 'journey:criarTarefa');
  assert.equal(goalItems[0].kind, 'journey');
  assert.equal(goalItems[0].op, 'changed');
  assert.equal(goalItems[0].source, 'journeys/criarTarefa.defs.ts');
  assert.equal(goalItems[0].entity, '');
  assert.equal((goalItems[0].before as { goal?: string }).goal, 'criar');
  assert.equal((goalItems[0].after as { goal?: string }).goal, 'criar com prazo');
  assert.equal('steps' in (goalItems[0].after as object), false);
  assert.equal('businessHash' in (goalItems[0].after as object), false);
  assert.equal('schemaVersion' in (goalItems[0].after as object), false);
  assert.equal((goalItems[0].after as { index?: { title?: string } }).index?.title, 'criarTarefa');
  assert.equal(isTextOnlyChange(goalItems[0]), false);

  const titleOnly = journeysSnapshot([
    journeyRow('criarTarefa', 'criar', [
      { stepId: 'preencherTarefa', title: 'Preencher' },
      { stepId: 'adicionarChecklist' },
    ], 'Criar tarefa', 'criarTarefa'),
    journeyRow('cancelarTarefaCriada', 'cancelar', [{ stepId: 'cancelar' }]),
  ]);
  const titleItems = diffL4Snapshots(base, titleOnly);
  assert.equal(titleItems.length, 2);
  assert.equal(titleItems.find(item => item.kind === 'journey')?.op, 'changed');
  assert.equal(isTextOnlyChange(titleItems.find(item => item.kind === 'journey')!), true);
  const stepTitle = titleItems.find(item => item.changeId === 'step:criarTarefa/preencherTarefa');
  assert.equal(stepTitle?.op, 'changed');
  assert.equal(isTextOnlyChange(stepTitle!), true);

  const stepGone = journeysSnapshot([
    journeyRow('criarTarefa', 'criar', [{ stepId: 'preencherTarefa' }]),
    journeyRow('cancelarTarefaCriada', 'cancelar', [{ stepId: 'cancelar' }]),
  ]);
  const removedStep = diffL4Snapshots(base, stepGone);
  assert.equal(removedStep.length, 1);
  assert.equal(removedStep[0].changeId, 'step:criarTarefa/adicionarChecklist');
  assert.equal(removedStep[0].kind, 'step');
  assert.equal(removedStep[0].op, 'removed');
  assert.equal(removedStep[0].entity, 'Tarefa');
  assert.equal(removedStep[0].source, 'journeys/criarTarefa.defs.ts');

  const added = journeysSnapshot([
    journeyRow('criarTarefa', 'criar', [
      { stepId: 'preencherTarefa' },
      { stepId: 'adicionarChecklist' },
    ]),
    journeyRow('cancelarTarefaCriada', 'cancelar', [{ stepId: 'cancelar' }]),
    journeyRow('duplicarTarefa', 'duplicar', [{ stepId: 'duplicar' }]),
  ]);
  const addedItems = diffL4Snapshots(base, added);
  assert.deepEqual(addedItems.map(item => `${item.op}:${item.changeId}`), [
    'added:journey:duplicarTarefa',
    'added:step:duplicarTarefa/duplicar',
  ]);

  const dropped = journeysSnapshot([
    journeyRow('criarTarefa', 'criar', [
      { stepId: 'preencherTarefa' },
      { stepId: 'adicionarChecklist' },
    ]),
  ]);
  const droppedItems = diffL4Snapshots(base, dropped);
  assert.deepEqual(droppedItems.map(item => `${item.op}:${item.changeId}`), [
    'removed:journey:cancelarTarefaCriada',
    'removed:step:cancelarTarefaCriada/cancelar',
  ]);
});

void test('loadSnapshot reads journeys/index and each journey file', async () => {
  const files = loadFixtureFiles();
  const rel = 'journeys/matricularAluno.defs.ts';
  const original = files.get(rel) || '';
  const goal = 'Registrar a matrícula de um aluno em um plano a partir de uma data de início.';
  assert.match(original, new RegExp(goal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  const candidateFiles = new Map(files);
  candidateFiles.set(rel, original.replace(goal, `${goal} Com comprovante.`));
  const host = installHost();
  seedTree(host, MODULE, files);
  seedTree(host, `${MODULE}/tobe/plan`, candidateFiles);
  try {
    setModuleRoot(MODULE, `${MODULE}/tobe/plan`);
    const diff = await runPlDiff(MODULE);
    assert.equal(diff.items.length, 1);
    assert.equal(diff.items[0].changeId, 'journey:matricularAluno');
    assert.equal(diff.items[0].kind, 'journey');
    assert.equal(diff.items[0].op, 'changed');
    assert.equal(diff.items[0].source, rel);
    assert.equal(isTextOnlyChange(diff.items[0]), false);
  } finally {
    setModuleRoot(MODULE, null);
  }
});

// l4_p4_118 s1: connections[], plugins[] and externalSystems of the integration artifact are diff items with every attribute.
const integrationSnap = (patch: Record<string, unknown> = {}): L4DiffSnapshot => snapshotFromParsed({
  entities: [], rules: null, access: null, workflows: null,
  integration: {
    schemaVersion: '2026-11-19-ns5-integration-v4',
    moduleName: 'codeReview',
    inbound: [],
    outbound: [],
    plugins: [{ pluginId: 'stripe', usedBy: ['pay.charge'], description: 'Cards.' }],
    connections: [
      { connectionId: 'repoHost', operationId: 'listChanges', direction: 'call', usedBy: ['review.pick'], description: 'Reads the changes.' },
      { connectionId: 'cm', operationId: 'readAgent', direction: 'call', usedBy: ['review.pick'], description: 'Reads an agent.' },
    ],
    externalSystems: [{
      id: 'repoHost',
      title: 'Repository host',
      description: 'Where the code lives.',
      settings: [{ id: 'repositoryAddress', title: 'Repository address', description: 'The repository.', secret: false }],
      operations: [
        { operationId: 'listChanges', direction: 'call', description: 'The latest changes.' },
        { operationId: 'changePushed', direction: 'serve', description: 'A change was pushed.' },
      ],
    }],
    ...patch,
  } as unknown as Ns5IntegrationArtifact,
});

void test('p4_118: the same integration artifact has no diff', () => {
  assert.deepEqual(diffL4Snapshots(integrationSnap(), integrationSnap()), []);
});

void test('p4_118: a connection row added, removed and changed is an item keyed by connectionId.operationId', () => {
  const rows = (extra: unknown[]) => [
    { connectionId: 'repoHost', operationId: 'listChanges', direction: 'call', usedBy: ['review.pick'], description: 'Reads the changes.' },
    ...extra,
  ];
  const added = diffL4Snapshots(integrationSnap(), integrationSnap({
    connections: rows([{ connectionId: 'cm', operationId: 'readAgent', direction: 'call', usedBy: ['review.pick'], description: 'Reads an agent.' }, { connectionId: 'cm', operationId: 'listAgents', direction: 'call', usedBy: ['review.pick'], description: 'Lists.' }]),
  }));
  assert.deepEqual(added.map(item => [item.changeId, item.op, item.kind]), [['connection:cm.listAgents', 'added', 'connection']]);
  assert.equal(added[0].source, 'integration.defs.ts');
  const removed = diffL4Snapshots(integrationSnap(), integrationSnap({ connections: rows([]) }));
  assert.deepEqual(removed.map(item => [item.changeId, item.op]), [['connection:cm.readAgent', 'removed']]);
  const changed = diffL4Snapshots(integrationSnap(), integrationSnap({
    connections: rows([{ connectionId: 'cm', operationId: 'readAgent', direction: 'call', usedBy: ['review.other'], description: 'Reads an agent.' }]),
  }));
  assert.deepEqual(changed.map(item => [item.changeId, item.op]), [['connection:cm.readAgent', 'changed']]);
  assert.equal(isTextOnlyChange(changed[0]), false);
});

void test('p4_118: a connection whose only difference is the description is text only', () => {
  const items = diffL4Snapshots(integrationSnap(), integrationSnap({
    connections: [
      { connectionId: 'repoHost', operationId: 'listChanges', direction: 'call', usedBy: ['review.pick'], description: 'Reads the changes, newest first.' },
      { connectionId: 'cm', operationId: 'readAgent', direction: 'call', usedBy: ['review.pick'], description: 'Reads an agent.' },
    ],
  }));
  assert.equal(items.length, 1);
  assert.equal(isTextOnlyChange(items[0]), true);
});

void test('p4_118: a plugin row is an item keyed by pluginId', () => {
  const items = diffL4Snapshots(integrationSnap(), integrationSnap({ plugins: [{ pluginId: 'stripe', usedBy: ['pay.charge', 'pay.refund'], description: 'Cards.' }] }));
  assert.deepEqual(items.map(item => [item.changeId, item.op, item.kind]), [['plugin:stripe', 'changed', 'plugin']]);
  const gone = diffL4Snapshots(integrationSnap(), integrationSnap({ plugins: [] }));
  assert.deepEqual(gone.map(item => [item.changeId, item.op]), [['plugin:stripe', 'removed']]);
});

void test('p4_118: a new system, a new setting and a removed operation are items of the system, with all its attributes', () => {
  const system = (settings: unknown[], operations: unknown[]) => ({
    externalSystems: [{
      id: 'repoHost', title: 'Repository host', description: 'Where the code lives.', settings, operations,
    }],
  });
  const setting = { id: 'repositoryAddress', title: 'Repository address', description: 'The repository.', secret: false };
  const list = { operationId: 'listChanges', direction: 'call', description: 'The latest changes.' };
  const pushed = { operationId: 'changePushed', direction: 'serve', description: 'A change was pushed.' };
  const newSetting = diffL4Snapshots(integrationSnap(), integrationSnap(system([setting, { id: 'accessKey', title: 'Access key', description: 'Reads.', secret: true }], [list, pushed])));
  assert.deepEqual(newSetting.map(item => [item.changeId, item.op]), [['externalSystem:repoHost', 'changed']]);
  assert.equal((newSetting[0].after as { settings: unknown[] }).settings.length, 2);
  assert.equal((newSetting[0].before as { settings: unknown[] }).settings.length, 1);
  assert.equal(isTextOnlyChange(newSetting[0]), false);
  const noOperation = diffL4Snapshots(integrationSnap(), integrationSnap(system([setting], [list])));
  assert.deepEqual(noOperation.map(item => [item.changeId, item.op]), [['externalSystem:repoHost', 'changed']]);
  assert.equal((noOperation[0].before as { operations: unknown[] }).operations.length, 2);
  const secretFlag = diffL4Snapshots(integrationSnap(), integrationSnap(system([{ ...setting, secret: true }], [list, pushed])));
  assert.equal(secretFlag.length, 1);
  const added = diffL4Snapshots(integrationSnap({ externalSystems: [] }), integrationSnap());
  assert.deepEqual(added.map(item => [item.changeId, item.op]), [['externalSystem:repoHost', 'added']]);
  const removed = diffL4Snapshots(integrationSnap(), integrationSnap({ externalSystems: [] }));
  assert.deepEqual(removed.map(item => [item.changeId, item.op]), [['externalSystem:repoHost', 'removed']]);
});

void test('p4_118: a system whose only difference is title or description is text only', () => {
  const items = diffL4Snapshots(integrationSnap(), integrationSnap({
    externalSystems: [{
      id: 'repoHost', title: 'Code host', description: 'Where the code of a project lives.',
      settings: [{ id: 'repositoryAddress', title: 'Repository address', description: 'The repository.', secret: false }],
      operations: [
        { operationId: 'listChanges', direction: 'call', description: 'The latest changes.' },
        { operationId: 'changePushed', direction: 'serve', description: 'A change was pushed.' },
      ],
    }],
  }));
  assert.equal(items.length, 1);
  assert.equal(isTextOnlyChange(items[0]), true);
});

void test('p4_118: an artifact with none of the new lists (v2, v3) gives no new item', () => {
  const old = snapshotFromParsed({
    entities: [], rules: null, access: null, workflows: null,
    integration: { schemaVersion: '2026-09-12-ns5-integration-v2', moduleName: 'm', inbound: [], outbound: [], plugins: [] } as unknown as Ns5IntegrationArtifact,
  });
  assert.deepEqual(old.connections, {});
  assert.deepEqual(old.plugins, {});
  assert.deepEqual(old.externalSystems, {});
  assert.deepEqual(diffL4Snapshots(old, old), []);
});

void test('p4_118 s2 ensaio: a candidate that declares a system lists connection and externalSystem items; the outbound control stays out', async () => {
  const files = loadFixtureFiles();
  const baseIntegration = files.get('integration.defs.ts') || '';
  assert.match(baseIntegration, /"plugins": \[\]/);
  const candidateIntegration = baseIntegration
    .replace('2026-09-12-ns5-integration-v2', '2026-11-19-ns5-integration-v4')
    .replace('"plugins": []', `"plugins": [],
  "connections": [
    { "connectionId": "repoHost", "operationId": "listChanges", "direction": "call", "usedBy": ["agendar.escolher"], "description": "Reads the changes." }
  ],
  "externalSystems": [
    {
      "id": "repoHost", "title": "Repository host", "description": "Where the code lives.",
      "settings": [{ "id": "accessKey", "title": "Access key", "description": "Reads the repository.", "secret": true }],
      "operations": [{ "operationId": "listChanges", "direction": "call", "description": "The latest changes." }]
    }
  ]`);
  assert.notEqual(candidateIntegration, baseIntegration);
  const candidateFiles = new Map(files);
  candidateFiles.set('integration.defs.ts', candidateIntegration);
  const host = installHost();
  seedTree(host, MODULE, files);
  seedTree(host, `${MODULE}/pipeline/releases/base1/l4`, files);
  seedTree(host, `${MODULE}/tobe/plan`, candidateFiles);
  seed(
    host,
    { level: 4, folder: `${MODULE}/pipeline/releases`, shortName: 'index', extension: '.json' },
    `${JSON.stringify({
      schemaVersion: '2026-09-20-nr-module-revision-v1',
      releases: [{ baseId: 'base1', createdAt: '2026-09-20T00:00:00.000Z', provenance: { status: 'unverified', label: 'test' } }],
    }, null, 2)}\n`,
  );
  try {
    setModuleRoot(MODULE, `${MODULE}/tobe/plan`);
    const diff = await runPlDiff(MODULE);
    assert.deepEqual(diff.items.map(item => `${item.changeId} ${item.op}`), [
      'connection:repoHost.listChanges added',
      'externalSystem:repoHost added',
    ]);
    assert.equal(diff.items.every(item => item.source === 'integration.defs.ts'), true);
    // The transport accepts the new kinds: the effort file that carries them passes its gate.
    const effort = validateChangeEffort({
      schemaVersion: CHANGE_EFFORT_SCHEMA_VERSION,
      module: MODULE,
      base: { baseId: 'base1', revisionId: 'rev-1', candidateRoot: 'tobe/plan' },
      request: { text: 'declare the repository host', items: diff.items },
      masters: [],
      perItem: [],
      merged: { create: [], regenerateDefs: [], materialize: [], remove: [], runAgents: [], abend: [] },
      untouched: { count: 0, sealHash: 'sha256:abc' },
      status: 'simple',
    });
    assert.equal(effort.ok || !effort.issues.some(issue => /request\.items/.test(issue.path)), true, JSON.stringify(effort));
    // Control: the same check does refuse a kind that does not exist.
    const bogus = validateChangeEffort({ schemaVersion: CHANGE_EFFORT_SCHEMA_VERSION, module: MODULE, base: { baseId: 'b', revisionId: 'r', candidateRoot: 'c' }, request: { text: 't', items: [{ ...diff.items[0], kind: 'notAKind' }] }, masters: [], perItem: [], merged: {}, untouched: { count: 0, sealHash: 'x' }, status: 'simple' });
    assert.equal(!bogus.ok && bogus.issues.some(issue => issue.path === 'request.items[0].kind'), true);
  } finally {
    setModuleRoot(MODULE, null);
  }
});

void test('l4_p4_130 s3b: a missing effect against a present effect is an inbound change', () => {
  const row = (effect?: 'update'): Ns5IntegrationArtifact => ({
    schemaVersion: NS5_INTEGRATION_SCHEMA_VERSION,
    moduleName: 'localModule',
    inbound: [{
      id: 'noteArrived',
      kind: 'event',
      from: 'organization',
      writes: [],
      ...(effect ? { effect } : {}),
      description: 'A notice arrived.',
      entityRefs: [],
    }],
    outbound: [],
    plugins: [],
  });
  const empty = { entities: [], rules: null, access: null, workflows: null };
  const items = diffL4Snapshots(
    snapshotFromParsed({ ...empty, integration: row() }),
    snapshotFromParsed({ ...empty, integration: row('update') }),
  );
  assert.deepEqual(items.map(item => `${item.kind} ${item.op}`), ['inbound changed']);
  assert.equal(isTextOnlyChange(items[0]), false);
});

void test('p4_133: entityEffects on an arrival is a changed inbound or connection item', () => {
  const empty = { entities: [], rules: null, access: null, workflows: null };
  const inbound = (effects: Array<'create' | 'update'>): Ns5IntegrationArtifact => ({
    schemaVersion: '2026-11-20-ns5-integration-v5',
    moduleName: 'localModule',
    inbound: [{
      id: 'itemArrived',
      kind: 'event',
      from: 'organization',
      description: 'An item arrived.',
      entityRefs: [],
      entityEffects: [{ entityId: 'Item', effects }],
    }],
    outbound: [],
    plugins: [],
  });
  const changedEffects = diffL4Snapshots(
    snapshotFromParsed({ ...empty, integration: inbound(['create']) }),
    snapshotFromParsed({ ...empty, integration: inbound(['create', 'update']) }),
  );
  assert.deepEqual(changedEffects.map(item => `${item.kind} ${item.op}`), ['inbound changed']);
  assert.equal(isTextOnlyChange(changedEffects[0]), false);
  const beforeInbound = changedEffects[0].before as { entityEffects?: unknown };
  const afterInbound = changedEffects[0].after as { entityEffects?: unknown };
  assert.deepEqual(beforeInbound.entityEffects, [{ entityId: 'Item', effects: ['create'] }]);
  assert.deepEqual(afterInbound.entityEffects, [{ entityId: 'Item', effects: ['create', 'update'] }]);

  const legacy: Ns5IntegrationArtifact = {
    schemaVersion: NS5_INTEGRATION_SCHEMA_VERSION,
    moduleName: 'localModule',
    inbound: [{
      id: 'itemArrived',
      kind: 'event',
      from: 'organization',
      writes: ['Item'],
      effect: 'create',
      description: 'An item arrived.',
      entityRefs: [],
    }],
    outbound: [],
    plugins: [],
  };
  const replaced = diffL4Snapshots(
    snapshotFromParsed({ ...empty, integration: legacy }),
    snapshotFromParsed({ ...empty, integration: inbound(['create']) }),
  );
  assert.deepEqual(replaced.map(item => `${item.kind} ${item.op}`), ['inbound changed']);
  assert.equal(isTextOnlyChange(replaced[0]), false);

  const connection = (effects: Array<'create' | 'update'>): Ns5IntegrationArtifact => ({
    schemaVersion: '2026-11-20-ns5-integration-v5',
    moduleName: 'localModule',
    inbound: [],
    outbound: [],
    plugins: [],
    connections: [{
      connectionId: 'remote',
      operationId: 'itemArrived',
      direction: 'serve',
      usedBy: ['A notice arrived.'],
      description: 'An item arrived.',
      entityRefs: [],
      entityEffects: [{ entityId: 'Item', effects }],
    }],
  });
  const changedConnection = diffL4Snapshots(
    snapshotFromParsed({ ...empty, integration: connection(['create']) }),
    snapshotFromParsed({ ...empty, integration: connection(['create', 'update']) }),
  );
  assert.deepEqual(changedConnection.map(item => `${item.kind} ${item.op}`), ['connection changed']);
  assert.equal(isTextOnlyChange(changedConnection[0]), false);
  const beforeConnection = changedConnection[0].before as { entityEffects?: unknown };
  const afterConnection = changedConnection[0].after as { entityEffects?: unknown };
  assert.deepEqual(beforeConnection.entityEffects, [{ entityId: 'Item', effects: ['create'] }]);
  assert.deepEqual(afterConnection.entityEffects, [{ entityId: 'Item', effects: ['create', 'update'] }]);
});

void test('a change of whenMissing or of carries is a change of the integration row (l4_p4_415)', () => {
  const snap = (how: string, carries?: string[]) => snapshotFromParsed({
    entities: [], rules: null, access: null, workflows: null,
    integration: {
      schemaVersion: NS5_INTEGRATION_SCHEMA_VERSION, moduleName: 'buyer', plugins: [],
      inbound: [{
        id: 'closed', kind: 'event', from: 'sales', description: 'x', entityRefs: [],
        maps: [{ field: 'Item.note', from: '', whenMissing: { source: 'fixed', how } }],
      }],
      outbound: [{ id: 'done', kind: 'event', to: 'any', event: 'done', on: 'Item.create', description: 'x', entityRefs: ['Item'], ...(carries ? { carries } : {}) }],
    },
  });
  assert.deepEqual(diffL4Snapshots(snap('a'), snap('a')), []);
  assert.deepEqual(diffL4Snapshots(snap('a'), snap('b', ['Item.id'])).map(item => `${item.changeId} ${item.op}`), ['inbound:closed changed', 'outbound:done changed']);
});

