/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/suite/cases.test.ts" enhancement="_blank" />

/**
 * l4_p4_298 s2: the 18 cases of the New Release test suite, the composite and case 20 (the split of a step cited by the integration), written without a model and without the network.
 * What is checked here:
 * - the frozen base modules in `fixtures/` are the ones of `fixtures/manifest.json` (md5 of every file, no extra and no missing file);
 * - every case has its fields, its base module and its siblings exist, and its digest is the one of the manifest;
 * - every file and every path of the matcher exists in the base module, or is marked new (and then its parent exists);
 * - the matcher is satisfiable: a hand-made result for each case passes it, and the same result plus one change outside it does not;
 * - the matcher agrees with two real promoted diffs (the 293 process and the 289 correction).
 * The runner that sends a case to the model is phase 2; nothing here calls one.
 */

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  diffModules,
  fileMatches,
  jsonPathExists,
  matchDiff,
  parentPointer,
  pointerSegments,
  ruleOps,
  type NrpSuiteCase,
} from '/_102035_/l2/agentNewReleasePrompt/suite/diffMatcher.js';
import { NRP_ARTIFACT_KINDS } from '/_102035_/l2/agentNewReleasePrompt/steps/triage20/triage20.js';
import { extractNs4ClassicJsonObject } from '/_102035_/l2/solution/helpers/ns4ClassicDefs.js';

type Json = Record<string, any>;
type Files = Record<string, Json>;

const HERE = dirname(fileURLToPath(import.meta.url));
const FIXTURES = join(HERE, 'fixtures');
const CASES_DIR = join(HERE, 'cases');
const SUFFIX = '.txt';
const CASE_COUNT = 20;
const COMPOSITE_NUMBER = 19;

interface Manifest { modules: Record<string, Record<string, string>> }

const md5 = (data: Buffer | string) => createHash('md5').update(data).digest('hex');
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const MANIFEST = JSON.parse(readFileSync(join(FIXTURES, 'manifest.json'), 'utf8')) as Manifest;

function listFiles(root: string): string[] {
  const found: string[] = [];
  const walk = (folder: string) => {
    for (const name of readdirSync(folder)) {
      const full = join(folder, name);
      if (statSync(full).isDirectory()) walk(full);
      else found.push(relative(root, full));
    }
  };
  walk(root);
  return found.sort();
}

/** The parsed JSON of every `.defs.ts` of a fixture, by its path inside the module. */
function readFixture(name: string): Files {
  const root = join(FIXTURES, name);
  const files: Files = {};
  for (const stored of listFiles(root)) {
    assert.ok(stored.endsWith(SUFFIX), `${name}/${stored} does not end with ${SUFFIX}`);
    files[stored.slice(0, -SUFFIX.length)] = JSON.parse(extractNs4ClassicJsonObject(readFileSync(join(root, stored), 'utf8'))) as Json;
  }
  return files;
}

const digestOf = (name: string) => md5(Object.entries(MANIFEST.modules[name]).sort(([a], [b]) => (a < b ? -1 : 1)).map(([file, hash]) => `${file} ${hash}\n`).join(''));

function loadCases(): Array<{ file: string; value: NrpSuiteCase }> {
  return readdirSync(CASES_DIR).filter(name => name.endsWith('.json')).sort()
    .map(file => ({ file, value: JSON.parse(readFileSync(join(CASES_DIR, file), 'utf8')) as NrpSuiteCase }));
}

/** The kind of the agent that owns a file of a module. */
function kindOfFile(file: string): string {
  if (file.startsWith('ontology/')) return 'ontology';
  if (file.startsWith('journeys/')) return 'journeys';
  if (file === 'module.defs.ts') return 'module';
  return file.replace('.defs.ts', '');
}

const CASES = loadCases();

void test('the frozen fixtures are the ones of the manifest: every file md5, no file extra and none missing', () => {
  assert.ok(Object.keys(MANIFEST.modules).length >= 5, 'the manifest lists the base modules');
  for (const [name, expected] of Object.entries(MANIFEST.modules)) {
    const stored = listFiles(join(FIXTURES, name));
    assert.deepEqual(stored.map(file => file.slice(0, -SUFFIX.length)), Object.keys(expected).sort(), `files of ${name}`);
    for (const [file, hash] of Object.entries(expected)) {
      assert.equal(md5(readFileSync(join(FIXTURES, name, `${file}${SUFFIX}`))), hash, `${name}/${file} changed after it was frozen`);
    }
    assert.ok(!stored.some(file => /(^|\/)(pipeline|pool|tobe)\//u.test(file)), `${name} holds a folder that is not part of the module`);
  }
});

void test('the suite has the 18 cases, the composite and case 20, numbered one to twenty, each in a file named <nn>_<type>.json', () => {
  assert.equal(CASES.length, CASE_COUNT);
  assert.deepEqual(CASES.map(({ value }) => value.number), Array.from({ length: CASE_COUNT }, (_, index) => index + 1));
  for (const { file, value } of CASES) {
    assert.equal(file, `${String(value.number).padStart(2, '0')}_${value.type}.json`);
    assert.equal(value.id, file.replace(/\.json$/u, ''));
  }
  assert.deepEqual(CASES.filter(({ value }) => value.composite).map(({ value }) => value.number), [COMPOSITE_NUMBER]);
  assert.ok(CASES[COMPOSITE_NUMBER - 1].value.kinds.length >= 2, 'the composite has two kinds or more');
});

for (const { value } of CASES) {
  const label = `case ${value.id}`;
  const kinds = new Set<string>([...NRP_ARTIFACT_KINDS, 'module']);

  void test(`${label}: fields, base module, siblings and kinds`, () => {
    for (const key of ['id', 'type', 'title', 'request', 'moduleName', 'fixture', 'baseDigest', 'notes'] as const) {
      assert.ok(typeof value[key] === 'string' && value[key].trim() !== '', `${key} is a text`);
    }
    assert.ok(Number.isInteger(value.number));
    assert.ok(Array.isArray(value.siblings) && Array.isArray(value.kinds) && Array.isArray(value.optionalKinds));
    assert.equal(typeof value.composite, 'boolean');
    assert.equal(typeof value.triage?.mayClarify, 'boolean');
    assert.ok(value.triage.mayClarify ? typeof value.triage.clarificationAnswer === 'string' && value.triage.clarificationAnswer !== '' : value.triage.clarificationAnswer === null);
    assert.ok(value.knownGap === null || typeof value.knownGap === 'string');
    assert.ok(MANIFEST.modules[value.fixture], `the base module ${value.fixture} is not frozen`);
    assert.equal(value.baseDigest, digestOf(value.fixture), 'the base module changed after the case was written');
    assert.ok(value.fixture === value.moduleName || value.fixture.startsWith(`${value.moduleName}_`), 'the fixture is the module or a state of it');
    for (const sibling of value.siblings) assert.ok(MANIFEST.modules[sibling], `the sibling ${sibling} is not frozen`);
    assert.ok(value.kinds.length >= 1);
    for (const kind of [...value.kinds, ...value.optionalKinds]) assert.ok(kinds.has(kind), `${kind} is not a kind`);
    assert.equal(value.kinds.includes('module'), value.knownGap !== null, 'the kind module is the known gap of the agent');
  });

  void test(`${label}: the files and paths of the matcher exist in the base module, or are marked new`, () => {
    const base = readFixture(value.fixture);
    assert.ok(value.matcher.files.length >= 1);
    for (const rule of value.matcher.files) {
      if (rule.status === 'added') {
        if (!rule.file.includes('*')) assert.ok(!(rule.file in base), `${rule.file} is already in the base`);
        assert.equal(rule.paths, undefined, `${rule.file}: an added file has no paths`);
        continue;
      }
      assert.ok(!rule.file.includes('*'), `${rule.file}: only an added file may be a pattern`);
      assert.ok(rule.file in base, `${rule.file} is not in the base module`);
      if (rule.status === 'removed') {
        assert.equal(rule.paths, undefined);
        continue;
      }
      assert.ok(rule.paths?.length, `${rule.file}: a modified file lists what may change`);
      for (const path of rule.paths) {
        pointerSegments(path.path);
        assert.ok(!(path.new && path.ops), `${rule.file} ${path.path}: new says the op already`);
        if (path.new) {
          assert.ok(path.exact, `${rule.file} ${path.path}: a new path is exact`);
          assert.ok(jsonPathExists(base[rule.file], parentPointer(path.path)), `${rule.file} ${path.path}: the parent is not in the base`);
          if (!path.path.includes('*')) assert.ok(!jsonPathExists(base[rule.file], path.path), `${rule.file} ${path.path}: it is already in the base`);
        } else {
          assert.ok(jsonPathExists(base[rule.file], path.path), `${rule.file} ${path.path}: it is not in the base and is not marked new`);
          if (ruleOps(path).length === 1 && ruleOps(path)[0] === 'add') assert.ok(!path.exact || path.path.includes('*'), `${rule.file} ${path.path}: an exact add of a known path`);
        }
      }
    }
    const required = value.matcher.files.filter(rule => !rule.optional && !rule.group);
    assert.ok(required.length || value.matcher.files.some(rule => rule.group), 'the matcher requires something');
    for (const rule of required) {
      assert.ok(new Set([...value.kinds, ...value.optionalKinds]).has(kindOfFile(rule.file.replace('*', 'x')) as never), `${rule.file} is of a kind the case does not name`);
    }
  });
}

/** What a good answer to each case looks like on the base module: the smallest change that fulfils the request. */
const GOOD: Record<number, (files: Files) => void> = {
  1: files => { files['ontology/ContratoLocacao.defs.ts'].record.fields.details.fields.telefoneContatoCliente = { type: 'string', title: 'Telefone de contato', description: 'Telefone do cliente.' }; },
  2: files => {
    files['ontology/Vistoria.defs.ts'] = { schemaVersion: '2026-09-17-ns5-ontology-v3.1', moduleName: 'locacaoEquipamentos', entityId: 'Vistoria' };
    files['ontology/index.defs.ts'].entities.push({ entityId: 'Vistoria', kind: 'entity', class: 'supporting' });
    files['ontology/index.defs.ts'].relationships.push({ relationshipId: 'vistoriaEquipamento', from: 'Vistoria', to: 'Equipamento' });
  },
  3: files => {
    const entity = files['ontology/ContratoLocacao.defs.ts'];
    entity.lifecycleStates.push({ state: 'suspenso', reachedBy: 'actor' });
    entity.transitions.push({ transitionId: 'suspender', from: ['aberto'], to: 'suspenso', by: ['atendente'] }, { transitionId: 'reativar', from: ['suspenso'], to: 'aberto', by: ['atendente'] });
    entity.record.fields.status.values.push({ value: 'suspenso', title: 'Suspenso' });
  },
  4: files => {
    files['journeys/consultarContratosAtrasados.defs.ts'] = { journeyId: 'consultarContratosAtrasados' };
    files['journeys/index.defs.ts'].journeys.push({ journeyId: 'consultarContratosAtrasados', actorRef: 'atendente', title: 'Consultar contratos atrasados' });
    files['workflows.defs.ts'].journeyDecisions.push({ journeyId: 'consultarContratosAtrasados', inProcess: false });
  },
  5: files => {
    delete files['journeys/consultarSituacaoEquipamentos.defs.ts'];
    files['journeys/index.defs.ts'].journeys.splice(2, 1);
    files['workflows.defs.ts'].journeyDecisions.splice(2, 1);
  },
  6: files => {
    files['rules.defs.ts'].rules.equipamentoEmManutencaoNaoAluga = 'Um equipamento em manutenção não entra em contrato de locação.';
    files['ontology/ContratoItem.defs.ts'].rules.push('equipamentoEmManutencaoNaoAluga');
  },
  7: files => {
    delete files['rules.defs.ts'].rules.equipamentoSemSobreposicao;
    files['ontology/Equipamento.defs.ts'].rules.splice(3, 1);
    files['ontology/ContratoItem.defs.ts'].rules.splice(0, 1);
  },
  8: files => { files['ontology/ContratoLocacao.defs.ts'].description += ' O contrato só se encerra quando todos os equipamentos foram devolvidos.'; },
  9: files => { files['ontology/ContratoLocacao.defs.ts'].capabilities['locate.byText'] = 'Busca contratos pelo número ou pelo nome do cliente.'; },
  10: files => { files['access.defs.ts'].grants.push({ grantId: 'gerenteContratos', actorRef: 'gerente', entityRefs: ['ContratoLocacao'], disclosure: { mode: 'fullRecord' } }); },
  11: files => { files['workflows.defs.ts'].processes.push({ processId: 'promoteFirstWaitlisted', trigger: { kind: 'event', event: 'Registration.cancel' }, tasks: [] }); },
  12: files => {
    files['workflows.defs.ts'].processes.push({ processId: 'avisoMensal', trigger: { kind: 'scheduled', schedule: '0 8 1 * *' }, tasks: [] });
    files['integration.defs.ts'].connections = [{ connectionId: 'cm', operationId: 'notifyPerson', direction: 'call', usedBy: ['avisoMensal.avisar'] }];
  },
  13: files => { files['integration.defs.ts'].outbound.push({ id: 'tarefaEnviadaRevisao', kind: 'event', to: 'any', event: 'tarefaEnviadaRevisao', on: 'Tarefa.enviarRevisao', entityRefs: ['Tarefa'] }); },
  14: files => { files['integration.defs.ts'].inbound.push({ id: 'contratoDevolvido', kind: 'event', from: 'locacaoEquipamentos', event: 'contratoLocacaoDevolvido', entityRefs: [], entityEffects: [{ entityId: 'Tarefa', effects: ['create'] }], maps: [] }); },
  15: files => {
    const integration = files['integration.defs.ts'];
    integration.schemaVersion = '2026-11-20-ns5-integration-v4';
    integration.externalSystems = [{ id: 'servicoCep', title: 'Serviço de CEP', settings: [], operations: [{ operationId: 'consultarCep', direction: 'call' }] }];
    integration.connections = [{ connectionId: 'servicoCep', operationId: 'consultarCep', direction: 'call', usedBy: ['criarContratoLocacao.selecionarCliente'] }];
  },
  16: files => {
    const entity = files['ontology/ContratoLocacao.defs.ts'];
    entity.record.fields.dataEfetivaDevolucao = entity.record.fields.dataDevolucaoReal;
    delete entity.record.fields.dataDevolucaoReal;
    entity.transitions[0].payload = ['dataEfetivaDevolucao'];
  },
  17: files => {
    delete files['ontology/PainelCompras.defs.ts'];
    files['ontology/index.defs.ts'].entities.splice(7, 1);
    files['access.defs.ts'].grants.splice(3, 1);
    delete files['journeys/verPainelCompras.defs.ts'];
    files['journeys/index.defs.ts'].journeys.splice(7, 1);
    files['workflows.defs.ts'].journeyDecisions.splice(7, 1);
  },
  18: files => { files['module.defs.ts'].productLanguages.push('en'); },
  19: files => {
    files['integration.defs.ts'].inbound[0].entityEffects.pop();
    files['integration.defs.ts'].inbound[0].description = 'When purchasing registers a receipt, stock registers the entry movement.';
    files['ontology/StockMovement.defs.ts'].record.fields.movementType.filledBy = 'system';
  },
  20: files => {
    const steps = files['journeys/activateSlackBot.defs.ts'].business.steps;
    steps.splice(1, 1,
      { stepId: 'checkBotWithSlack', kind: 'act', entity: 'SlackBot', effect: 'update', title: 'Check Bot with Slack', description: 'Check the bot with Slack and record the result whether it passes or fails.', icon: 'circle-check' },
      { stepId: 'activateVerifiedBot', kind: 'act', entity: 'SlackBot', effect: 'transition', transitionRef: 'activate', title: 'Activate Bot', description: 'Only after the check passed.', icon: 'circle-check' });
    files['integration.defs.ts'].connections[0].usedBy[0] = 'activateSlackBot.checkBotWithSlack';
    files['rules.defs.ts'].rules.conversationStartsWithIncomingMessage += ' The conversation is created whatever happens to that message afterwards.';
  },
};

/** The alternative answers that the matcher also accepts (a group of paths or files). */
const GOOD_ALTERNATIVES: Record<number, Array<(files: Files) => void>> = {
  1: [files => { files['ontology/ContratoLocacao.defs.ts'].record.fields.telefoneContatoCliente = { type: 'string', indexed: true, title: 'Telefone' }; }],
  6: [
    files => { files['ontology/ContratoLocacao.defs.ts'].rules.push('equipamentoEmManutencaoNaoAluga'); },
    files => { files['ontology/Equipamento.defs.ts'].rules.push('equipamentoEmManutencaoNaoAluga'); },
  ],
  10: [files => { files['access.defs.ts'].grants[2].disclosure.mode = 'fullRecord'; }],
};

for (const { value } of CASES) {
  const base = () => readFixture(value.fixture);
  const good = (alternative?: (files: Files) => void) => {
    const after = clone(base());
    (GOOD[value.number])(after);
    if (alternative) alternative(after);
    return after;
  };

  void test(`case ${value.id}: a hand-made result passes the matcher, and one change outside it does not`, () => {
    const before = base();
    const result = matchDiff(value.matcher, diffModules(before, good()));
    assert.deepEqual(result.violations, [], 'the result of the case');
    assert.equal(result.ok, true);

    // A file the case does not allow to change.
    const stranger = ['module.defs.ts', 'access.defs.ts', 'rules.defs.ts'].find(file => !value.matcher.files.some(rule => fileMatches(rule.file, file)))!;
    const extraFile = good();
    extraFile[stranger].moduleName = 'other';
    const outside = matchDiff(value.matcher, diffModules(before, extraFile));
    assert.equal(outside.ok, false);
    assert.ok(outside.violations.some(line => line.startsWith(`${stranger}:`)), outside.violations.join('\n'));

    // A path the allowed file does not allow to change.
    const allowed = value.matcher.files.find(rule => rule.status === 'modified')!.file;
    const extraPath = good();
    extraPath[allowed].moduleName = 'other';
    const tooMuch = matchDiff(value.matcher, diffModules(before, extraPath));
    assert.equal(tooMuch.ok, false);
    assert.ok(tooMuch.violations.some(line => line.startsWith(`${allowed}: change /moduleName`)), tooMuch.violations.join('\n'));

    // Nothing changed: the required parts are missing.
    assert.equal(matchDiff(value.matcher, []).ok, false);
  });

  const alternatives = GOOD_ALTERNATIVES[value.number] ?? [];
  alternatives.forEach((alternative, index) => {
    void test(`case ${value.id}: alternative answer ${index + 1} also passes`, () => {
      const before = base();
      const after = clone(before);
      // The alternative is the whole answer, except for case 6, where it is another entity citing the rule.
      if (value.number === 6) after['rules.defs.ts'].rules.equipamentoEmManutencaoNaoAluga = 'Um equipamento em manutenção não entra em contrato de locação.';
      alternative(after);
      assert.deepEqual(matchDiff(value.matcher, diffModules(before, after)).violations, []);
    });
  });
}

void test('case 06: a rule that no entity cites is refused', () => {
  const value = CASES.find(item => item.value.number === 6)!.value;
  const before = readFixture(value.fixture);
  const after = clone(before);
  after['rules.defs.ts'].rules.equipamentoEmManutencaoNaoAluga = 'Um equipamento em manutenção não entra em contrato de locação.';
  const result = matchDiff(value.matcher, diffModules(before, after));
  assert.equal(result.ok, false);
  assert.ok(result.violations.some(line => line.startsWith('none of the files of group citation changed')), result.violations.join('\n'));
});

void test('case 10: a new grant for another actor than the one in the request is not told apart by the matcher, but an edit of another grant is refused', () => {
  const value = CASES.find(item => item.value.number === 10)!.value;
  const before = readFixture(value.fixture);
  const after = clone(before);
  after['access.defs.ts'].grants[0].disclosure.mode = 'aggregateOnly';
  const result = matchDiff(value.matcher, diffModules(before, after));
  assert.equal(result.ok, false);
  assert.ok(result.violations.some(line => line.startsWith('access.defs.ts: change /grants/0/disclosure/mode')), result.violations.join('\n'));
});

void test('case 05: a decision of another journey that goes away with it is refused', () => {
  const value = CASES.find(item => item.value.number === 5)!.value;
  const before = readFixture(value.fixture);
  const after = clone(before);
  GOOD[5](after);
  after['workflows.defs.ts'].journeyDecisions.splice(0, 1);
  assert.equal(matchDiff(value.matcher, diffModules(before, after)).ok, false);
});

void test('case 16: the new id without the citation in the transition is refused', () => {
  const value = CASES.find(item => item.value.number === 16)!.value;
  const before = readFixture(value.fixture);
  const after = clone(before);
  GOOD[16](after);
  after['ontology/ContratoLocacao.defs.ts'].transitions[0].payload = ['dataDevolucaoReal'];
  const result = matchDiff(value.matcher, diffModules(before, after));
  assert.equal(result.ok, false);
  assert.ok(result.violations.some(line => line.includes('/transitions/0/payload/0 is required')), result.violations.join('\n'));
});

void test('case 20: the split of the step without the usedBy of the connection (what round 15 left) is refused, and a usedBy that follows is accepted', () => {
  const value = CASES.find(item => item.value.number === 20)!.value;
  const before = readFixture(value.fixture);
  assert.deepEqual(before['journeys/activateSlackBot.defs.ts'].business.steps.map((step: { stepId: string }) => step.stepId), ['findRegisteredBot', 'checkAndActivateBot', 'reviewCheckResult']);
  assert.equal(before['integration.defs.ts'].connections[0].usedBy[0], 'activateSlackBot.checkAndActivateBot', 'the usedBy that cites the step to be split');
  const withoutUsedBy = clone(before);
  GOOD[20](withoutUsedBy);
  withoutUsedBy['integration.defs.ts'].connections[0].usedBy[0] = before['integration.defs.ts'].connections[0].usedBy[0];
  const refused = matchDiff(value.matcher, diffModules(before, withoutUsedBy));
  assert.equal(refused.ok, false);
  assert.ok(refused.violations.some(line => line.includes('integration.defs.ts')), refused.violations.join('\n'));
  const withProcess = clone(before);
  GOOD[20](withProcess);
  withProcess['workflows.defs.ts'].processes.push({ processId: 'activateSlackBot', trigger: { kind: 'event', event: 'SlackBot.activate' }, tasks: [] });
  const process = matchDiff(value.matcher, diffModules(before, withProcess));
  assert.equal(process.ok, false, 'a process is not part of the request (the first execution of order 3a created one)');
  assert.ok(process.violations.some(line => line.startsWith('workflows.defs.ts:')), process.violations.join('\n'));
});

void test('case 11 against the real diff of l4_p4_293: the state before it and the promoted state differ by one process', () => {
  const value = CASES.find(item => item.value.number === 11)!.value;
  const diff = diffModules(readFixture('inscricaoEvento_pre293'), readFixture('inscricaoEvento'));
  assert.deepEqual(diff.map(file => file.file), ['workflows.defs.ts']);
  assert.deepEqual(matchDiff(value.matcher, diff).violations, []);
});

void test('case 19 against the real history of l4_p4_289: the final state (l4_p4_289b, 31ed0a1f) has the integration part and not the ontology part', () => {
  const value = CASES.find(item => item.value.number === 19)!.value;
  const diff = diffModules(readFixture('controleEstoque_pre289'), readFixture('controleEstoque'));
  // The promotion 289 also set filledBy on movementType; 289b reverted it, so StockMovement is the same as before and the maps rows moved.
  assert.deepEqual(diff.map(file => file.file), ['integration.defs.ts']);
  const integrationRule = { files: value.matcher.files.filter(rule => rule.file === 'integration.defs.ts') };
  assert.deepEqual(matchDiff(integrationRule, diff).violations, [], 'the real integration part');
  assert.deepEqual(matchDiff(value.matcher, diff).violations, ['modified ontology/StockMovement.defs.ts: required and missing']);
});

void test('the fixture controleEstoque is the state of l4_p4_289b, not the one of the promotion 289: movementType is informed by the person', () => {
  const stock = readFixture('controleEstoque')['ontology/StockMovement.defs.ts'];
  assert.equal('filledBy' in stock.record.fields.movementType, false);
  const maps = readFixture('controleEstoque')['integration.defs.ts'].inbound[0].maps as Array<{ field: string }>;
  assert.ok(maps.some(row => row.field === 'StockMovement.movementType'), 'the maps row of movementType is back');
  assert.ok(!readFixture('controleEstoque')['integration.defs.ts'].inbound[0].entityEffects.some((item: { entityId: string }) => item.entityId === 'Product'));
});
