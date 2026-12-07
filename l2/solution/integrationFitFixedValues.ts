/// <mls fileReference="_102035_/l2/solution/integrationFitFixedValues.ts" enhancement="_blank"/>

/**
 * l4_p4_320 s2: the one reader of fixed values the L1 already resolved.
 * It reads `arrivalValues` at the top of `l1/<module>/pipeline/agentDefsL1/report.json`
 * and returns them by `consumes` and by field. It never writes, and it never throws.
 * A missing report and a report with no `arrivalValues` are the normal state: empty, and nothing is logged.
 * A report that exists and cannot be read, or an `arrivalValues` that is not a list, is a defect and is logged.
 */

import { indexedFile, normalizeModuleName, readJson, type Ns5FileInfo } from '/_102035_/l2/solution/fs.js';

function currentProject(): number {
  return mls.actualProject || 0;
}

/** `l1/<module>/pipeline/agentDefsL1/report.json`. The L4 module root does not apply here. */
export function l1DefsReportFile(moduleName: string, project = currentProject()): Ns5FileInfo {
  return {
    project,
    level: 1,
    folder: `${normalizeModuleName(moduleName)}/pipeline/agentDefsL1`,
    shortName: 'report',
    extension: '.json',
  };
}

/**
 * `arrivalValues` of one report, by `consumes` and by field. `null` when the key is absent or not a list.
 * The caller logs only the second: a missing key is the normal state. A row that is not
 * `{ consumes, field, value }` text is skipped. The last row wins.
 */
export function fixedValuesByConsumes(report: unknown): Record<string, Record<string, string>> | null {
  if (!report || typeof report !== 'object' || !Object.prototype.hasOwnProperty.call(report, 'arrivalValues')) return null;
  const rows = (report as { arrivalValues?: unknown }).arrivalValues;
  if (!Array.isArray(rows)) return null;
  const out: Record<string, Record<string, string>> = {};
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const item = row as { consumes?: unknown; field?: unknown; value?: unknown };
    if (typeof item.consumes !== 'string' || !item.consumes) continue;
    if (typeof item.field !== 'string' || !item.field) continue;
    if (typeof item.value !== 'string') continue;
    const byField = out[item.consumes] || (out[item.consumes] = {});
    byField[item.field] = item.value;
  }
  return out;
}

/** The fixed values of one module. Empty when the report cannot supply them. Never throws. */
export async function readArrivalFixedValues(moduleName: string, project?: number): Promise<Record<string, Record<string, string>>> {
  try {
    const file = l1DefsReportFile(moduleName, project);
    const indexed = indexedFile(file);
    if (!indexed || indexed.status === 'deleted') return {};
    const report = await readJson<unknown>(file);
    if (!report || typeof report !== 'object') {
      console.error(`[integrationFit] the L1 report of ${moduleName} could not be read`);
      return {};
    }
    if (!Object.prototype.hasOwnProperty.call(report, 'arrivalValues')) return {};
    const values = fixedValuesByConsumes(report);
    if (!values) {
      console.error(`[integrationFit] the L1 report of ${moduleName} has arrivalValues that is not a list`);
      return {};
    }
    return values;
  } catch (error) {
    console.error(`[integrationFit] the L1 report of ${moduleName} could not be read`, error);
    return {};
  }
}

/**
 * Fixed values of these modules, for `checkIntegrationFit`: `[module][consumes][field]`.
 * A module with nothing resolved is omitted. Never throws.
 */
export async function readIntegrationFitFixedValues(
  moduleNames: readonly string[],
  project?: number,
): Promise<Record<string, Record<string, Record<string, string>>>> {
  const out: Record<string, Record<string, Record<string, string>>> = {};
  for (const moduleName of moduleNames) {
    const values = await readArrivalFixedValues(moduleName, project);
    if (Object.keys(values).length > 0) out[moduleName] = values;
  }
  return out;
}
