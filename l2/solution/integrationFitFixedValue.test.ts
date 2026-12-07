/// <mls fileReference="_102035_/l2/solution/integrationFitFixedValue.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { integrationFitWarnings } from '/_102035_/l2/solution/gates/finalize80/integrationFitWarnings.js';
import {
  checkIntegrationFit,
  type IntegrationFitInput,
  type IntegrationFitModule,
  type IntegrationFitReport,
} from '/_102035_/l2/solution/integrationFit.js';
import type { Ns5OntologyAnyEntity } from '/_102035_/l2/solution/types.js';

const BUYER = 'buyer';
const SELLER = 'seller';
const ARRIVAL = 'arrival';
const KEPT = 'Item.kept';
const FILLED = 'Item.filled';
const OPEN = 'Item.open';
const UNMAPPED = 'Item.loose';
const OFFER = 'Record.name';
const CONSUMES = `${SELLER}.published`;

function fixed(byField: Record<string, string>, moduleName = BUYER): NonNullable<IntegrationFitInput['fixedValues']> {
  return { [moduleName]: { [CONSUMES]: byField } };
}

function entity(moduleName: string, entityId: string, fieldIds: readonly string[]): Ns5OntologyAnyEntity {
  const fields: Record<string, { type: 'string'; required: true }> = {};
  for (const id of fieldIds) fields[id] = { type: 'string', required: true };
  return {
    schemaVersion: '2026-09-17-ns5-ontology-v3.1',
    moduleName,
    entityId,
    kind: 'entity',
    class: 'event',
    title: entityId,
    description: '',
    displayField: fieldIds[0],
    record: { fields },
    relationships: {},
    capabilities: {},
    rules: [],
    storage: { target: 'moduleDatabase', table: entityId },
  } as Ns5OntologyAnyEntity;
}

function buyer(maps: Array<{ field: string; from: string }> | undefined): IntegrationFitModule {
  return {
    integration: {
      schemaVersion: '2026-11-20-ns5-integration-v5',
      moduleName: BUYER,
      inbound: [{
        id: ARRIVAL,
        kind: 'event',
        from: SELLER,
        event: 'published',
        description: '',
        entityRefs: [],
        entityEffects: [{ entityId: 'Item', effects: ['create'] }],
        maps,
      }],
      outbound: [],
    },
    entities: [entity(BUYER, 'Item', ['kept', 'filled', 'open'])],
  } as IntegrationFitModule;
}

function seller(): IntegrationFitModule {
  return {
    integration: {
      schemaVersion: '2026-11-20-ns5-integration-v5',
      moduleName: SELLER,
      inbound: [],
      outbound: [{
        id: 'out',
        kind: 'event',
        event: 'published',
        on: 'Record.create',
        description: '',
        entityRefs: ['Record'],
      }],
    },
    entities: [entity(SELLER, 'Record', ['name'])],
  } as IntegrationFitModule;
}

function input(fixedValues?: IntegrationFitInput['fixedValues'], maps?: Array<{ field: string; from: string }>): IntegrationFitInput {
  return {
    moduleName: BUYER,
    module: buyer(maps),
    siblings: { [SELLER]: seller() },
    fixedValues,
  };
}

const MAPS = [
  { field: KEPT, from: OFFER },
  { field: FILLED, from: '' },
  { field: OPEN, from: '' },
];

function need(report: IntegrationFitReport, field: string) {
  const row = report.asConsumer.find(item => item.key === `${SELLER}.published`);
  assert.ok(row);
  const found = row.needs.find(item => item.field === field);
  assert.ok(found, field);
  return { row, found };
}

void test('without fixed values the report does not change when the input is omitted', () => {
  const omitted = checkIntegrationFit(input(undefined, MAPS));
  const empty = checkIntegrationFit(input({}, MAPS));
  assert.deepEqual(empty, omitted);
  const { row, found } = need(omitted, FILLED);
  assert.equal(found.status, 'noSource');
  assert.equal(found.suggestion?.kind, 'alterModule');
  assert.match(found.suggestion?.request || '', /Record/);
  assert.match(found.suggestion?.request || '', /a field/);
  assert.equal(need(omitted, KEPT).found.status, 'ok');
  assert.equal(row.state, 'open');
});

void test('a noSource row with a fixed value is fixedValue, and an ok row stays ok', () => {
  const report = checkIntegrationFit(input(fixed({ [FILLED]: 'set', [KEPT]: 'ignored', [UNMAPPED]: 'alone' }), MAPS));
  const filled = need(report, FILLED).found;
  assert.deepEqual(
    { status: filled.status, value: filled.value, suggestion: filled.suggestion, from: filled.from },
    { status: 'fixedValue', value: 'set', suggestion: undefined, from: '' },
  );
  const kept = need(report, KEPT).found;
  assert.equal(kept.status, 'ok');
  assert.equal(kept.value, undefined);
  assert.equal(kept.from, OFFER);
  const withLoose = buyer(MAPS);
  const fields = (withLoose.entities[0] as { record: { fields: Record<string, unknown> } }).record.fields;
  fields.loose = { type: 'string', required: true };
  const looseReport = checkIntegrationFit({
    moduleName: BUYER,
    module: withLoose,
    siblings: { [SELLER]: seller() },
    fixedValues: fixed({ [UNMAPPED]: 'alone' }),
  });
  const loose = need(looseReport, UNMAPPED).found;
  assert.equal(loose.status, 'fixedValue');
  assert.equal(loose.value, 'alone');
  assert.equal(loose.suggestion, undefined);
});

void test('a fixed value is met for the producer, the pending signature and the arrival state', () => {
  const values = fixed({ [FILLED]: 'set' });
  const report = checkIntegrationFit(input(values, MAPS));
  const open = need(report, OPEN);
  assert.equal(open.found.status, 'noSource');
  assert.equal(open.row.state, 'open');
  const keptConfirmed = checkIntegrationFit({
    ...input(values, MAPS),
    previous: [{
      key: `${SELLER}.published`,
      state: 'confirmed',
      needs: [{ field: OPEN, status: 'noSource' }],
    }],
  });
  assert.equal(need(keptConfirmed, OPEN).row.state, 'confirmed');
  const stale = checkIntegrationFit({
    ...input(values, MAPS),
    previous: [{
      key: `${SELLER}.published`,
      state: 'confirmed',
      needs: [{ field: FILLED, status: 'noSource' }, { field: OPEN, status: 'noSource' }],
    }],
  });
  assert.equal(need(stale, OPEN).row.state, 'open');

  const closed = checkIntegrationFit(input(fixed({ [FILLED]: 'set', [OPEN]: 'set' }), MAPS));
  assert.equal(need(closed, FILLED).row.state, 'ok');
  const stillOpen = checkIntegrationFit(input(fixed({ [FILLED]: 'set' }), MAPS));
  assert.equal(need(stillOpen, OPEN).found.status, 'noSource');
  assert.equal(need(stillOpen, OPEN).row.state, 'open');

  const asProducer = checkIntegrationFit({
    moduleName: SELLER,
    module: seller(),
    siblings: { [BUYER]: buyer(MAPS) },
    fixedValues: values,
  });
  const consumer = asProducer.asProducer[0]?.consumers.find(item => item.inboundId === ARRIVAL);
  assert.deepEqual(consumer?.unmet, [OPEN]);
});

void test('finalize80 does not warn about a fixed value', () => {
  const report = checkIntegrationFit(input(fixed({ [FILLED]: 'set' }), MAPS));
  const messages = integrationFitWarnings(report).map(issue => issue.message);
  assert.equal(messages.some(message => message.includes(FILLED)), false);
  assert.equal(messages.some(message => message.includes('fixedValue')), false);
  assert.ok(messages.some(message => message.includes(`${OPEN}: noSource.`)));
});

void test('two consumers with the same arrival id keep their own fixed values on the producer side', () => {
  const other = 'other';
  const otherModule = buyer(MAPS);
  const report = checkIntegrationFit({
    moduleName: SELLER,
    module: seller(),
    siblings: { [BUYER]: buyer(MAPS), [other]: otherModule },
    fixedValues: {
      ...fixed({ [FILLED]: 'from-buyer' }),
      ...fixed({ [OPEN]: 'from-other' }, other),
    },
  });
  const byName = Object.fromEntries((report.asProducer[0]?.consumers || []).map(item => [item.moduleName, item.unmet]));
  assert.deepEqual(byName[BUYER], [OPEN]);
  assert.deepEqual(byName[other], [FILLED]);
  assert.equal(report.asProducer[0]?.consumers.every(item => item.inboundId === ARRIVAL), true);
});
