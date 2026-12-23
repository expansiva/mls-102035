/// <mls fileReference="_102035_/l2/solution/gates/finalize80/contracts.ts" enhancement="_blank"/>

import type { IntegrationFitModule } from '/_102035_/l2/solution/integrationFit.js';
import type { Ns5SiblingModule } from '/_102035_/l2/solution/ns5Siblings.js';
import type {
  Ns5AccessArtifact,
  Ns5IntegrationArtifact,
  Ns5JourneyArtifact,
  Ns5JourneyIndexArtifact,
  Ns5ModuleArtifact,
  Ns5ReviewFinding,
  Ns5RulesAny,
  Ns5WorkflowsArtifact,
} from '/_102035_/l2/solution/types.js';
import type {
  Ns5OntologyAnyIndex,
  Ns5OntologyEntityViewItem,
} from '/_102035_/l2/solution/ontologyView.js';

export const NS5_FINALIZE_REPORT_SCHEMA_VERSION = '2026-09-10-ns5-finalize-report-v1' as const;

export const NS5_ORACLE_CHECK_IDS = ['I1', 'I2', 'I3', 'I4', 'I5', 'I6', 'I7', 'I9', 'I10', 'I11', 'I12', 'I14'] as const;
export type Ns5OracleCheckId = typeof NS5_ORACLE_CHECK_IDS[number];
export const NS5_FINALIZE_I7_ORPHAN_FILE = 'NS5_FINALIZE_I7_ORPHAN_FILE' as const;
export const NS5_FINALIZE_I2_ACT_WITHOUT_TRANSITION = 'NS5_FINALIZE_I2_ACT_WITHOUT_TRANSITION' as const;
export const NS5_FINALIZE_I2_POSSIBLE_MISSING_TRANSITION_REF =
  'NS5_FINALIZE_I2_POSSIBLE_MISSING_TRANSITION_REF' as const;
export const NS5_FINALIZE_I6_SYSTEM_TRANSITION_UNOWNED =
  'NS5_FINALIZE_I6_SYSTEM_TRANSITION_UNOWNED' as const;
export const NS5_FINALIZE_I11_INBOUND_PENDING_IN_SIBLING =
  'NS5_FINALIZE_I11_INBOUND_PENDING_IN_SIBLING' as const;
/** l4_p4_284: a need of a sibling arrival that the producer's published record does not meet. Always a warning, never an error. */
export const NS5_FINALIZE_INTEGRATION_FIT = 'NS5_FINALIZE_INTEGRATION_FIT' as const;
/** l4_p4_388: operation15 was approved with `skipReason`. A warning, never an error. */
export const NS5_FINALIZE_OPERATION_SKIPPED = 'NS5_FINALIZE_OPERATION_SKIPPED' as const;
/** l4_p4_402: onboarding75 was approved with `skipReason`. A warning, never an error. */
export const NS5_FINALIZE_ONBOARDING_SKIPPED = 'NS5_FINALIZE_ONBOARDING_SKIPPED' as const;
/** l4_p4_414: a finding of review72 that no repair closed. A warning, never an error. */
export const NS5_FINALIZE_REVIEW_FINDING = 'NS5_FINALIZE_REVIEW_FINDING' as const;
/** l4_p4_414: review72 was approved with `skipReason`. A warning, never an error. */
export const NS5_FINALIZE_REVIEW_SKIPPED = 'NS5_FINALIZE_REVIEW_SKIPPED' as const;
/** l4_p4_419: assumptions74 was approved with `skipReason`. A warning, never an error. */
/** l4_p4_425: the checks review72 sends back to their owners did not run. */
export const NS5_FINALIZE_REVIEW_CHECKS_SKIPPED = 'NS5_FINALIZE_REVIEW_CHECKS_SKIPPED' as const;
export const NS5_FINALIZE_ASSUMPTIONS_SKIPPED = 'NS5_FINALIZE_ASSUMPTIONS_SKIPPED' as const;
export type Ns5OracleIssueCode =
  | `NS5_FINALIZE_${Exclude<Ns5OracleCheckId, 'I7' | 'I11'>}`
  | typeof NS5_FINALIZE_I7_ORPHAN_FILE
  | typeof NS5_FINALIZE_I2_ACT_WITHOUT_TRANSITION
  | typeof NS5_FINALIZE_I2_POSSIBLE_MISSING_TRANSITION_REF
  | typeof NS5_FINALIZE_I6_SYSTEM_TRANSITION_UNOWNED
  | typeof NS5_FINALIZE_I11_INBOUND_PENDING_IN_SIBLING
  | typeof NS5_FINALIZE_INTEGRATION_FIT
  | typeof NS5_FINALIZE_OPERATION_SKIPPED
  | typeof NS5_FINALIZE_ONBOARDING_SKIPPED
  | typeof NS5_FINALIZE_REVIEW_FINDING
  | typeof NS5_FINALIZE_REVIEW_SKIPPED
  | typeof NS5_FINALIZE_REVIEW_CHECKS_SKIPPED
  | typeof NS5_FINALIZE_ASSUMPTIONS_SKIPPED
  | 'ENTITY_WITHOUT_GRANT'
  | 'NS5_INITIAL_STATE'
  | 'WORKFLOW_RECEIVES';

export interface Ns5OracleSources {
  module: Ns5ModuleArtifact;
  journeys: Ns5JourneyArtifact[];
  journeyIndex: Ns5JourneyIndexArtifact;
  /** ns5_43: the normalized reading of the ontology, whichever form the module was written in. */
  entities: Ns5OntologyEntityViewItem[];
  ontologyIndex: Ns5OntologyAnyIndex;
  /** ns5_45: the catalog in whichever form the module was written in; read it via `rulesView.ts`. */
  rules: Ns5RulesAny;
  workflows: Ns5WorkflowsArtifact;
  access: Ns5AccessArtifact;
  integration: Ns5IntegrationArtifact;
  /** shortNames of `journeys/*.defs.ts` on disk (including `index`). Omit to skip I7. */
  journeyDiskFiles?: string[];
  /** shortNames of `ontology/*.defs.ts` on disk (including `index`). Omit to skip I7. */
  ontologyDiskFiles?: string[];
  /**
   * From `pipeline.json` ontology30: entity ids absorbed into `module.details`.
   * I1 treats a journey `entity`/`affects` of one of these as a module.details ref
   * when that map still has keys.
   */
  liftedAggregateEntities?: string[];
  /**
   * Sibling modules from the organization registry. I11/I12.
   * l4_p4_300b: its presence says the siblings were loaded (`[]` is a module with no sibling); absent means "siblings unknown",
   * and then I11 is not calculated, because every inbound from a module would look unpublished (a false warning).
   */
  siblings?: Ns5SiblingModule[];
  /**
   * l4_p4_300: the L4 each sibling wrote (`l4/<sibling>/integration.defs.ts`), by moduleName; `null` when it has none or could
   * not be read. I11 reads what a sibling publishes from its `outbound`, not from the registry `events`, which only the NS5 writes.
   * Omit it to keep the registry `events` (candidate checks that read no sibling).
   */
  siblingOutbound?: Record<string, IntegrationFitModule | null>;
  /** Platform catalog event ids. `inbound.from: organization`. */
  platformEventIds?: string[];
}

export interface Ns5OracleIssue {
  checkId: Ns5OracleCheckId;
  code: Ns5OracleIssueCode;
  path: string;
  message: string;
}

export interface Ns5OracleCheckSummary {
  checkId: Ns5OracleCheckId;
  status: 'passed' | 'failed' | 'warned';
  errorCount: number;
  warningCount: number;
}

export interface Ns5FinalizeReport {
  schemaVersion: typeof NS5_FINALIZE_REPORT_SCHEMA_VERSION;
  moduleName: string;
  finalStatus: 'passed' | 'failed';
  checks: Ns5OracleCheckSummary[];
  errors: Ns5OracleIssue[];
  warnings: Ns5OracleIssue[];
  counts: {
    actors: number;
    journeys: number;
    entities: number;
    rules: number;
    processes: number;
    grants: number;
  };
}

export function oracleCode(checkId: Ns5OracleCheckId): Ns5OracleIssue['code'] {
  if (checkId === 'I7') return NS5_FINALIZE_I7_ORPHAN_FILE;
  if (checkId === 'I11') return NS5_FINALIZE_I11_INBOUND_PENDING_IN_SIBLING;
  return `NS5_FINALIZE_${checkId}` as `NS5_FINALIZE_${Exclude<Ns5OracleCheckId, 'I7' | 'I11'>}`;
}

export function buildNs5FinalizeReport(
  moduleName: string,
  errors: Ns5OracleIssue[],
  warnings: Ns5OracleIssue[],
  counts: Ns5FinalizeReport['counts'],
): Ns5FinalizeReport {
  const checks: Ns5OracleCheckSummary[] = NS5_ORACLE_CHECK_IDS.map(checkId => {
    const errorCount = errors.filter(issue => issue.checkId === checkId).length;
    const warningCount = warnings.filter(issue => issue.checkId === checkId).length;
    const status: Ns5OracleCheckSummary['status'] = errorCount
      ? 'failed'
      : warningCount
        ? 'warned'
        : 'passed';
    return { checkId, status, errorCount, warningCount };
  });
  return {
    schemaVersion: NS5_FINALIZE_REPORT_SCHEMA_VERSION,
    moduleName,
    finalStatus: errors.length ? 'failed' : 'passed',
    checks,
    errors,
    warnings,
    counts,
  };
}

/** One warning for each finding of review72 that is left, with the places it names. `undone`: why its repairs were. */
export function withReviewFindingWarnings(
  report: Ns5FinalizeReport,
  findings: readonly Ns5ReviewFinding[],
  undone?: string,
): Ns5FinalizeReport {
  if (!findings.length) return report;
  return buildNs5FinalizeReport(report.moduleName, report.errors, [
    ...report.warnings,
    ...findings.map(finding => ({
      checkId: 'I1' as const,
      code: NS5_FINALIZE_REVIEW_FINDING,
      path: finding.refs.join(', ') || 'steps.review72',
      message: `${finding.kind}: ${finding.text} | ${finding.change}${undone ? ` | repairs undone: ${undone}` : ''}`,
    })),
  ], report.counts);
}

const SKIPPED_CODES = {
  operation15: NS5_FINALIZE_OPERATION_SKIPPED,
  review72: NS5_FINALIZE_REVIEW_SKIPPED,
  assumptions74: NS5_FINALIZE_ASSUMPTIONS_SKIPPED,
  onboarding75: NS5_FINALIZE_ONBOARDING_SKIPPED,
} as const;

/**
 * Adds the skip warning of a step that may be skipped (operation15, review72, assumptions74, onboarding75). No reason returns the same report.
 * The warning sits on I1 so the twelve checks stay. `finalStatus` follows errors only.
 */
export function withOperationSkipWarning(
  report: Ns5FinalizeReport,
  skipReason: string | undefined,
  stepId: keyof typeof SKIPPED_CODES = 'operation15',
): Ns5FinalizeReport {
  const reason = skipReason?.trim() || '';
  if (!reason) return report;
  return buildNs5FinalizeReport(report.moduleName, report.errors, [
    ...report.warnings,
    {
      checkId: 'I1',
      code: SKIPPED_CODES[stepId],
      path: `steps.${stepId}`,
      message: reason,
    },
  ], report.counts);
}

/** Why review72 could not run these checks before the repair round. No reason returns the same report. */
export function withReviewChecksWarning(report: Ns5FinalizeReport, reason: string | undefined): Ns5FinalizeReport {
  if (!reason?.trim()) return report;
  return buildNs5FinalizeReport(report.moduleName, report.errors, [
    ...report.warnings,
    {
      checkId: 'I1',
      code: NS5_FINALIZE_REVIEW_CHECKS_SKIPPED,
      path: 'steps.review72',
      message: `The checks did not run before the review repairs: ${reason.trim()}`,
    },
  ], report.counts);
}

export function formatNs5Oracle(report: Ns5FinalizeReport): string {
  return report.errors.map(issue => `${issue.code} ${issue.path}: ${issue.message}`).join('\n');
}

export function ensureConfigListsModule(
  config: Record<string, unknown>,
  moduleName: string,
  userLanguage: string,
  projectId: number,
): Record<string, unknown> {
  const next = { ...config };
  const patch = {
    moduleId: moduleName,
    basePath: `/${moduleName}`,
    userLanguage,
    navigation: [] as unknown[],
    headerLinks: [] as unknown[],
  };
  if (isRecord(next.projects)) {
    const projects = { ...next.projects as Record<string, unknown> };
    const requested = projects[String(projectId)];
    const clientKey = isRecord(requested)
      ? String(projectId)
      : Object.keys(projects).find(key => isRecord(projects[key]) && (projects[key] as { type?: string }).type === 'client');
    if (clientKey) {
      const client = isRecord(projects[clientKey]) ? { ...projects[clientKey] as Record<string, unknown> } : {};
      client.modules = mergeModuleList(client.modules, patch);
      projects[clientKey] = client;
      next.projects = projects;
      return next;
    }
  }
  next.modules = mergeModuleList(next.modules, patch);
  return next;
}

function mergeModuleList(value: unknown, patch: Record<string, unknown>): Record<string, unknown>[] {
  const modules = Array.isArray(value)
    ? value.filter(isRecord).map(item => ({ ...item }))
    : [];
  const index = modules.findIndex(item => item.moduleId === patch.moduleId);
  if (index >= 0) modules[index] = { ...modules[index], ...patch };
  else modules.push(patch);
  return modules;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
