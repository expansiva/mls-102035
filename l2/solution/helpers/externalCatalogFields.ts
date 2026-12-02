/// <mls fileReference="_102035_/l2/solution/helpers/externalCatalogFields.ts" enhancement="_blank"/>

import { parseCatalogOutputFieldDetails, unwrapOutputType } from '/_102035_/l2/solution/gates/externalEntity/contracts.js';
import { ns5ConnectionCatalogs } from '/_102035_/l2/solution/helpers/connectionCatalog.js';

/**
 * What the query operations of a platform catalog return, field by field, for the pass that names the fields of an external
 * entity of that connection. The names, the types and the optional marks come from `parseCatalogOutputFieldDetails`, the parser
 * the finalize80 check (`EXTERNAL_FIELD_NOT_DELIVERED`) reads the same source with: one source, no list written by hand.
 * Empty when the connection is not a platform catalog or its source is empty.
 */
export function formatNs5ExternalCatalogFields(connectionId: string, sourceText: string): string {
  const catalog = ns5ConnectionCatalogs().find(item => item.connectionId === connectionId);
  if (!catalog || !sourceText.trim()) return '';
  const fieldsByType = parseCatalogOutputFieldDetails(sourceText);
  const lines: string[] = [];
  for (const operation of catalog.operations) {
    if (operation.direction !== 'call' || operation.kind !== 'query') continue;
    const fields = fieldsByType[unwrapOutputType(operation.outputType)];
    if (!fields || fields.length === 0) continue;
    lines.push(`- ${connectionId}.${operation.operationId} · ${operation.description}`);
    lines.push(`  returns: ${fields.map(field => `${field.name} (${field.type}${field.optional ? ', optional' : ''})`).join(', ')}`);
  }
  if (lines.length === 0) return '';
  return [
    `## What the outside system delivers (connection ${connectionId})`,
    'The query operations of this connection and the fields each one returns. A field of the outside record is named as one of these.',
    ...lines,
  ].join('\n');
}
