/// <mls fileReference="_102035_/l2/solution/gates/finalize80/entityRulesI4.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { mdm } from '/_102034_/l4/ontology/mdm.defs.js';
import { runNs5Oracle } from '/_102035_/l2/solution/gates/finalize80/gate.js';
import type { Ns5OracleSources } from '/_102035_/l2/solution/gates/finalize80/contracts.js';
import { ns5OntologyEntityViews } from '/_102035_/l2/solution/ontologyView.js';
import agendaClinicaConsulta from '/_102035_/l2/solution/fixtures/ontology30/agendaClinica-v3/Consulta.defs.js';
import type { Ns5OntologyEntityV3 } from '/_102035_/l2/solution/types.js';
import { loadNs5OracleSources } from '/_102035_/l2/solution/testing/ns5RealFixtures.test.js';
import { ns5RuleIds } from '/_102035_/l2/solution/rulesView.js';

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function unknownRules(sources: Ns5OracleSources): Array<{ path: string; message: string }> {
  return runNs5Oracle(sources).errors
    .filter(issue => issue.checkId === 'I4' && /^Unknown rule /u.test(issue.message))
    .map(issue => ({ path: issue.path, message: issue.message }));
}

/** The oracle sources of a real module plus a v3 table (`Consulta`) that cites `extra` in its own `rules`. */
function withEntityRule(extra: string | null): { sources: Ns5OracleSources; entityId: string; index: number } {
  const sources = clone(loadNs5OracleSources('comandaRestaurante5'));
  const consulta = clone(agendaClinicaConsulta) as Ns5OntologyEntityV3;
  if (extra !== null) consulta.rules.push(extra);
  sources.entities.push(...ns5OntologyEntityViews([consulta]));
  return { sources, entityId: consulta.entityId, index: consulta.rules.length - 1 };
}

void test('l4_p4_254: an id in entity.rules that no rule defines is the same I4 error as an unknown ruleRef, on the right path', () => {
  const before = unknownRules(withEntityRule(null).sources);
  const { sources, entityId, index } = withEntityRule('looseRuleOfTheEntity');
  const after = unknownRules(sources);
  assert.equal(after.length, before.length + 1);
  const added = after.find(issue => issue.message === 'Unknown rule looseRuleOfTheEntity.');
  assert.ok(added);
  assert.equal(added.path, `ontology.${entityId}.rules[${index}]`);
});

void test('l4_p4_254: a rule of the platform and a rule that rules.defs.ts defines are not charged', () => {
  const before = unknownRules(withEntityRule(null).sources);
  const platformRule = Object.keys(mdm.rules)[0];
  assert.ok(platformRule);
  assert.equal(unknownRules(withEntityRule(platformRule).sources).length, before.length);
  const base = loadNs5OracleSources('comandaRestaurante5');
  const defined = [...ns5RuleIds(base.rules)].find(id => !Object.keys(mdm.rules).includes(id));
  assert.ok(defined);
  assert.equal(unknownRules(withEntityRule(defined).sources).length, before.length);
});
