/// <mls fileReference="_102035_/l2/solution/gates/finalize80/integrationFitWarnings.ts" enhancement="_blank"/>

/**
 * l4_p4_284 F1: what the integration fit (`solution/integrationFit.ts`) adds to the finalize80 report and to the
 * files a run writes. Pure, like the fit: data in, data out.
 *
 * A pending need is only a WARNING. The functions here never touch `errors`, so `finalStatus` of the report cannot change
 * because of the fit, and a fit with nothing pending returns the very same report object.
 */

import { buildNs5FinalizeReport, NS5_FINALIZE_INTEGRATION_FIT } from '/_102035_/l2/solution/gates/finalize80/contracts.js';
import type { Ns5FinalizeReport, Ns5OracleIssue } from '/_102035_/l2/solution/gates/finalize80/contracts.js';
import { isIntegrationFitMet, type IntegrationFitPrevious, type IntegrationFitReport } from '/_102035_/l2/solution/integrationFit.js';

/**
 * One warning per need of a sibling arrival that is not met (`isIntegrationFitMet`). A `staleSource` one says the name
 * looked for and the record published. Only the consumer side warns: the producer side stays data
 * in the file (`asProducer`). The path starts with `integration.` so a screen sends the reader to the integration file.
 * The check id is I11, the check about sibling arrivals, so the report keeps its twelve checks.
 */
export function integrationFitWarnings(fit: IntegrationFitReport): Ns5OracleIssue[] {
  const warnings: Ns5OracleIssue[] = [];
  for (const row of fit.asConsumer) {
    for (const need of row.needs) {
      if (isIntegrationFitMet(need.status)) continue;
      const detail = need.status === 'staleSource'
        ? ` maps names ${need.from}, which is not in the record ${need.published} that ${row.from} publishes.`
        : '';
      warnings.push({
        checkId: 'I11',
        code: NS5_FINALIZE_INTEGRATION_FIT,
        path: `integration.inbound.${row.inboundId}`,
        message: `${row.key} ${need.field}: ${need.status}.${detail}`,
      });
    }
  }
  for (const plugin of fit.plugins || []) {
    if (plugin.status !== 'unavailable' || plugin.state === 'declined') continue;
    warnings.push({
      checkId: 'I11',
      code: NS5_FINALIZE_INTEGRATION_FIT,
      path: `integration.plugins.${plugin.pluginId}`,
      message: `${plugin.pluginId}: unavailable.`,
    });
  }
  return warnings;
}

/**
 * The report with the fit warnings after its own. No warning returns the same report, untouched.
 * Otherwise it is rebuilt from its own errors and warnings, so `checks` and `finalStatus` stay consistent with the lists.
 */
export function withIntegrationFitWarnings(report: Ns5FinalizeReport, fit: IntegrationFitReport): Ns5FinalizeReport {
  const extra = integrationFitWarnings(fit);
  if (!extra.length) return report;
  return buildNs5FinalizeReport(report.moduleName, report.errors, [...report.warnings, ...extra], report.counts);
}

/**
 * Whether the run writes `integrationFit.json`. A fit with nothing in it (no sibling arrival, no consumer of an event of
 * this module) is not written, so a module with no sibling relation keeps the files it writes today. A file written
 * before is rewritten even when the fit is empty now, so a stale pending does not stay on disk.
 */
export function shouldWriteIntegrationFit(fit: IntegrationFitReport, previous: readonly IntegrationFitPrevious[] | null): boolean {
  if (previous) return true;
  return fit.asConsumer.length > 0 || fit.asProducer.some(row => row.consumers.length > 0) || (fit.plugins?.length ?? 0) > 0;
}
