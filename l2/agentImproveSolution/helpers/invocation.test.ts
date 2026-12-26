/// <mls fileReference="_102035_/l2/agentImproveSolution/helpers/invocation.test.ts" enhancement="_blank" />

import assert from 'node:assert/strict';
import test from 'node:test';
import { buildReservedImproveAnalysisCommand } from '/_102035_/l2/solution/improve/analysisCommand.js';
import {
  IMPROVE_DEFAULT_DIRECTION,
  IMPROVE_DIRECTION_MAX,
  parseImproveInvocation,
  serializeImproveInvocation,
} from '/_102035_/l2/agentImproveSolution/helpers/invocation.js';

const RESERVATION = '3f1a2b4c-5d6e-4f70-8a1b-2c3d4e5f6071';

const PROJECT = 102047;

void test('a missing or blank direction means the default direction', () => {
  assert.equal(parseImproveInvocation('{"moduleName":"stockControl"}', PROJECT).direction, IMPROVE_DEFAULT_DIRECTION);
  assert.equal(
    parseImproveInvocation('@@agentImproveSolution {"moduleName":"stockControl","direction":"  "}', PROJECT).direction,
    IMPROVE_DEFAULT_DIRECTION,
  );
  assert.equal(IMPROVE_DEFAULT_DIRECTION, 'make the module complete');
});

void test('a given direction is kept, trimmed, and survives serialize and parse', () => {
  const invocation = parseImproveInvocation('{"moduleName":"stockControl","direction":" more like the market leaders "}', PROJECT);
  assert.equal(invocation.direction, 'more like the market leaders');
  assert.equal(invocation.project, PROJECT);
  const again = parseImproveInvocation(serializeImproveInvocation(invocation), PROJECT);
  assert.deepEqual(again, invocation);
});

void test('an invalid invocation is refused before any work', () => {
  const refused = (value: unknown, project = PROJECT): void => {
    assert.throws(() => parseImproveInvocation(value, project));
  };
  refused('not json');
  refused('[]');
  refused('{}');
  refused('{"moduleName":"Stock"}');
  refused('{"moduleName":"stockControl","request":"x"}');
  refused('{"moduleName":"stockControl","direction":3}');
  refused(JSON.stringify({ moduleName: 'stockControl', direction: 'x'.repeat(IMPROVE_DIRECTION_MAX + 1) }));
  refused('{"moduleName":"stockControl"}', 0);
  refused('{"moduleName":"stockControl","analysisReservationId":"not-a-uuid"}');
  refused(`{"moduleName":"stockControl","analysisReservationId":"${RESERVATION.toUpperCase()}"}`);
  refused('{"moduleName":"stockControl","analysisReservationId":"3f1a2b4c-5d6e-1f70-8a1b-2c3d4e5f6071"}');
});

void test('the old manual format stays byte for byte without a reservation id', () => {
  const invocation = parseImproveInvocation('{"moduleName":"stockControl","direction":"more like the market leaders"}', PROJECT);
  assert.equal(serializeImproveInvocation(invocation), '{"moduleName":"stockControl","direction":"more like the market leaders"}');
  assert.equal('analysisReservationId' in invocation, false);
});

void test('a reserved command round-trips through the real prefixed entry point', () => {
  const command = buildReservedImproveAnalysisCommand({
    moduleName: 'stockControl',
    direction: 'more like the market leaders',
    analysisReservationId: RESERVATION,
  });
  assert.equal(
    command,
    `@@agentImproveSolution {"moduleName":"stockControl","direction":"more like the market leaders","analysisReservationId":"${RESERVATION}"}`,
  );
  const invocation = parseImproveInvocation(command, PROJECT);
  assert.equal(invocation.analysisReservationId, RESERVATION);
  assert.equal(invocation.direction, 'more like the market leaders');
  assert.deepEqual(parseImproveInvocation(serializeImproveInvocation(invocation), PROJECT), invocation);
});

void test('the reservation id stays out of the direction', () => {
  const invocation = parseImproveInvocation(buildReservedImproveAnalysisCommand({
    moduleName: 'stockControl',
    direction: '  tighten the checkout  ',
    analysisReservationId: RESERVATION,
  }), PROJECT);
  assert.equal(invocation.direction, 'tighten the checkout');
  assert.equal(invocation.analysisReservationId, RESERVATION);
  assert.equal(invocation.direction.includes(RESERVATION), false);
});

void test('mode notes has no direction and travels between the steps', () => {
  const invocation = parseImproveInvocation('@@agentImproveSolution {"moduleName":"stockControl","mode":"notes"}', PROJECT);
  assert.equal(invocation.mode, 'notes');
  assert.equal(invocation.direction, '');
  assert.equal(serializeImproveInvocation(invocation), '{"moduleName":"stockControl","mode":"notes"}');
  assert.deepEqual(parseImproveInvocation(serializeImproveInvocation(invocation), PROJECT), invocation);
});

void test('mode practices has no direction and travels between the steps', () => {
  const invocation = parseImproveInvocation('@@agentImproveSolution {"moduleName":"stockControl","mode":"practices"}', PROJECT);
  assert.equal(invocation.mode, 'practices');
  assert.equal(invocation.direction, '');
  assert.equal(serializeImproveInvocation(invocation), '{"moduleName":"stockControl","mode":"practices"}');
  assert.deepEqual(parseImproveInvocation(serializeImproveInvocation(invocation), PROJECT), invocation);
  assert.throws(
    () => parseImproveInvocation('{"moduleName":"stockControl","mode":"practices","direction":"more"}', PROJECT),
    /direction is not accepted/u,
  );
});

void test('mode with a direction, or with another value, is refused', () => {
  for (const given of ['"more"', '""']) {
    assert.throws(() => parseImproveInvocation(`{"moduleName":"stockControl","mode":"notes","direction":${given}}`, PROJECT), /direction is not accepted/u);
  }
  for (const mode of ['"ideas"', '""', 'null', '1']) {
    assert.throws(() => parseImproveInvocation(`{"moduleName":"stockControl","mode":${mode}}`, PROJECT), /mode accepts only/u, mode);
  }
});
