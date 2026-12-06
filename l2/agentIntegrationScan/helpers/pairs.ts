/// <mls fileReference="_102035_/l2/agentIntegrationScan/helpers/pairs.ts" enhancement="_blank" />

import { readSourceText, type Ns5FileInfo } from '/_102035_/l2/solution/fs.js';

/** One need x offered field, as the code part of the scan wrote it. The record has no id: the id comes from the index. */
export interface ScanPair {
  /** `module.Entity.field.path` of the field the arrival creates. */
  need: string;
  needDescription: string;
  needType: string;
  /** `module.Entity.field.path` of the field a published event carries. */
  offer: string;
  /** `module.event` that publishes the offer. */
  offerEvent: string;
  offerDescription: string;
  offerType: string;
  /** The offer comes from the producer the consumer declared. */
  declared: boolean;
}

/** One required field that an arrival from a sibling creates. The pairs of one need are contiguous, in this order. */
export interface ScanNeed {
  module: string;
  inbound: string;
  from: string;
  event: string;
  field: string;
  type: string;
  to: string[] | null;
  description: string;
}

/** The pairs `[from, to)` that belong to one need (one arrival of one field). */
export interface ScanRun {
  /** Position in the needs file. */
  ref: number;
  from: number;
  to: number;
  needKey: string;
  need: ScanNeed;
}

export interface ScanData {
  pairs: ScanPair[];
  needs: ScanNeed[];
  runs: ScanRun[];
}

const FIXTURE_FOLDER = 'agentIntegrationScan/fixtures';

function fixtureFile(shortName: string): Ns5FileInfo {
  return { project: 102035, level: 2, folder: FIXTURE_FOLDER, shortName, extension: '.json' };
}

/** `p0000`, `p0001`, ...: the index of the pair in the file. Matches the id rule of the decision route (`[A-Za-z0-9_-]{1,64}`). */
export function pairId(index: number): string {
  return `p${String(index).padStart(4, '0')}`;
}

/** The index in a pair id, or null when the text is not one. */
export function pairIndex(id: string): number | null {
  const match = /^p(\d{4,})$/u.exec(id);
  return match ? Number(match[1]) : null;
}

export function needKeyOf(need: ScanNeed): string {
  return `${need.module}.${need.field}`;
}

/**
 * Cuts the pairs into runs of the same need and joins them, in order, with the needs file. The three arrivals of the
 * same financial field have the same need key, and their pairs are different runs: the join is what tells them apart.
 * It stops, saying why, when the two files do not line up.
 */
export function segmentRuns(pairs: readonly ScanPair[], needs: readonly ScanNeed[]): ScanRun[] {
  const runs: ScanRun[] = [];
  let start = 0;
  for (let index = 1; index <= pairs.length; index += 1) {
    if (index < pairs.length && pairs[index].need === pairs[start].need) continue;
    const need = needs[runs.length];
    if (!need) throw new Error(`The pairs have more runs of a need than the ${needs.length} needs of the needs file.`);
    const key = needKeyOf(need);
    if (pairs[start].need !== key) {
      throw new Error(`Run ${runs.length} of the pairs is the need ${pairs[start].need}, the needs file has ${key} in that place.`);
    }
    runs.push({ ref: runs.length, from: start, to: index, needKey: key, need });
    start = index;
  }
  if (runs.length !== needs.length) throw new Error(`The pairs have ${runs.length} runs of a need and the needs file has ${needs.length}.`);
  return runs;
}

function parseList<T>(text: string, name: string): T[] {
  let value: unknown;
  try { value = JSON.parse(text); }
  catch (error) { throw new Error(`The file ${name}.json is not valid JSON: ${error instanceof Error ? error.message : String(error)}`); }
  if (!Array.isArray(value)) throw new Error(`The file ${name}.json must hold a list.`);
  return value as T[];
}

function assertPair(pair: ScanPair, index: number): void {
  const text = ['need', 'needDescription', 'needType', 'offer', 'offerEvent', 'offerDescription', 'offerType'] as const;
  for (const key of text) {
    if (typeof pair?.[key] !== 'string') throw new Error(`Pair ${pairId(index)} has no text in ${key}.`);
  }
  if (typeof pair.declared !== 'boolean') throw new Error(`Pair ${pairId(index)} has no boolean in declared.`);
}

/** Reads the two fixture files of the agent and checks them. Throws on a missing or malformed file: nothing is guessed. */
export async function loadScanData(): Promise<ScanData> {
  const pairs = parseList<ScanPair>(await readSourceText(fixtureFile('pares')), 'pares');
  const needs = parseList<ScanNeed>(await readSourceText(fixtureFile('necessidades')), 'necessidades');
  pairs.forEach(assertPair);
  return { pairs, needs, runs: segmentRuns(pairs, needs) };
}

/** The run that holds a pair. */
export function runOf(runs: readonly ScanRun[], index: number): ScanRun {
  const run = runs.find(item => index >= item.from && index < item.to);
  if (!run) throw new Error(`Pair ${pairId(index)} is outside the ${runs[runs.length - 1]?.to ?? 0} pairs of the file.`);
  return run;
}
