/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/steps/edit30/journeyEvidence.test.ts" enhancement="_blank" />

// l4_p4_322 s1: one sentence, from NRP_JOURNEY_EVIDENCE, in an edit that creates a journey and in a repair of NS5_JOURNEY_EVIDENCE.

import assert from 'node:assert/strict';
import test from 'node:test';
import { buildNrpRepairHumanPrompt, type NrpGateIssue } from '/_102035_/l2/agentNewReleasePrompt/helpers/releaseGate.js';
import {
  NRP_EDIT_SYSTEM_PROMPT,
  NRP_JOURNEY_EVIDENCE,
  buildNrpEditHumanPrompt,
} from '/_102035_/l2/agentNewReleasePrompt/steps/edit30/edit30.js';
import type { NrpTriage } from '/_102035_/l2/agentNewReleasePrompt/steps/triage20/triage20.js';

const triage: NrpTriage = {
  valid: true, reason: null, clarification: null, artifacts: ['journeys'], targets: [],
  intent: 'Add a journey.', mechanical: [], mechanicalOnly: false, assumptions: [], l3Notice: null,
};
const index = { id: 'index', artifact: { journeys: [] } };
const existing = { id: 'openTab', artifact: { journeyId: 'openTab', business: { actorRef: 'waiter' } } };

function edit(kind: 'journeys' | 'rules', files: { id: string; artifact: unknown }[], creates: string[]): string {
  return buildNrpEditHumanPrompt('Add it.', { ...triage, artifacts: [kind] }, kind, files, [], creates);
}

function issue(code: string): NrpGateIssue {
  return { kind: 'journeys', code, message: 'Outcome needs observable evidence.', path: 'journeys[0].business.outcome.evidence' };
}

void test('l4_p4_322: the evidence sentence is in a journey edit that creates, announced or not, and nowhere else', () => {
  const announced = edit('journeys', [index], ['understandReview']);
  const unannounced = edit('journeys', [index], []);
  assert.equal(announced.includes(NRP_JOURNEY_EVIDENCE), true);
  assert.equal(unannounced.includes(NRP_JOURNEY_EVIDENCE), true);
  assert.equal(announced.split(NRP_JOURNEY_EVIDENCE).length, 2);
  const kept = edit('journeys', [index, existing], []);
  const other = edit('rules', [index], ['newRule']);
  assert.equal(kept.includes(NRP_JOURNEY_EVIDENCE), false);
  assert.equal(other.includes(NRP_JOURNEY_EVIDENCE), false);
  assert.equal(NRP_EDIT_SYSTEM_PROMPT.includes(NRP_JOURNEY_EVIDENCE), false);
});

void test('l4_p4_322: the repair uses the same sentence, and only for NS5_JOURNEY_EVIDENCE', () => {
  const withEvidence = buildNrpRepairHumanPrompt('Add it.', 'journeys', [issue('NS5_JOURNEY_EVIDENCE')], [index]);
  const other = buildNrpRepairHumanPrompt('Add it.', 'journeys', [issue('NS5_JOURNEY_STEP_KIND')], [index]);
  assert.equal(withEvidence.includes(NRP_JOURNEY_EVIDENCE), true);
  assert.equal(other.includes(NRP_JOURNEY_EVIDENCE), false);
  assert.equal(NRP_JOURNEY_EVIDENCE.includes('never objects'), true);
});
