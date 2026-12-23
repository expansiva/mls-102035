/// <mls fileReference="_102035_/l2/solution/laterRequests.ts" enhancement="_blank"/>

// The requests a module accepted after the one it was generated from. `sourcePrompt` stays as it was; each
// New Release that writes adds its request here, and whoever judges the L4 against the request reads them too.

import type { Ns5ModuleArtifact, Ns5ModuleLaterRequest } from '/_102035_/l2/solution/types.js';

const TITLE = '## Later requests';
const RULE = 'Each later request was accepted after the ones above it. Where they differ, the latest wins.';

/** Text placed right after the original request. Empty when there is no later one. */
export function ns5LaterRequestsBlock(requests: readonly Ns5ModuleLaterRequest[] | undefined): string {
  if (!requests?.length) return '';
  return [TITLE, RULE, ...requests.flatMap(item => ['', item.at, item.text])].join('\n');
}

/**
 * The module with `request` added at the end of its later requests. Only a module a review has read
 * (it has `assumptions`, empty or not) keeps them: any other one comes back as it is.
 */
export function ns5WithLaterRequest(module: Ns5ModuleArtifact, request: Ns5ModuleLaterRequest): Ns5ModuleArtifact {
  if (!module.assumptions) return module;
  return { ...module, laterRequests: [...(module.laterRequests || []), request] };
}
