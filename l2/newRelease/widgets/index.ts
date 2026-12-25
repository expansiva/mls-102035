/// <mls fileReference="_102035_/l2/newRelease/widgets/index.ts" enhancement="_102027_/l2/enhancementLit" />
import { ensureUserId, getUserId } from '/_102025_/l2/collabMessagesHelper.js';
import { addOrUpdateTask } from '/_102025_/l2/collabMessagesIndexedDB.js';
import { dispatchThreadOpen } from '/_102025_/l2/collabMessagesEvents.js';
import type { ExecutionContext, TaskData } from '/_102036_/l2/shared/interfaces.js';
import { applyDirectLanguages, hasPendingLanguages } from '/_102035_/l2/newRelease/helpers/directLanguages.js';
import { resolveModuleThread } from '/_102035_/l2/newRelease/helpers/moduleThread.js';
import type { Ns5ModuleArtifact } from '/_102035_/l2/solution/types.js';
import { summarizeNewReleaseRequest, runNewReleaseCommand, runNewReleaseRequest, newReleaseTaskCost, type NewReleaseRequestFileState } from '/_102035_/l2/newRelease/helpers/agentCommandRunner.js';

import { html, nothing, svg } from 'lit';
import { keyed } from 'lit/directives/keyed.js';
import { customElement, property, state } from 'lit/decorators.js';
import { StateLitElement } from '/_102029_/l2/stateLitElement.js';
import {
  NEW_RELEASE_CONTEXT_EVENT,
  NEW_RELEASE_IMPLEMENTATION_STATE_EVENT,
  NEW_RELEASE_TOBE_UPDATED_EVENT,
  historicalReleaseId,
  type NewReleaseContext,
  type NewReleaseVersion,
} from '/_102035_/l2/newRelease/helpers/context.js';
import {
  readNs5Module,
  type NewReleaseModuleData,
} from '/_102035_/l2/newRelease/helpers/l4Reader.js';
import {
  createNewReleaseTranslator,
  currentNewReleaseLanguage,
  loadNewReleaseMessages,
  observeNewReleaseLanguage,
  type NewReleaseTranslate,
} from '/_102035_/l2/newRelease/helpers/i18n.js';
import { changedDot } from '/_102035_/l2/newRelease/helpers/changedDot.js';
import { readIntegrationFitView } from '/_102035_/l2/newRelease/integrationFitView.js';
import { integrationFitNeedsAttention } from '/_102035_/l2/newRelease/widgets/integration/integrationModel.js';
import type { ImproveDecisionIntent, ImproveFrozenDecisionInput } from '/_102035_/l2/newRelease/widgets/improve/improveModel.js';
import { IMPROVE_CALCULATE_EVENT, IMPROVE_INTENT_EVENT } from '/_102035_/l2/newRelease/widgets/improve/improve.js';
import {
  prepareImproveCalculationReceipt,
  readImproveCalculationContext,
  revalidateImproveCalculationContext,
  sendAndSealImproveCalculationRequest,
  type ImproveCalculationReceipt,
  type ImproveCalculationRunner,
  type ImproveCalculationSealed,
  type ImproveCalculationTaskObservation,
} from '/_102035_/l2/newRelease/widgets/improve/improveCalculation.js';
import {
  readImproveRevisionSnapshot,
  readImproveStore,
  writeImproveDecision,
  type ImproveRevisionDecisionRecord,
  type ImproveRevisionOutcome,
} from '/_102035_/l2/solution/improve/store.js';
import { improveSelectedIds } from '/_102035_/l2/solution/improve/model.js';
import { findImproveRequestProgress, type ImproveRequestLookup, type ImproveRequestProgress } from '/_102035_/l2/solution/improve/round.js';
import { type ImproveArtifact, type ImproveHistoryEntry } from '/_102035_/l2/solution/improve/types.js';
import { sealL4Revision, readChangeRequest, readActiveL4Change, readCurrentL4ReleaseId } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { readL4Implementation } from '/_102035_/l2/solution/candidate/moduleImplementation.js';
import { bindStructuredEditsRequest, ChangeRequestDrafts, contextStillCurrent, reuseHistoricalRelease, saveChangeRequest } from '/_102035_/l2/newRelease/helpers/revisionSelection.js';
import { discardTobe, saveTobeArtifact, NewReleaseSaveValidationError } from '/_102035_/l2/newRelease/tobe.js';
import { visibleDiffs } from '/_102035_/l2/newRelease/helpers/visibleDiffs.js';
import { readChangeOrigins, originForChange, type ChangeOrigin } from '/_102035_/l2/newRelease/helpers/changeOrigins.js';
import { type NewReleaseValidationIssue, type Ns5TobeArtifactPath } from '/_102035_/l2/solution/candidate/tobePaths.js';
import {
  NEW_RELEASE_CHANGED_EVENT,
  NEW_RELEASE_GENERAL_INDICATORS_EDIT_ID,
  tabForArtifactPath,
  type NewReleaseChangedDetail,
  type NewReleaseEditRequest,
  type NewReleaseTabPresentation,
} from '/_102035_/l2/newRelease/editContract.js';
import { textTree, filterTextTree, hasDraftChanges, type TextTreeNode } from '/_102035_/l2/newRelease/widgets/shared/commonModel.js';
import '/_102035_/l2/newRelease/widgets/general/general.js';
import '/_102035_/l2/newRelease/widgets/access/access.js';
import '/_102035_/l2/newRelease/widgets/journeys/journeys.js';
import '/_102035_/l2/newRelease/widgets/ontology/ontology.js';
import '/_102035_/l2/newRelease/widgets/rules/rules.js';
import '/_102035_/l2/newRelease/widgets/workflows/workflows.js';
import '/_102035_/l2/newRelease/widgets/integration/integration.js';
import { PENDING_RETRY_EVENT, type PendingRetryIntent } from '/_102035_/l2/newRelease/widgets/pending/pending.js';
import { isPendingChainAgent, pendingRetryPayload } from '/_102035_/l2/newRelease/helpers/pendingRetry.js';
import '/_102035_/l2/newRelease/widgets/review/review.js';
import { getTask } from '/_102025_/l2/collabMessagesIndexedDB.js';
import { msgGetTaskUpdate } from '/_102036_/l2/shared/api.js';
import { displayPath } from '/_102035_/l2/solution/fs.js';
import { moduleLogFile, readLog } from '/_102035_/l2/solution/log/store.js';
import type { ModuleLogLayer } from '/_102035_/l2/solution/log/types.js';
import {
  presentPending,
  type PendingLogSource,
  type PendingTaskState,
  type PendingView,
} from '/_102035_/l2/newRelease/widgets/pending/pendingModel.js';

type ImproveRequestResumeView = {
  lookup: 'missing' | 'found' | 'ambiguous' | 'error';
  progress: ImproveRequestProgress | null;
};

function improveRequestResumeOf(lookup: ImproveRequestLookup): ImproveRequestResumeView {
  if (lookup.status === 'found') return { lookup: 'found', progress: lookup.candidates[0] };
  if (lookup.status === 'ambiguous') return { lookup: 'ambiguous', progress: null };
  return { lookup: 'missing', progress: null };
}

function improveDecisionIds(artifact: ImproveArtifact | null): { selectedIds: string[]; dismissedIds: string[] } {
  return {
    selectedIds: artifact ? improveSelectedIds(artifact) : [],
    dismissedIds: (artifact?.suggestions ?? []).filter(item => item.status === 'dismissed').map(item => item.id),
  };
}

type NewReleaseTab = 'general' | 'journeys' | 'ontology' | 'access' | 'rules' | 'workflows' | 'integration' | 'improve' | 'pending' | 'review';

const TABS: NewReleaseTab[] = ['general', 'journeys', 'ontology', 'access', 'rules', 'workflows', 'integration', 'improve', 'pending', 'review'];
const PENDING_LAYERS: readonly ModuleLogLayer[] = ['l4', 'l2', 'l1'];

/** Console receives a string. An Error keeps name, message and stack; anything else stays a message. */
function pendingConsoleDetail(moduleName: string, error: unknown, layer?: ModuleLogLayer): string {
  const recorded = error instanceof Error
    ? { name: error.name, message: error.message, stack: error.stack }
    : { message: String(error) };
  return JSON.stringify(layer ? { moduleName, layer, error: recorded } : { moduleName, error: recorded });
}
/** A task that has already stopped. Anything else still stored is treated as in progress. */
const PENDING_ENDED_STATUS = new Set(['done', 'failed', 'cancelled', 'canceled', 'disputed']);
const REQUEST_TIMEOUT_MS = 10 * 60 * 1000;
/** Wait only for the existing asis→tobe edit announcement. No send after this. */
const IMPROVE_ASIS_TRANSITION_TIMEOUT_MS = 4000;

@customElement('new-release--widgets--index-102035')
export class NewReleaseIndex102035 extends StateLitElement {
  @property({ type: Number }) project = 0;
  @property({ type: String, attribute: 'module-name' }) moduleName = '';
  @property({ type: String }) version: NewReleaseVersion = 'asis';
  @property({ attribute: false }) data: NewReleaseModuleData | null = null;

  @state() private activeTab: NewReleaseTab = 'general';
  @state() private loading = true;
  @state() private changing = false;
  @state() private implementationActive = false;
  @state() private integrationFit: Awaited<ReturnType<typeof readIntegrationFitView>> = null;
  @state() private integrationFitReadError = false;
  @state() private integrationFitLoading = false;
  @state() private improveArtifact: ImproveArtifact | null = null;
  @state() private improveLoading = false;
  @state() private improveReadError = '';
  @state() private improveWriteError = '';
  @state() private improveWriting = false;
  @state() private improveFrozen: ImproveFrozenDecisionInput[] | null = null;
  /** Historical release only: missing photo, or a legacy photo without captured prose. */
  @state() private improveHistoryNote: '' | 'absent' | 'legacy' = '';
  /** Legacy photo only. Decisions and outcome as stored; never a synthesized suggestion list. */
  @state() private improveLegacy: { outcome: ImproveRevisionOutcome; decisions: readonly ImproveRevisionDecisionRecord[] } | null = null;
  @state() private improveRequestResume: ImproveRequestResumeView | null = null;
  @state() private improveCalculating = false;
  @state() private improveCalculateError = '';
  /** Task born during the current send. Cleared when the Improve context changes. */
  @state() private improveCalculateTaskId = '';
  @state() private pendingView: PendingView | null = null;
  /** Second click, and the button, stay off until the current resend settles. */
  @state() private pendingRetryBusy = false;
  /** Last resend failed. The pending tab shows the translated error, not the raw failure. */
  @state() private pendingRetryFailed = false;
  @state() private mutationError = '';
  @state() private languagePending = false;
  @state() private requestText = '';
  @state() private savedRequest = '';
  @state() private requestBusy = false;
  @state() private requestTimedOut = false;
  @state() private requestElapsedSeconds = 0;
  private requestProgressTimer?: number;
  private requestTimeoutTimer?: number;
  private requestStartedAt = 0;
  @state() private requestError = '';
  @state() private requestHandoffNotice: 'request.suggestedImplementationActive' | 'request.suggestedHistorical' | null = null;
  @state() private identityError = 'pending';
  private identityFlight?: Promise<void>;
  @state() private requestResult = '';
  @state() private requestFileStates: NewReleaseRequestFileState[] = [];
  @state() private requestAssumptions: string[] = [];
  private requestResultModule = '';
  private requestFeedbackTab: NewReleaseTab | null = null;
  @state() private requestNeedsRetry = false;
  @state() private requestReady = false;
  @state() private requestTask: { id: string; threadId: string; messageId: string; cost: number | null; snapshot: TaskData } | null = null;
  @state() private requestCopyFeedback = '';
  @state() private changeOrigins: ChangeOrigin[] = [];
  @state() private diffCopyFeedback = '';

  @state() private presentation: 'graph' | 'text' | 'prompt' = 'graph';
  @state() private textSearch = '';
  @state() private textFilter = '';
  @state() private graphZoom = 1;
  @state() private tabDetail = false;

  private t: NewReleaseTranslate = key => key;
  private languageObserver?: MutationObserver;
  private loadToken = 0;
  private integrationFitToken = 0;
  private improveToken = 0;
  private pendingToken = 0;
  private pendingLogReader = readLog;
  private pendingTaskReader = getTask;
  private pendingTaskUpdater = msgGetTaskUpdate;
  private pendingUserId = getUserId;
  /** Room already resolved by the caller. The chain route refuses to send without it. */
  private pendingRetryRunner = runNewReleaseCommand;
  /** Bumped when the module changes so an in-flight room lookup cannot send or clear a newer attempt. */
  private pendingRetryToken = 0;
  private improveWriteToken = 0;
  private improveBoundKey = '';
  private improveDecisionDraft: { key: string; id: string; occurredAt: string } | null = null;
  private improveDecisionFlight: Promise<void> = Promise.resolve();
  private implementationLockToken = 0;
  private languageToken = 0;
  private validationTimer?: number;
  private mutationQueue: Promise<void> = Promise.resolve();
  private pendingMutations = 0;
  private expectedChangeId: string | null = null;
  private expectedRevisionId: string | null = null;
  private changeByModule = new Map<string, string | null>();
  private revisionByModule = new Map<string, string | null>();
  private requestDrafts = new ChangeRequestDrafts();
  private requestKey: string | null = null;
  private implementationReader = readL4Implementation;
  private improveStoreReader = readImproveStore;
  private improveSnapshotReader = readImproveRevisionSnapshot;
  private improveDecisionWriter = writeImproveDecision;
  private improveReleaseReader = readCurrentL4ReleaseId;
  private improveActorReader = (): string => getUserId() || '';
  private improveClock = (): string => new Date().toISOString();
  private improveEntryId = (): string => `dec-${crypto.randomUUID()}`;
  private improveRequestFinder = findImproveRequestProgress;
  private improveCalculationContextReader = readImproveCalculationContext;
  private improveCalculationRevalidator = revalidateImproveCalculationContext;
  private improveCalculationReceiptPreparer = prepareImproveCalculationReceipt;
  private improveCalculationSender = sendAndSealImproveCalculationRequest;
  private improveActiveChangeReader = readActiveL4Change;
  private improveCalculationRunner: ImproveCalculationRunner | undefined = undefined;
  private improveCalculationAttemptId = (): string => `calc-${crypto.randomUUID()}`;
  private improveLoadedBaseRevision = '';
  private improveActiveCandidate = false;
  private improveCalculationCancelKey = '';
  private improveAsisTransitionTimeoutMs = IMPROVE_ASIS_TRANSITION_TIMEOUT_MS;
  private improveTransitionTimer?: number;
  private pendingImproveCalculation: {
    project: number;
    moduleName: string;
    displayedBase: string;
    selectedIds: string[];
    attempt: { attemptId: string; occurredAt: string };
  } | null = null;
  private pendingEdit?: { project: number; moduleName: string; tab: NewReleaseTab; id: string };

  createRenderRoot() { return this; }

  private revisionError(error: unknown): string {
    if (error instanceof NewReleaseSaveValidationError) return this.t(`common.validation.${error.reason}`) + (error.reason === 'invalid' ? ` ${error.issues.map(issue => issue.message).join(' · ')}` : '');
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes('revision conflict') || message.includes('change conflict')) return this.t('request.conflict');
    if (message.startsWith('general.languages')) return this.t(message);
    if (message === 'new-release.application_active') return this.t('request.applicationActive');
    if (message === 'new-release.request_empty') return this.t('request.empty');
    if (message.startsWith('new-release.candidate_unindexed_file:')) return this.t('request.newArtifactUnsupported', { path: message.slice('new-release.candidate_unindexed_file:'.length) });
    if (message.startsWith('collab_messages_')) return this.t('request.identityUnavailable', { reason: message });
    if (message === 'implementation.user_unavailable') return this.t('request.userUnavailable');
    if (message.startsWith('new-release.thread_invalid')) return this.t('request.threadInvalid', { reason: message.slice('new-release.thread_invalid'.length).replace(/^:/, '') });
    if (message.startsWith('new-release.thread_forbidden')) return this.t('request.threadForbidden', { reason: message.slice('new-release.thread_forbidden'.length).replace(/^:/, '') });
    if (message.includes('Historical release is incomplete')) return this.t('request.historyUnavailable');
    if (message.includes('Historical inventory differs')) return this.t('request.historyIncompatible');
    if (message.includes('Discard the active candidate')) return this.t('request.activeCandidate');
    return message;
  }

  private async ensureIdentity(): Promise<void> {
    try {
      await ensureUserId();
      this.identityError = '';
    } catch (error) {
      console.error(error);
      this.identityError = error instanceof Error ? error.message : String(error);
    }
    this.requestUpdate();
  }

  connectedCallback() {
    super.connectedCallback();
    this.identityFlight ??= this.ensureIdentity();
    this.project = this.project || Number(mls.actualProject || 0);
    this.languageObserver = observeNewReleaseLanguage(() => this.loadLanguage());
    this.addEventListener('scroll', this.closeHintsOnScroll, true);
    this.addEventListener('nr-before-discard', this.beforeDiscard);
    this.addEventListener('nr-view-state', this.onViewState);
    this.addEventListener('nr-presentation-request', this.onPresentationRequest);
    this.addEventListener('nr-request-edit', this.onEditRequested);
    this.addEventListener('nr-request-change', this.openChangeRequest);
    this.addEventListener('input', this.refreshControls);
    this.addEventListener('change', this.refreshControls);
    this.addEventListener('click', this.refreshControls);
    this.addEventListener('nr-navigate', this.onNavigate as EventListener);
    this.addEventListener(NEW_RELEASE_CHANGED_EVENT, this.onArtifactChanged as EventListener);
    this.addEventListener(IMPROVE_INTENT_EVENT, this.onImproveIntent as EventListener);
    this.addEventListener(IMPROVE_CALCULATE_EVENT, this.onImproveCalculate as EventListener);
    this.addEventListener(PENDING_RETRY_EVENT, this.onPendingRetry as EventListener);
    window.addEventListener(NEW_RELEASE_CONTEXT_EVENT, this.onContextChange as EventListener);
    window.addEventListener(NEW_RELEASE_TOBE_UPDATED_EVENT, this.onTobeUpdated as EventListener);
    window.addEventListener(NEW_RELEASE_IMPLEMENTATION_STATE_EVENT, this.onImplementationState as EventListener);
    void this.initialize();
  }

  disconnectedCallback() {
    this.languageObserver?.disconnect();
    this.clearImproveTransitionTimer();
    if (this.validationTimer) window.clearTimeout(this.validationTimer);
    this.removeEventListener('scroll', this.closeHintsOnScroll, true);
    this.removeEventListener('nr-before-discard', this.beforeDiscard);
    this.removeEventListener('nr-view-state', this.onViewState);
    this.removeEventListener('nr-presentation-request', this.onPresentationRequest);
    this.removeEventListener('nr-request-edit', this.onEditRequested);
    this.removeEventListener('nr-request-change', this.openChangeRequest);
    this.removeEventListener('input', this.refreshControls);
    this.removeEventListener('change', this.refreshControls);
    this.removeEventListener('click', this.refreshControls);
    this.removeEventListener('nr-navigate', this.onNavigate as EventListener);
    this.removeEventListener(NEW_RELEASE_CHANGED_EVENT, this.onArtifactChanged as EventListener);
    this.removeEventListener(IMPROVE_INTENT_EVENT, this.onImproveIntent as EventListener);
    this.removeEventListener(IMPROVE_CALCULATE_EVENT, this.onImproveCalculate as EventListener);
    this.removeEventListener(PENDING_RETRY_EVENT, this.onPendingRetry as EventListener);
    window.removeEventListener(NEW_RELEASE_CONTEXT_EVENT, this.onContextChange as EventListener);
    window.removeEventListener(NEW_RELEASE_TOBE_UPDATED_EVENT, this.onTobeUpdated as EventListener);
    window.removeEventListener(NEW_RELEASE_IMPLEMENTATION_STATE_EVENT, this.onImplementationState as EventListener);
    super.disconnectedCallback();
  }

  private async initialize() {
    await this.loadLanguage();
    await this.loadModule();
  }

  private async loadLanguage() {
    const token = ++this.languageToken;
    const project = this.project || Number(mls.actualProject || 0);
    const bundles = await loadNewReleaseMessages(project);
    if (token !== this.languageToken) return;
    this.t = createNewReleaseTranslator(bundles);
    this.requestUpdate();
    if (this.data) void this.refreshIntegrationFit();
  }

  private refreshIntegrationFit = async (): Promise<void> => {
    const token = ++this.integrationFitToken;
    const { data, project, moduleName, version } = this;
    this.integrationFitReadError = false;
    if (!data?.artifacts.integration.value || historicalReleaseId(version)) {
      this.integrationFit = null;
      this.integrationFitLoading = false;
      return;
    }
    this.integrationFitLoading = true;
    const current = () => token === this.integrationFitToken && this.isConnected
      && this.data === data && contextStillCurrent({ project, moduleName, version }, this);
    try {
      const fit = await readIntegrationFitView({ project, moduleName, sources: data.artifacts, language: currentNewReleaseLanguage() });
      if (current()) this.integrationFit = fit;
    } catch (error) {
      console.error('[newRelease] Integration adjustments could not be read', error);
      if (current()) {
        this.integrationFit = null;
        this.integrationFitReadError = true;
      }
    } finally {
      if (current()) this.integrationFitLoading = false;
    }
  };

  private async loadModule() {
    const resultModule = `${this.project}/${this.moduleName}`;
    this.diffCopyFeedback = '';
    if (this.requestResultModule !== resultModule) {
      this.requestResult = '';
      this.requestFileStates = [];
      this.requestAssumptions = [];
      this.requestNeedsRetry = false;
      this.requestReady = false;
      this.requestTask = null;
      this.requestResultModule = resultModule;
    }
    const retryText = this.requestNeedsRetry ? this.requestText : '';
    this.requestDrafts.remember(this.requestKey, this.requestText, this.savedRequest);
    this.requestKey = null;
    if (this.validationTimer) {
      window.clearTimeout(this.validationTimer);
      this.validationTimer = undefined;
    }
    const token = ++this.loadToken;
    const lockToken = ++this.implementationLockToken;
    this.data = null;
    this.integrationFit = null;
    this.integrationFitReadError = false;
    this.integrationFitLoading = false;
    this.improveToken += 1;
    this.improveWriteToken += 1;
    this.improveArtifact = null;
    this.improveLoading = false;
    this.improveReadError = '';
    this.improveWriteError = '';
    this.improveWriting = false;
    this.improveDecisionDraft = null;
    this.improveFrozen = null;
    this.improveHistoryNote = '';
    this.improveLegacy = null;
    this.improveRequestResume = null;
    this.improveBoundKey = '';
    this.requestText = '';
    this.savedRequest = '';
    this.requestError = '';
    this.requestHandoffNotice = null;
    this.expectedChangeId = null;
    this.expectedRevisionId = null;
    if (!this.project || !this.moduleName) {
      this.data = null;
      this.pendingView = null;
      this.setImplementationActive(false);
      this.loading = false;
      return;
    }
    this.loading = true;
    const context = { project: this.project, moduleName: this.moduleName, version: this.version };
    let data: NewReleaseModuleData;
    let request: Awaited<ReturnType<typeof readChangeRequest>> = null;
    let changeOrigins: ChangeOrigin[] = [];
    try {
      data = await readNs5Module(context.project, context.moduleName, context.version);
      if (context.version === 'asis' || context.version === 'tobe') request = await readChangeRequest(context.project, context.moduleName);
      if (context.version === 'tobe') changeOrigins = await readChangeOrigins(context.project, context.moduleName);
    } catch (error) {
      if (token === this.loadToken && contextStillCurrent(context, this)) {
        if (this.pendingEdit?.project === context.project && this.pendingEdit.moduleName === context.moduleName && context.version === 'tobe') this.pendingEdit = undefined;
        this.mutationError = this.revisionError(error);
        this.loading = false;
        if (this.pendingImproveCalculation?.project === context.project && this.pendingImproveCalculation.moduleName === context.moduleName) {
          this.failImproveTransition('improve.calculate.failed');
        }
      }
      return;
    }
    if (token !== this.loadToken || !contextStillCurrent(context, this)) return;
    let implementationActive = true;
    let lockError = '';
    try { implementationActive = !!await this.implementationReader(context.project, context.moduleName); }
    catch (error) { lockError = this.revisionError(error); }
    if (token !== this.loadToken || !contextStillCurrent(context, this)) return;
    const languagePending = !historicalReleaseId(context.version) && await hasPendingLanguages(context.project, context.moduleName);
    if (token !== this.loadToken || !contextStillCurrent(context, this)) return;
    this.data = data;
    if (data.confirmedRound && this.presentation === 'prompt') this.presentation = 'graph';
    if (lockToken === this.implementationLockToken) this.setImplementationActive(implementationActive);
    if (lockError) this.mutationError = lockError;
    this.changeOrigins = changeOrigins;
    this.languagePending = languagePending;
    this.expectedChangeId = data.changeId;
    this.expectedRevisionId = data.revisionId;
    this.changeByModule.set(`${this.project}/${this.moduleName}`, data.changeId);
    this.revisionByModule.set(`${this.project}/${this.moduleName}`, data.revisionId);
    this.savedRequest = request?.text ?? '';
    this.requestKey = context.version === 'asis' || context.version === 'tobe'
      ? ChangeRequestDrafts.key(context.project, context.moduleName, request?.changeId ?? data.changeId)
      : null;
    this.requestText = this.requestKey ? this.requestDrafts.restore(this.requestKey, this.savedRequest) ?? retryText : '';
    this.loading = false;
    void this.refreshIntegrationFit();
    void this.refreshImprove();
    void this.refreshPending();
    if (this.pendingEdit && context.version === 'tobe') void this.resumePendingEdit(context, token);
  }

  private improveRevisionRef(): string | null {
    if (!historicalReleaseId(this.version)) return null;
    return this.data?.confirmedRound?.revisionId || this.data?.revisionId || null;
  }

  private frozenFromOutcome(
    outcome: ImproveRevisionOutcome,
    decisions: readonly ImproveRevisionDecisionRecord[] = [],
  ): ImproveFrozenDecisionInput[] {
    const fallback = outcome.origin === 'human' || outcome.origin === 'automatic' ? outcome.origin : undefined;
    const bySuggestion = new Map<string, ImproveFrozenDecisionInput['origin']>();
    for (const decision of decisions) {
      if (decision.origin === 'human' || decision.origin === 'automatic') bySuggestion.set(decision.suggestionId, decision.origin);
    }
    const originFor = (suggestionId: string) => bySuggestion.get(suggestionId) ?? fallback;
    const rows: ImproveFrozenDecisionInput[] = [];
    const seen = new Set<string>();
    for (const suggestionId of outcome.approvedIds || []) {
      if (!suggestionId || seen.has(suggestionId)) continue;
      seen.add(suggestionId);
      rows.push({ suggestionId, origin: originFor(suggestionId), verdict: 'approved', result: outcome.result });
    }
    for (const suggestionId of outcome.rejectedIds || []) {
      if (!suggestionId || seen.has(suggestionId)) continue;
      seen.add(suggestionId);
      rows.push({ suggestionId, origin: originFor(suggestionId), verdict: 'rejected', result: outcome.result });
    }
    return rows;
  }

  private improveShownCode(kind: 'origin' | 'outcome' | 'action', value: string): string {
    const key = kind === 'outcome' && (value === 'approved' || value === 'rejected')
      ? `improve.verdict.${value}`
      : kind === 'outcome' && value === 'implemented'
        ? 'improve.history.implemented'
        : kind === 'outcome'
          ? `improve.outcome.${value}`
          : kind === 'action'
            ? `improve.history.${value}`
            : `improve.origin.${value}`;
    return this.t(key);
  }

  private refreshImprove = async (): Promise<void> => {
    const token = ++this.improveToken;
    const context = { project: this.project, moduleName: this.moduleName, version: this.version };
    const revisionRef = this.improveRevisionRef();
    const historical = !!historicalReleaseId(context.version);
    const changeId = historical ? null : (this.data?.changeId ?? null);
    const key = `${context.project}/${context.moduleName}/${context.version}/${revisionRef ?? ''}/${changeId ?? ''}`;
    if (this.improveBoundKey !== key) {
      this.improveWriteToken += 1;
      this.improveArtifact = null;
      this.improveReadError = '';
      this.improveWriteError = '';
      this.improveWriting = false;
      this.improveDecisionDraft = null;
      this.improveFrozen = historical ? [] : null;
      this.improveHistoryNote = '';
      this.improveLegacy = null;
      this.improveRequestResume = null;
      this.improveCalculating = false;
      if (!this.improveCalculationCancelKey) this.improveCalculateError = '';
      this.improveCalculateTaskId = '';
      this.improveLoadedBaseRevision = '';
      this.improveActiveCandidate = false;
      this.improveBoundKey = key;
    }
    if (!context.project || !context.moduleName) {
      this.improveLoading = false;
      return;
    }
    this.improveLoading = true;
    const current = () => token === this.improveToken
      && contextStillCurrent(context, this)
      && this.improveRevisionRef() === revisionRef
      && (historical || (this.data?.changeId ?? null) === changeId);
    try {
      if (historical) {
        if (!revisionRef) {
          if (!current()) return;
          this.improveArtifact = null;
          this.improveFrozen = [];
          this.improveHistoryNote = 'absent';
          this.improveLegacy = null;
          this.improveRequestResume = null;
          this.improveReadError = '';
          this.improveLoadedBaseRevision = '';
          this.improveActiveCandidate = false;
          this.improveLoading = false;
          this.noteImproveCalculationCancel();
          return;
        }
        const snapshot = await this.improveSnapshotReader(context.project, context.moduleName, revisionRef);
        if (!current()) return;
        if (!snapshot) {
          this.improveArtifact = null;
          this.improveFrozen = [];
          this.improveHistoryNote = 'absent';
          this.improveLegacy = null;
        } else if (!snapshot.artifact) {
          this.improveArtifact = null;
          this.improveLegacy = { outcome: snapshot.outcome, decisions: snapshot.decisions };
          this.improveFrozen = this.frozenFromOutcome(snapshot.outcome, snapshot.decisions);
          this.improveHistoryNote = 'legacy';
        } else {
          this.improveArtifact = snapshot.artifact;
          this.improveLegacy = null;
          this.improveFrozen = this.frozenFromOutcome(snapshot.outcome, snapshot.decisions);
          this.improveHistoryNote = '';
        }
        this.improveRequestResume = null;
        this.improveReadError = '';
        this.improveLoadedBaseRevision = '';
        this.improveActiveCandidate = false;
        this.improveLoading = false;
        this.noteImproveCalculationCancel();
        return;
      }
      const artifact = await this.improveStoreReader(context.project, context.moduleName);
      if (!current()) return;
      const resume = changeId
        ? await this.readImproveReceipt(Promise.resolve().then(() => this.improveRequestFinder({
          project: context.project, moduleName: context.moduleName, changeId,
        })), current)
        : null;
      if (!current() || resume === undefined) return;
      this.improveRequestResume = resume;
      this.improveFrozen = null;
      this.improveHistoryNote = '';
      this.improveLegacy = null;
      this.improveArtifact = artifact;
      this.improveReadError = '';
      this.improveLoading = false;
      const shownBase = await this.readShownImproveBase(context.project, context.moduleName);
      if (!current()) return;
      this.improveLoadedBaseRevision = shownBase.baseRevision;
      this.improveActiveCandidate = shownBase.activeCandidate;
      this.noteImproveCalculationCancel();
      if (this.pendingImproveCalculation && context.version === 'tobe') await this.resumePendingImproveCalculation();
    } catch (error) {
      console.error('[newRelease] Improve artifact could not be read', error);
      if (!current()) return;
      this.improveArtifact = null;
      this.improveFrozen = historical ? [] : null;
      this.improveHistoryNote = '';
      this.improveLegacy = null;
      this.improveRequestResume = null;
      this.improveReadError = error instanceof Error ? error.message : String(error);
      this.improveLoadedBaseRevision = '';
      this.improveActiveCandidate = false;
      this.improveLoading = false;
      if (this.pendingImproveCalculation?.project === context.project && this.pendingImproveCalculation.moduleName === context.moduleName) {
        this.failImproveTransition('improve.calculate.failed');
      }
    }
  };

  private async readShownImproveBase(project: number, moduleName: string): Promise<{ baseRevision: string; activeCandidate: boolean }> {
    let baseRevision = '';
    let activeCandidate = false;
    try {
      baseRevision = (await this.improveReleaseReader(project, moduleName)).trim();
    } catch (error) {
      console.error('[newRelease] Improve base shown on the tab could not be read', error);
      baseRevision = '';
    }
    try {
      const active = await this.improveActiveChangeReader(project, moduleName);
      activeCandidate = !!active?.changeId?.trim();
    } catch (error) {
      console.error('[newRelease] Improve active candidate could not be read', error);
      activeCandidate = false;
    }
    return { baseRevision, activeCandidate };
  }

  private clearImproveTransitionTimer(): void {
    if (this.improveTransitionTimer === undefined) return;
    window.clearTimeout(this.improveTransitionTimer);
    this.improveTransitionTimer = undefined;
  }

  private armImproveTransitionTimeout(): void {
    this.clearImproveTransitionTimer();
    const waitMs = this.improveAsisTransitionTimeoutMs;
    this.improveTransitionTimer = window.setTimeout(() => {
      this.improveTransitionTimer = undefined;
      const pending = this.pendingImproveCalculation;
      if (!pending) return;
      const sameModule = this.project === pending.project && this.moduleName === pending.moduleName;
      if (!sameModule) {
        console.error('[newRelease] Improve edit transition timed out after the module changed');
        this.pendingImproveCalculation = null;
        this.improveCalculating = false;
        this.improveCalculateTaskId = '';
        this.improveCalculateError = '';
        return;
      }
      console.error('[newRelease] Improve edit transition was not announced');
      this.failImproveTransition('improve.calculate.failed');
    }, waitMs);
  }

  private noteImproveCalculationCancel(): void {
    if (!this.improveCalculationCancelKey) return;
    this.improveCalculating = false;
    this.improveCalculateTaskId = '';
    this.improveCalculateError = this.t(this.improveCalculationCancelKey as 'improve.calculate.context');
    this.improveCalculationCancelKey = '';
  }

  private cancelImproveTransition(): void {
    this.clearImproveTransitionTimer();
    this.pendingImproveCalculation = null;
    this.improveCalculating = false;
    this.improveCalculateTaskId = '';
    this.improveCalculationCancelKey = '';
    this.improveCalculateError = '';
  }

  private failImproveTransition(key: 'improve.calculate.failed' | 'improve.calculate.context'): void {
    this.clearImproveTransitionTimer();
    this.pendingImproveCalculation = null;
    this.improveCalculating = false;
    this.improveCalculateTaskId = '';
    this.improveCalculationCancelKey = key;
    this.improveCalculateError = this.t(key);
  }

  private async resumePendingImproveCalculation(): Promise<void> {
    this.clearImproveTransitionTimer();
    const pending = this.pendingImproveCalculation;
    if (!pending) return;
    const sameModule = this.project === pending.project && this.moduleName === pending.moduleName;
    if (!sameModule) {
      this.cancelImproveTransition();
      return;
    }
    if (this.version !== 'tobe' || !!historicalReleaseId(this.version) || this.activeTab !== 'improve') {
      this.failImproveTransition('improve.calculate.context');
      return;
    }
    this.pendingImproveCalculation = null;
    this.improveCalculating = true;
    this.improveCalculateError = '';
    this.improveCalculateTaskId = '';
    await this.finishImproveCalculation(
      { project: pending.project, moduleName: pending.moduleName, version: 'tobe' },
      pending.selectedIds,
      pending.attempt,
      pending.displayedBase,
    );
  }

  private async readImproveReceipt(
    receiptRead: Promise<ImproveRequestLookup> | null,
    current: () => boolean,
  ): Promise<ImproveRequestResumeView | null | undefined> {
    if (!receiptRead) return null;
    try {
      const lookup = await receiptRead;
      if (!current()) return undefined;
      return improveRequestResumeOf(lookup);
    } catch (error) {
      console.error('[newRelease] Improve request receipt could not be read', error);
      if (!current()) return undefined;
      return { lookup: 'error', progress: null };
    }
  }

  private renderImproveCalculationFeedback() {
    return html`
      ${this.improveCalculating ? html`<p role="status">${this.t('improve.calculate.running')}</p>` : nothing}
      ${this.improveCalculating && this.improveCalculateTaskId ? html`<p role="status">${this.t('improve.request.task', { taskId: this.improveCalculateTaskId })}</p>` : nothing}
      ${this.improveCalculateError ? html`<p role="alert">${this.improveCalculateError}</p>` : nothing}
    `;
  }

  private renderImproveRequestStatus() {
    const resume = this.improveRequestResume;
    if (!resume) return nothing;
    if (resume.lookup === 'missing') return html`<p role="status">${this.t('improve.request.missing')}</p>`;
    if (resume.lookup === 'ambiguous') return html`<p role="status">${this.t('improve.request.ambiguous')}</p>`;
    if (resume.lookup === 'error') return html`<p role="alert">${this.t('improve.request.error')}</p>`;
    const progress = resume.progress;
    if (!progress || progress.status === 'prepared') return html`<p role="status">${this.t('improve.request.prepared')}</p>`;
    if (progress.status === 'attempted') return html`<p role="status">${this.t('improve.request.uncertain')}</p>`;
    return html`<p role="status">${this.t('improve.request.task', { taskId: progress.task.taskId })}</p>`;
  }

  private improveDecisionAllowed(): boolean {
    return this.activeTab === 'improve'
      && this.version === 'tobe'
      && !historicalReleaseId(this.version)
      && !!this.project
      && !!this.moduleName
      && !this.implementationActive
      && !this.improveReadError
      && !this.improveLoading
      && !this.improveWriting
      && !this.improveCalculating
      && !!this.improveArtifact;
  }

  private improveReceiptBlocksCalculation(): boolean {
    const resume = this.improveRequestResume;
    if (!resume || resume.lookup === 'missing') return false;
    return true;
  }

  private improveCalculateAllowed(): boolean {
    const currentEditable = this.version === 'tobe' || (this.version === 'asis' && this.improveActiveCandidate);
    return this.activeTab === 'improve'
      && currentEditable
      && !historicalReleaseId(this.version)
      && !!this.project
      && !!this.moduleName
      && !this.implementationActive
      && !this.improveReadError
      && !this.improveLoading
      && !this.improveWriting
      && !this.improveCalculating
      && !this.requestBusy
      && !this.changing
      && !this.improveReceiptBlocksCalculation()
      && !!this.improveLoadedBaseRevision.trim()
      && improveDecisionIds(this.improveArtifact).selectedIds.length > 0;
  }

  private sameSuggestionIds(left: readonly string[], right: readonly string[]): boolean {
    if (left.length !== right.length) return false;
    const sortedLeft = [...left].sort();
    const sortedRight = [...right].sort();
    return sortedLeft.every((id, index) => id === sortedRight[index]);
  }

  private onImproveCalculate = (event: Event): Promise<void> | undefined => {
    const detail = (event as CustomEvent<{ project?: number; moduleName?: string; version?: string; selectedIds?: readonly string[] }>).detail;
    let host = event.target as { project?: number; moduleName?: string; version?: string; parentElement?: unknown } | null;
    while (host && (typeof host.moduleName !== 'string' || typeof host.project !== 'number')) {
      host = (host.parentElement ?? null) as typeof host;
    }
    if (!detail || !host || host.project !== this.project || host.moduleName !== this.moduleName || host.version !== this.version) return;
    if (detail.project !== this.project || detail.moduleName !== this.moduleName || detail.version !== this.version) return;
    if (!Array.isArray(detail.selectedIds) || !this.improveCalculateAllowed()) return;
    const displayedBase = this.improveLoadedBaseRevision.trim();
    const origin = { project: this.project, moduleName: this.moduleName, version: this.version };
    const selectedIds = [...detail.selectedIds];
    const attempt = { attemptId: this.improveCalculationAttemptId(), occurredAt: this.improveClock() };
    this.improveCalculating = true;
    this.improveCalculateError = '';
    this.improveCalculateTaskId = '';
    if (!displayedBase) {
      return this.finishImproveCalculation(origin, selectedIds, attempt, displayedBase);
    }
    if (this.version === 'asis') {
      this.pendingImproveCalculation = {
        project: origin.project,
        moduleName: origin.moduleName,
        displayedBase,
        selectedIds,
        attempt,
      };
      window.dispatchEvent(new CustomEvent(NEW_RELEASE_TOBE_UPDATED_EVENT, {
        detail: { project: origin.project, moduleName: origin.moduleName },
      }));
      this.armImproveTransitionTimeout();
      return;
    }
    return this.finishImproveCalculation(origin, selectedIds, attempt, displayedBase);
  };

  private async finishImproveCalculation(
    origin: { project: number; moduleName: string; version: NewReleaseVersion },
    selectedIds: readonly string[],
    attempt: { attemptId: string; occurredAt: string },
    displayedBase: string,
  ): Promise<void> {
    const visible = () => contextStillCurrent(origin, this);
    const stop = async (key: 'improve.calculate.failed' | 'improve.calculate.unchanged' | 'improve.calculate.context') => {
      if (!visible()) return;
      this.improveCalculating = false;
      this.improveCalculateTaskId = '';
      await this.loadModule();
      if (!visible()) return;
      this.improveCalculateError = this.t(key);
    };
    let captured: Awaited<ReturnType<typeof readImproveCalculationContext>>;
    try {
      captured = await this.improveCalculationContextReader(origin.project, origin.moduleName);
    } catch (error) {
      console.error('[newRelease] Improve calculation context could not be read', error);
      await stop('improve.calculate.failed');
      return;
    }
    if (!displayedBase || !captured.ok || captured.context.baseRevision !== displayedBase || !this.sameSuggestionIds(captured.context.selectedIds, selectedIds)) {
      await stop('improve.calculate.context');
      return;
    }
    let current: { ok: boolean };
    try {
      current = await this.improveCalculationRevalidator(captured.context);
    } catch (error) {
      console.error('[newRelease] Improve calculation context could not be revalidated', error);
      await stop('improve.calculate.failed');
      return;
    }
    if (!current.ok) {
      await stop('improve.calculate.context');
      return;
    }
    let active: { changeId?: string | null; activeRevisionId?: string | null } | null;
    try {
      active = await this.improveActiveChangeReader(origin.project, origin.moduleName);
    } catch (error) {
      console.error('[newRelease] Improve calculation change could not be read', error);
      await stop('improve.calculate.failed');
      return;
    }
    const expected = {
      changeId: active?.changeId ?? null,
      revisionId: active?.activeRevisionId ?? null,
    };
    let receipt: ImproveCalculationReceipt;
    try {
      receipt = await this.improveCalculationReceiptPreparer(captured.context, expected, attempt);
    } catch (error) {
      console.error('[newRelease] Improve calculation receipt could not be prepared', error);
      await stop('improve.calculate.failed');
      return;
    }
    if (!receipt.ok || receipt.claimed !== true || receipt.authorizeSend !== true || receipt.progress.status !== 'attempted') {
      console.error('[newRelease] Improve calculation was not authorized', receipt.ok ? receipt.progress.status : receipt.reason);
      await stop('improve.calculate.unchanged');
      return;
    }
    let sent: ImproveCalculationSealed;
    try {
      sent = await this.improveCalculationSender(receipt, {
        ...(this.improveCalculationRunner ? { run: this.improveCalculationRunner } : {}),
        onDisplayed: (task: ImproveCalculationTaskObservation) => {
          if (!visible() || !task) return;
          const taskId = typeof task.PK === 'string' ? task.PK.trim() : '';
          if (!taskId) return;
          this.improveCalculateTaskId = taskId;
        },
      });
    } catch (error) {
      console.error('[newRelease] Improve calculation send failed', error);
      await stop('improve.calculate.failed');
      return;
    }
    if (!sent.ok) {
      console.error('[newRelease] Improve calculation send failed', sent.reason);
      await stop('improve.calculate.failed');
      return;
    }
    if (!visible()) return;
    this.improveCalculating = false;
    this.improveCalculateError = '';
    await this.loadModule();
    if (!visible() || this.activeTab === 'review') return;
    await this.activateTab('review');
  };

  private onImproveIntent = (event: Event): void => {
    const intent = (event as CustomEvent<ImproveDecisionIntent>).detail;
    let host = event.target as { project?: number; moduleName?: string; version?: string; parentElement?: unknown } | null;
    while (host && (typeof host.moduleName !== 'string' || typeof host.project !== 'number')) {
      host = (host.parentElement ?? null) as typeof host;
    }
    if (!intent || !host || host.project !== this.project || host.moduleName !== this.moduleName || host.version !== this.version) return;
    if (!this.improveDecisionAllowed()) return;
    const artifact = this.improveArtifact;
    if (!artifact) return;
    if (artifact.moduleName !== this.moduleName) {
      this.improveWriteError = this.t('improve.error.artifactModule');
      return;
    }
    let action: ImproveHistoryEntry['action'];
    let suggestionId = '';
    if (intent.action === 'selected') {
      const confirmed = improveSelectedIds(artifact);
      const desired = intent.suggestionIds;
      const added = desired.filter(id => !confirmed.includes(id));
      const removed = confirmed.filter(id => !desired.includes(id));
      if (added.length + removed.length !== 1) {
        this.improveWriteError = this.t('improve.error.selectionDelta');
        return;
      }
      action = added.length === 1 ? 'selected' : 'deselected';
      suggestionId = added[0] || removed[0];
    } else if (intent.action === 'dismissed' || intent.action === 'reopened') {
      if (intent.suggestionIds.length !== 1) {
        this.improveWriteError = this.t('improve.error.oneSuggestion');
        return;
      }
      action = intent.action;
      suggestionId = intent.suggestionIds[0];
    } else return;
    if (!artifact.suggestions.some(item => item.id === suggestionId)) {
      this.improveWriteError = this.t('improve.error.missingSuggestion', { id: suggestionId });
      return;
    }
    const actorId = this.improveActorReader().trim();
    if (!actorId) {
      this.improveWriteError = this.t('improve.error.actor');
      return;
    }
    const draftKey = `${this.project}\0${this.moduleName}\0${this.version}\0${action}\0${suggestionId}`;
    if (!this.improveDecisionDraft || this.improveDecisionDraft.key !== draftKey) {
      this.improveDecisionDraft = { key: draftKey, id: this.improveEntryId(), occurredAt: this.improveClock() };
    }
    const draft = this.improveDecisionDraft;
    const token = ++this.improveWriteToken;
    const context = { project: this.project, moduleName: this.moduleName, version: this.version };
    this.improveWriting = true;
    this.improveWriteError = '';
    const current = () => {
      if (token !== this.improveWriteToken) return false;
      if (!contextStillCurrent(context, this) || this.implementationActive || this.improveReadError) {
        this.improveWriting = false;
        return false;
      }
      return true;
    };
    this.improveDecisionFlight = this.finishImproveDecision(context, current, {
      id: draft.id,
      suggestionId,
      action,
      occurredAt: draft.occurredAt,
      actorId,
      revisionRef: '',
      origin: 'human',
    });
  };

  private async finishImproveDecision(
    context: { project: number; moduleName: string; version: NewReleaseVersion },
    current: () => boolean,
    entry: ImproveHistoryEntry,
  ): Promise<void> {
    const fail = (message: string) => {
      if (!current()) return;
      this.improveWriting = false;
      this.improveWriteError = message;
    };
    let revisionRef = '';
    try {
      revisionRef = (await this.improveReleaseReader(context.project, context.moduleName)).trim();
    } catch (error) {
      fail(error instanceof Error ? error.message : String(error));
      return;
    }
    if (!current()) return;
    if (!revisionRef) {
      fail(this.t('improve.error.base'));
      return;
    }
    const recorded: ImproveHistoryEntry = { ...entry, revisionRef };
    let written: { applied: boolean; reason?: string } | null = null;
    try {
      written = await this.improveDecisionWriter(context.project, context.moduleName, recorded);
    } catch (error) {
      if (!current()) return;
      try {
        const stored = await this.improveStoreReader(context.project, context.moduleName);
        if (!current()) return;
        if (this.improveHistoryConfirms(stored, recorded)) {
          this.acceptImproveDecision(stored);
          return;
        }
      } catch { /* the readback failed; the write error stands */ }
      fail(error instanceof Error ? error.message : String(error));
      return;
    }
    if (!current()) return;
    let stored: ImproveArtifact;
    try {
      stored = await this.improveStoreReader(context.project, context.moduleName);
    } catch (error) {
      fail(error instanceof Error ? error.message : String(error));
      return;
    }
    if (!current()) return;
    if (this.improveHistoryConfirms(stored, recorded)) {
      this.acceptImproveDecision(stored);
      return;
    }
    const sameId = stored.history.some(item => item.id === recorded.id);
    if (!written.applied && !sameId) {
      fail(written.reason || this.t('improve.error.notRecorded'));
      return;
    }
    fail(this.t('improve.error.readback'));
  }

  private improveHistoryConfirms(stored: ImproveArtifact, recorded: ImproveHistoryEntry): boolean {
    return stored.history.some(item =>
      item.id === recorded.id
      && item.action === recorded.action
      && item.suggestionId === recorded.suggestionId
      && item.actorId === recorded.actorId
      && item.revisionRef === recorded.revisionRef);
  }

  private acceptImproveDecision(stored: ImproveArtifact): void {
    this.improveArtifact = stored;
    this.improveWriting = false;
    this.improveWriteError = '';
    this.improveDecisionDraft = null;
  }

  private async resumePendingEdit(context: NewReleaseContext, token: number) {
    const pending = this.pendingEdit;
    if (!pending) return;
    if (pending.project !== context.project || pending.moduleName !== context.moduleName || pending.tab !== this.activeTab) { this.pendingEdit = undefined; return; }
    await this.updateComplete;
    const editor = this.activeEditor() as (HTMLElement & { updateComplete?: Promise<boolean> }) | null;
    await editor?.updateComplete;
    if (token !== this.loadToken || !contextStillCurrent(context, this) || this.activeTab !== pending.tab || this.pendingEdit !== pending) return;
    this.pendingEdit = undefined;
    if (pending.tab === 'general' && pending.id === NEW_RELEASE_GENERAL_INDICATORS_EDIT_ID) {
      (editor as (HTMLElement & { openIndicatorsForEdit?: () => void }) | null)?.openIndicatorsForEdit?.();
      return;
    }
    this.tabPresentation?.select(pending.id);
  }

  private onContextChange = (event: Event) => {
    const context = (event as CustomEvent<NewReleaseContext>).detail;
    if (!context?.project || !context.moduleName) return;
    if (this.pendingEdit && (context.project !== this.pendingEdit.project || context.moduleName !== this.pendingEdit.moduleName || context.version !== 'tobe')) this.pendingEdit = undefined;
    if (this.pendingImproveCalculation) {
      const pending = this.pendingImproveCalculation;
      const sameModule = context.project === pending.project && context.moduleName === pending.moduleName;
      if (!sameModule) this.cancelImproveTransition();
      else if (context.version !== 'tobe') this.failImproveTransition('improve.calculate.context');
    }
    const projectChanged = context.project !== this.project;
    const moduleChanged = context.moduleName !== this.moduleName;
    if (projectChanged || moduleChanged) {
      this.pendingToken += 1;
      this.pendingRetryToken += 1;
      this.pendingRetryBusy = false;
      this.pendingRetryFailed = false;
      this.pendingView = null;
    }
    this.project = context.project;
    this.moduleName = context.moduleName;
    this.version = context.version;
    this.tabPresentation = undefined;
    this.tabDetail = false;
    this.expectedChangeId = null;
    this.expectedRevisionId = null;
    this.mutationError = '';
    this.requestReady = false;
    this.requestTask = null;
    this.changing = this.pendingMutations > 0;
    if (projectChanged) void this.loadLanguage();
    void this.loadModule();
  };

  private onNavigate = (event: Event) => {
    const tab = (event as CustomEvent<{ tab?: NewReleaseTab }>).detail?.tab;
    if (tab && TABS.includes(tab)) void this.activateTab(tab);
  };

  private async activateTab(tab: NewReleaseTab, focus = false) {
    if (this.requestBusy && !this.requestTimedOut) return;
    if (tab !== this.activeTab) await this.refreshImplementationLock();
    if (tab !== this.activeTab && !this.canLeaveTab()) return;
    if (tab !== this.activeTab) {
      this.requestHandoffNotice = null;
      this.pendingEdit = undefined;
      if (!this.requestBusy) {
        this.requestResult = '';
        this.requestFileStates = [];
        this.requestAssumptions = [];
        this.requestError = '';
        this.requestFeedbackTab = null;
      }
    }
    const previous = this.activeEditor();
    if (previous && tab !== this.activeTab) { previous.mode = 'view'; previous.dirty = false; }
    this.activeTab = tab;
    if (tab === 'integration') void this.refreshIntegrationFit();
    if (tab === 'improve') void this.refreshImprove();
    if (tab === 'pending') void this.refreshPending();
    this.tabDetail = false;
    this.tabPresentation = undefined;
    this.textSearch = '';
    this.textFilter = '';
    this.graphZoom = 1;
    if (tab === 'review' && this.version === 'asis') {
      const context = { project: this.project, moduleName: this.moduleName, version: this.version };
      try {
        const candidate = await readActiveL4Change(context.project, context.moduleName);
        if (candidate && this.activeTab === 'review' && contextStillCurrent(context, this)) {
          window.dispatchEvent(new CustomEvent(NEW_RELEASE_TOBE_UPDATED_EVENT, { detail: { ...context, version: 'tobe' } }));
        }
      } catch (error) {
        if (this.activeTab === 'review' && contextStillCurrent(context, this)) this.mutationError = this.revisionError(error);
      }
    }
    if (!focus) return;
    await this.updateComplete;
    this.querySelector<HTMLButtonElement>(`#nr-tab-${tab}`)?.focus();
  }

  private tabPresentation?: NewReleaseTabPresentation;

  private editSnapshots = new WeakMap<HTMLElement, unknown>();

  private refreshControls = () => { queueMicrotask(() => {
    const editor = this.activeEditor();
    if (editor?.mode === 'edit' && !editor.dirty && editor.getDraft) this.editSnapshots.set(editor, structuredClone(editor.getDraft()));
    if (editor?.mode !== 'edit' && editor) this.editSnapshots.delete(editor);
    this.requestUpdate();
  }); };

  // Tabs can announce detail navigation without coupling their models to the container.
  private onPresentationRequest = (event: Event) => {
    const detail = (event as CustomEvent<import('/_102035_/l2/newRelease/editContract.js').NewReleasePresentationRequest>).detail;
    this.presentation = detail.mode;
  };
  private onEditRequested = (event: Event) => {
    if (this.implementationActive) return;
    const source = event.target as HTMLElement & { project?: number; moduleName?: string; version?: NewReleaseVersion };
    const id = (event as CustomEvent<NewReleaseEditRequest>).detail?.id;
    if (!id || this.version !== 'asis' || source.project !== this.project || source.moduleName !== this.moduleName || source.version !== 'asis') return;
    this.pendingEdit = { project: this.project, moduleName: this.moduleName, tab: this.activeTab, id };
    window.dispatchEvent(new CustomEvent(NEW_RELEASE_TOBE_UPDATED_EVENT, { detail: { project: this.project, moduleName: this.moduleName } }));
  };
  private onViewState = (event: Event) => {
    this.tabPresentation = (event as CustomEvent<NewReleaseTabPresentation>).detail;
    this.tabDetail = !!this.tabPresentation?.detail;
  };

  private activeEditor() {
    return this.querySelector<HTMLElement & { mode?: string; dirty?: boolean; getDraft?: () => unknown }>(
      `.nr-index__revision-content new-release--widgets--${this.activeTab}-102035`,
    );
  }

  private beforeDiscard = (event: Event) => { if (!this.canLeaveTab()) event.preventDefault(); };

  private canLeaveTab(): boolean {
    const editor = this.activeEditor();
    if (!editor || editor.mode !== 'edit' || !editor.dirty) return true;
    if (editor.getDraft && this.editSnapshots.has(editor) && !hasDraftChanges(this.editSnapshots.get(editor), editor.getDraft())) return true;
    return window.confirm(this.t('common.discardChanges'));
  }

  private openChangeRequest = async (event?: Event) => {
    if (this.improveCalculating) return;
    const text = (event as CustomEvent<{ text?: string }> | undefined)?.detail?.text;
    if (this.implementationActive || historicalReleaseId(this.version)) {
      if (text?.trim()) this.requestHandoffNotice = this.implementationActive
        ? 'request.suggestedImplementationActive' : 'request.suggestedHistorical';
      return;
    }
    this.requestHandoffNotice = null;
    if (!this.requestText.trim()) this.requestText = text || this.t('common.requestTemplate', { tab: this.t(`tab.${this.activeTab}`) });
    this.presentation = 'prompt';
    await this.updateComplete;
    const panel = this.querySelector<HTMLDetailsElement>('.nr-index__request');
    if (panel) panel.open = true;
    this.querySelector<HTMLTextAreaElement>('#nr-change-request')?.focus();
    panel?.scrollIntoView({ block: 'nearest' });
  };

  private treeNodes(): TextTreeNode[] {
    if (this.tabPresentation) return this.tabPresentation.nodes;
    return (this.data?.artifacts.all ?? [])
      .filter(artifact => tabForArtifactPath(artifact.path) === this.activeTab)
      .map(artifact => textTree(artifact.path, artifact.value));
  }

  private renderTreeNode(node: TextTreeNode, depth = 0): unknown {
    const dot = node.changed ? html`<span class="nr-item__changed" role="img" aria-label=${this.t('tobe.itemChanged')} title=${this.t('tobe.itemChanged')}></span>` : nothing;
    if (!node.children.length && !(depth === 0 && this.tabPresentation && node.value)) return html`<li>${this.tabPresentation && (depth > 0 || node.value) ? html`<button class="nr-common__tree-select" type="button" @click=${() => { this.tabPresentation?.select(node.id); }}><span class="nr-common__tree-name">${node.label}</span>${dot}${node.suffix ? html`<span class="nr-common__tree-suffix">${node.suffix}</span>` : nothing}</button>` : html`<strong>${node.label}</strong>`}${node.value ? html`<span>${node.value}</span>` : nothing}</li>`;
    return html`<li><details ?open=${!!this.textSearch}><summary>${node.label}${dot}</summary><ul>${this.tabPresentation && node.value ? html`<li><button class="nr-common__tree-select" type="button" @click=${() => { this.tabPresentation?.select(node.id); }}>${this.t('common.details')}</button></li>` : nothing}${node.children.map(child => this.renderTreeNode(child, depth + 1))}</ul></details></li>`;
  }

  private closeHintsOnScroll = () => {
    this.querySelectorAll<HTMLDetailsElement>('details.nr-common__hint[open]').forEach(hint => { hint.open = false; });
    this.querySelectorAll<HTMLElement>('[popover][data-nr-hint]:popover-open').forEach(hint => hint.hidePopover());
  };

  private dedicatedPanel(tab: NewReleaseTab = this.activeTab) {
    return tab === 'general' || tab === 'improve' || tab === 'pending' || tab === 'review';
  }

  /**
   * IndexedDB can still say "in progress" after the task ended. A closed cache row is enough.
   * An open row is checked with the server when the user and `messageid_created` exist.
   * A failed check, or no identity to check with, stays `unknown`.
   */
  private async pendingTaskState(taskId: string): Promise<PendingTaskState> {
    let task: TaskData | null | undefined;
    try {
      task = await this.pendingTaskReader(taskId);
    } catch (error) {
      console.error('[newRelease] pending task cache could not be read', pendingConsoleDetail(this.moduleName, error));
      return 'unknown';
    }
    if (task && PENDING_ENDED_STATUS.has(task.status)) return 'ended';
    const messageId = typeof task?.messageid_created === 'string' ? task.messageid_created.trim() : '';
    const userId = this.pendingUserId();
    if (!messageId || !userId) return 'unknown';
    try {
      const result = await this.pendingTaskUpdater({ userId, taskId, messageId });
      const fresh = result.success ? result.response?.task : null;
      if (!fresh || fresh.PK.replace(/^task(?:\/#?|#)/u, '') !== taskId) return 'unknown';
      return PENDING_ENDED_STATUS.has(fresh.status) ? 'ended' : 'running';
    } catch (error) {
      console.error('[newRelease] pending task status could not be checked', pendingConsoleDetail(this.moduleName, error));
      return 'unknown';
    }
  }

  private async refreshPending() {
    const token = ++this.pendingToken;
    const project = this.project;
    const moduleName = this.moduleName;
    if (!project || !moduleName) {
      this.pendingView = null;
      return;
    }
    const logs = {} as Record<ModuleLogLayer, PendingLogSource>;
    await Promise.all(PENDING_LAYERS.map(async layer => {
      try {
        const log = await this.pendingLogReader(project, moduleName, layer);
        logs[layer] = log ? { status: 'ok', log } : { status: 'absent' };
      } catch (error) {
        console.error('[newRelease] pending log could not be read', pendingConsoleDetail(moduleName, error, layer));
        logs[layer] = { status: 'unreadable', path: displayPath(moduleLogFile(project, moduleName, layer)) };
      }
    }));
    const taskIds = new Set<string>();
    for (const source of Object.values(logs)) {
      if (source.status === 'ok') for (const run of source.log.running) if (run.taskId) taskIds.add(run.taskId);
    }
    const tasks: Record<string, PendingTaskState> = {};
    await Promise.all([...taskIds].map(async taskId => {
      tasks[taskId] = await this.pendingTaskState(taskId);
    }));
    if (token !== this.pendingToken || this.project !== project || this.moduleName !== moduleName) return;
    this.pendingView = presentPending({ logs, tasks });
  }

  /** Generation, an open implementation or request, and a historical release. The in-flight flag is separate. */
  private pendingRetryBlocked(): boolean {
    return !!this.pendingView?.generating
      || this.implementationActive
      || this.requestBusy
      || !!historicalReleaseId(this.version);
  }

  private onPendingRetry = (event: Event) => {
    const detail = (event as CustomEvent<PendingRetryIntent>).detail;
    void this.sendPendingRetry(detail);
  };

  /**
   * Re-check the stored command with s3a, resolve this module's room, then resend once.
   * A module change while the room is resolving drops the send and leaves the new module alone.
   */
  private async sendPendingRetry(intent: PendingRetryIntent | undefined) {
    if (!intent || this.pendingRetryBusy || this.pendingRetryBlocked()) return;
    const project = this.project;
    const moduleName = this.moduleName;
    const retryToken = this.pendingRetryToken;
    const payload = pendingRetryPayload(intent.command, intent.agent, moduleName);
    if (payload === null || !isPendingChainAgent(intent.agent)) return;
    this.pendingRetryBusy = true;
    this.pendingRetryFailed = false;
    try {
      const room = await this.moduleThread(project, moduleName);
      if (!this.pendingRetryStillHere(project, moduleName, retryToken)) return;
      const confirmed = pendingRetryPayload(intent.command, intent.agent, moduleName);
      if (confirmed === null || this.pendingRetryBlocked()) return;
      await this.pendingRetryRunner(intent.agent, confirmed, () => {}, {
        thread: async () => room,
        project,
      });
      if (!this.pendingRetryStillHere(project, moduleName, retryToken)) return;
      await this.refreshPending();
    } catch (error) {
      console.error('[newRelease] pending retry failed', pendingConsoleDetail(moduleName, error));
      if (this.pendingRetryStillHere(project, moduleName, retryToken)) this.pendingRetryFailed = true;
    } finally {
      if (this.pendingRetryToken === retryToken) this.pendingRetryBusy = false;
    }
  }

  private pendingRetryStillHere(project: number, moduleName: string, retryToken: number): boolean {
    return this.pendingRetryToken === retryToken && this.project === project && this.moduleName === moduleName;
  }

  private renderCommonControls() {
    if (this.dedicatedPanel()) return nothing;
    const editing = this.activeEditor()?.mode === 'edit';
    const nested = this.tabDetail || editing;
    return html`<div class="nr-common__toolbar">
      ${nested || this.tabPresentation?.canBack ? html`<button type="button" @click=${() => {
        if (this.tabPresentation) { this.tabPresentation.back(); return; }
        if (!this.canLeaveTab()) return;
        const editor = this.activeEditor();
        if (editor?.mode === 'edit') { editor.mode = 'view'; editor.dirty = false; }
        editor?.dispatchEvent(new CustomEvent('nr-back'));
        this.tabDetail = false;
      }}>${this.t('common.back')}</button>` : nothing}
      ${!nested ? html`<div role="group" aria-label=${this.t('common.presentation')}>
        ${(this.implementationActive || !!this.data?.confirmedRound ? ['graph', 'text'] as const : ['graph', 'text', 'prompt'] as const).map(view => html`<button type="button" aria-pressed=${this.presentation === view ? 'true' : 'false'} @click=${() => { this.presentation = view; }}>${this.t(`common.${view}`)}</button>`)}
      </div>` : nothing}
      ${this.presentation === 'graph' && !nested ? html`<div role="group" aria-label=${this.t('common.zoom')}>
        <button type="button" aria-label=${this.t('common.zoomOut')} ?disabled=${this.graphZoom <= .5} @click=${() => { this.graphZoom = Math.max(.5, this.graphZoom - .1); }}>−</button>
        <button type="button" aria-label=${this.t('common.zoomReset')} @click=${() => { this.graphZoom = 1; }}>${Math.round(this.graphZoom * 100)}%</button>
        <button type="button" aria-label=${this.t('common.zoomIn')} ?disabled=${this.graphZoom >= 2} @click=${() => { this.graphZoom = Math.min(2, this.graphZoom + .1); }}>+</button>
      </div>` : nothing}
      <details class="nr-common__hint"><summary aria-label=${this.t('common.help')}>?</summary><p>${this.t('common.hint')}</p></details>
    </div>`;
  }

  private renderTextTree() {
    const roots = this.treeNodes();
    const filters = this.tabPresentation?.filters;
    const selected = filters?.find(filter => filter.id === this.textFilter);
    const nodes = filterTextTree(selected ? roots.filter(root => selected.rootIds.includes(root.id)) : roots, this.textSearch, filters ? '' : this.textFilter);
    return html`<section class="nr-common__text">
      <label>${this.t('common.search')}<input type="search" .value=${this.textSearch} @input=${(event: Event) => { this.textSearch = (event.target as HTMLInputElement).value; }}></label>
      <label>${this.t('common.filter')}<select .value=${this.textFilter} @change=${(event: Event) => { this.textFilter = (event.target as HTMLSelectElement).value; }}><option value="">${this.t('common.all')}</option>${(filters || roots).map(root => html`<option value=${root.id}>${root.label}</option>`)}</select></label>
      ${nodes.length ? html`<ul>${nodes.map(node => this.renderTreeNode(node))}</ul>` : html`<p role="status">${this.t('common.noResults')}</p>`}
    </section>`;
  }

  private onTabKeydown = (event: KeyboardEvent) => {
    const current = TABS.indexOf(this.activeTab);
    let next = current;
    if (event.key === 'ArrowRight') next = (current + 1) % TABS.length;
    else if (event.key === 'ArrowLeft') next = (current + TABS.length - 1) % TABS.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = TABS.length - 1;
    else return;
    event.preventDefault();
    void this.activateTab(TABS[next], true);
  };

  private onTobeUpdated = (event: Event) => {
    const detail = (event as CustomEvent<{ project?: number; moduleName?: string; version?: NewReleaseVersion }>).detail;
    if (detail?.project !== this.project) return;
    if (detail.moduleName !== this.moduleName) {
      if (this.integrationFit) void this.refreshIntegrationFit();
      return;
    }
    // The context owner will announce the selected version after refreshing its choices.
    if (detail.version === 'tobe' && this.version === 'asis') return;
    if ((this.pendingEdit || this.pendingImproveCalculation) && this.version === 'asis') return;
    this.scheduleOverlayReload();
  };

  private setImplementationActive(active: boolean) {
    if (active) {
      const editor = this.activeEditor();
      if (editor?.mode === 'edit') {
        editor.mode = 'view';
        editor.dirty = false;
        this.activeTab = 'review';
        this.tabDetail = false;
        this.tabPresentation = undefined;
      }
      if (this.presentation === 'prompt') this.presentation = 'graph';
      this.pendingEdit = undefined;
    }
    this.implementationActive = active;
  }

  private async refreshImplementationLock() {
    const project = this.project;
    const moduleName = this.moduleName;
    const token = ++this.implementationLockToken;
    if (!project || !moduleName) { this.setImplementationActive(false); return; }
    try {
      const active = !!await this.implementationReader(project, moduleName);
      if (token === this.implementationLockToken && project === this.project && moduleName === this.moduleName) this.setImplementationActive(active);
    } catch (error) {
      if (token === this.implementationLockToken && project === this.project && moduleName === this.moduleName) {
        this.setImplementationActive(true);
        this.mutationError = this.revisionError(error);
      }
    }
  }

  private onImplementationState = (event: Event) => {
    const detail = (event as CustomEvent<{ project?: number; moduleName?: string; active?: boolean }>).detail;
    if (detail?.project !== this.project || detail.moduleName !== this.moduleName) return;
    if (detail.active) { ++this.implementationLockToken; this.setImplementationActive(true); }
    else void this.refreshImplementationLock();
  };

  private scheduleOverlayReload() {
    if (this.validationTimer) window.clearTimeout(this.validationTimer);
    this.validationTimer = window.setTimeout(() => {
      this.validationTimer = undefined;
      void this.loadModule();
    }, 180);
  }

  private onArtifactChanged = (event: Event) => {
    const detail = (event as CustomEvent<NewReleaseChangedDetail>).detail;
    if (this.implementationActive) {
      event.preventDefault();
      detail?.complete?.(new Error(this.t('request.applicationActive')));
      this.mutationError = this.t('request.applicationActive');
      return;
    }
    if (historicalReleaseId(this.version)) {
      event.preventDefault();
      detail?.complete?.(new Error(this.t('review.snapshot.readOnly')));
      return;
    }
    const source = event.target as HTMLElement & { project?: number; moduleName?: string; version?: NewReleaseVersion };
    if (!detail?.path
      || source.project !== this.project || source.moduleName !== this.moduleName || source.version !== this.version) return;
    event.preventDefault();
    const project = this.project;
    const moduleName = this.moduleName;
    const version = this.version;
    const moduleKey = `${project}/${moduleName}`;
    const initialChange = this.expectedChangeId;
    const initialRevision = this.expectedRevisionId;
    this.requestDrafts.remember(this.requestKey, this.requestText, this.savedRequest);
    this.pendingMutations += 1;
    this.changing = true;
    this.mutationError = '';
    this.mutationQueue = this.mutationQueue.then(async () => {
      try {
        if (!contextStillCurrent({ project, moduleName, version }, this)) { detail.complete?.(new Error(this.t('request.conflict'))); return; }
        if (detail.languageOnly && detail.path === 'module.defs.ts' && this.data?.module) {
          const value = detail.value as Ns5ModuleArtifact;
          const before = this.data.module;
          const normalized = { ...before, productLanguages: value.productLanguages, defaultLanguage: value.defaultLanguage };
          if (JSON.stringify(normalized) !== JSON.stringify(value)) throw new Error(this.t('general.languagesInvalid'));
          const revisionId = await applyDirectLanguages(project, moduleName, value, {
            changeId: this.changeByModule.has(moduleKey) ? this.changeByModule.get(moduleKey)! : initialChange,
            revisionId: this.revisionByModule.has(moduleKey) ? this.revisionByModule.get(moduleKey)! : initialRevision,
          }, key => { this.mutationError = this.t(key); });
          this.revisionByModule.set(moduleKey, revisionId);
          if (!contextStillCurrent({ project, moduleName, version }, this)) { detail.complete?.(new Error(this.t('request.conflict'))); return; }
          const refreshed = await readNs5Module(project, moduleName, version);
          const languagePending = await hasPendingLanguages(project, moduleName);
          if (!contextStillCurrent({ project, moduleName, version }, this)) { detail.complete?.(new Error(this.t('request.conflict'))); return; }
          this.expectedRevisionId = revisionId;
          this.data = refreshed;
          this.languagePending = languagePending;
          detail.complete?.();
          return;
        }
        const manifest = await saveTobeArtifact(project, moduleName, detail.path, detail.value, {
          jsonPath: detail.jsonPath,
          expectedChangeId: this.changeByModule.has(moduleKey) ? this.changeByModule.get(moduleKey)! : initialChange,
          expectedRevisionId: this.revisionByModule.has(moduleKey) ? this.revisionByModule.get(moduleKey)! : initialRevision,
        });
        if (manifest.changeId && manifest.revisionId) {
          const bound = await bindStructuredEditsRequest(project, moduleName, manifest.changeId, manifest.revisionId,
            this.t('request.structuredEdits'));
          manifest.revisionId = bound.revisionId;
          if (this.project === project && this.moduleName === moduleName) {
            const draft = this.requestText;
            const dirty = draft !== this.savedRequest;
            this.savedRequest = bound.text;
            if (!dirty) this.requestText = bound.text;
            else this.requestDrafts.remember(ChangeRequestDrafts.key(project, moduleName, bound.changeId), draft, bound.text);
          }
        }
        detail.complete?.();
        if (initialChange === null && manifest.changeId) {
          this.requestDrafts.move(
            ChangeRequestDrafts.key(project, moduleName, null),
            ChangeRequestDrafts.key(project, moduleName, manifest.changeId),
          );
        }
        this.changeByModule.set(moduleKey, manifest.changeId ?? null);
        this.revisionByModule.set(moduleKey, manifest.revisionId ?? null);
        if (this.project === project && this.moduleName === moduleName) {
          this.expectedChangeId = manifest.changeId ?? null;
          this.expectedRevisionId = manifest.revisionId ?? null;
          this.version = 'tobe';
          this.scheduleOverlayReload();
        }
      } catch (error) {
        detail.complete?.(new Error(this.revisionError(error)));
        if (this.project === project && this.moduleName === moduleName) {
          this.mutationError = this.revisionError(error);
          if (detail.path === 'module.defs.ts') {
            const active = await readActiveL4Change(project, moduleName);
            this.expectedRevisionId = active?.activeRevisionId ?? null;
            this.revisionByModule.set(moduleKey, this.expectedRevisionId);
            this.languagePending = await hasPendingLanguages(project, moduleName);
          }
        }
      } finally {
        this.pendingMutations -= 1;
        this.changing = this.pendingMutations > 0;
      }
    });
  };

  private canSubmitRequest(): boolean {
    if (this.implementationActive) return false;
    const text = this.requestText.trim();
    return !!text && (this.requestReady || text !== this.savedRequest.trim() || this.requestNeedsRetry);
  }

  private startRequestProgress(context: NewReleaseContext) {
    this.requestTimedOut = false;
    this.requestElapsedSeconds = 0;
    this.requestStartedAt = Date.now();
    this.requestProgressTimer = window.setInterval(() => {
      this.requestElapsedSeconds = Math.min(600, Math.floor((Date.now() - this.requestStartedAt) / 1000));
    }, 1000);
    this.requestTimeoutTimer = window.setTimeout(() => {
      this.requestTimedOut = true;
      this.requestElapsedSeconds = 600;
      if (this.requestProgressTimer !== undefined) window.clearInterval(this.requestProgressTimer);
      this.requestProgressTimer = undefined;
      if (contextStillCurrent(context, this)) this.requestError = this.t('request.timedOut');
    }, REQUEST_TIMEOUT_MS);
  }

  private stopRequestProgress() {
    if (this.requestProgressTimer !== undefined) window.clearInterval(this.requestProgressTimer);
    if (this.requestTimeoutTimer !== undefined) window.clearTimeout(this.requestTimeoutTimer);
    this.requestProgressTimer = undefined;
    this.requestTimeoutTimer = undefined;
    this.requestTimedOut = false;
    this.requestElapsedSeconds = 0;
  }

  private async saveRequest() {
    if (this.implementationActive || this.requestBusy || this.changing || this.improveCalculating || !this.canSubmitRequest()) return;
    const context = { project: this.project, moduleName: this.moduleName, version: this.version };
    this.requestFeedbackTab = this.activeTab;
    const text = this.requestText.trim();
    const expectedChange = this.expectedChangeId;
    const expectedRevision = this.expectedRevisionId;
    this.requestBusy = true;
    this.startRequestProgress(context);
    this.requestError = '';
    this.requestResult = '';
    this.requestFileStates = [];
    this.requestAssumptions = [];
    this.requestNeedsRetry = false;
    this.requestReady = false;
    this.requestTask = null;
    this.requestCopyFeedback = '';
    try {
      const active = context.version === 'asis' ? await readActiveL4Change(context.project, context.moduleName) : null;
      if (!contextStillCurrent(context, this)) return;
      const saved = await saveChangeRequest(context.project, context.moduleName, text,
        active ? active.changeId : expectedChange, active ? active.activeRevisionId : expectedRevision);
      if (!contextStillCurrent(context, this)) return;
      this.expectedChangeId = saved.changeId;
      this.expectedRevisionId = saved.revisionId;
      this.changeByModule.set(`${context.project}/${context.moduleName}`, saved.changeId);
      this.revisionByModule.set(`${context.project}/${context.moduleName}`, saved.revisionId);
      this.savedRequest = text;
      const outcome = await runNewReleaseRequest(context.moduleName, text, task => {
        if (contextStillCurrent(context, this)) this.requestResult = this.t('request.running');
      }, { project: context.project });
      if (!contextStillCurrent(context, this)) return;
      this.requestError = '';
      const summary = summarizeNewReleaseRequest(outcome.results, outcome.task.status);
      await this.rememberRequestTask(outcome.task, context);
      if (!contextStillCurrent(context, this)) return;
      this.requestResult = summary.summary || this.t(summary.key, summary.values);
      this.requestFileStates = summary.fileStates ?? [];
      this.requestAssumptions = summary.assumptions ?? [];
      this.requestNeedsRetry = summary.retry;
      if (summary.key === 'request.question') this.requestText = '';
      if (outcome.task.status === 'failed') return;
      const written = outcome.results.some(result => { try { return JSON.parse(result).written === true; } catch { return false; } });
      if (written) {
        const revision = await sealL4Revision(context.project, context.moduleName, saved.revisionId, text);
        this.expectedRevisionId = revision.revisionId;
        this.revisionByModule.set(`${context.project}/${context.moduleName}`, revision.revisionId);
      }
      if (!summary.retry) this.requestText = '';
      this.requestDrafts.forget(this.requestKey);
      this.version = 'tobe';
      window.dispatchEvent(new CustomEvent(NEW_RELEASE_TOBE_UPDATED_EVENT, { detail: { project: context.project, moduleName: context.moduleName } }));
      await this.loadModule();
      if (!summary.retry && context.project === this.project && context.moduleName === this.moduleName) {
        this.requestText = '';
        this.requestReady = true;
        this.requestDrafts.forget(this.requestKey);
      }
    } catch (error) {
      if (contextStillCurrent(context, this)) {
        if (!this.requestNeedsRetry) {
          this.requestResult = '';
          this.requestFileStates = [];
          this.requestAssumptions = [];
        }
        this.requestNeedsRetry = true;
        this.requestError = this.revisionError(error);
      }
    } finally {
      this.stopRequestProgress();
      this.requestBusy = false;
    }
  }

  private async rememberRequestTask(task: TaskData, context: NewReleaseContext,
    storeTask: (snapshot: TaskData) => Promise<void> = addOrUpdateTask): Promise<void> {
    await storeTask(task);
    if (!contextStillCurrent(context, this)) return;
    this.requestTask = {
      id: task.PK,
      threadId: (task.messageid_created || '').split('/')[0] || '',
      messageId: task.messageid_created || '',
      cost: newReleaseTaskCost(task),
      snapshot: task,
    };
  }

  private async retryLanguages() {
    if (this.implementationActive || !this.data?.module || this.changing || this.requestBusy || this.activeEditor()?.dirty || historicalReleaseId(this.version)) return;
    this.changing = true;
    try {
      await applyDirectLanguages(this.project, this.moduleName, this.data.module,
        { changeId: this.expectedChangeId, revisionId: this.expectedRevisionId }, key => { this.mutationError = this.t(key); });
      await this.loadModule();
    } catch (error) {
      this.mutationError = this.revisionError(error);
      const active = await readActiveL4Change(this.project, this.moduleName);
      this.expectedRevisionId = active?.activeRevisionId ?? null;
      this.revisionByModule.set(`${this.project}/${this.moduleName}`, this.expectedRevisionId);
    } finally { this.changing = false; }
  }

  private async reuseHistory() {
    if (this.implementationActive || !historicalReleaseId(this.version) || this.changing) return;
    const context = { project: this.project, moduleName: this.moduleName, version: this.version };
    this.changing = true;
    this.mutationError = '';
    try {
      try {
        await reuseHistoricalRelease(context.project, context.moduleName, context.version);
      } catch (error) {
        if (!(error instanceof Error) || !error.message.includes('Discard the active candidate')
          || !contextStillCurrent(context, this) || !window.confirm(this.t('request.replaceCandidateConfirm'))) throw error;
        await discardTobe(context.project, context.moduleName, undefined, false);
        if (!contextStillCurrent(context, this)) return;
        await reuseHistoricalRelease(context.project, context.moduleName, context.version);
      }
      if (!contextStillCurrent(context, this)) return;
      this.version = 'tobe';
      window.dispatchEvent(new CustomEvent(NEW_RELEASE_TOBE_UPDATED_EVENT, { detail: { project: context.project, moduleName: context.moduleName } }));
      await this.loadModule();
    } catch (error) {
      if (this.project === context.project && this.moduleName === context.moduleName) this.mutationError = this.revisionError(error);
    } finally {
      this.changing = this.pendingMutations > 0;
    }
  }

  private tabIcon(tab: NewReleaseTab) {
    const common = (content: unknown) => svg`
      <svg viewBox="0 0 24 24" aria-hidden="true">${content}</svg>
    `;
    switch (tab) {
      case 'general': return common(svg`<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/>`);
      case 'journeys': return common(svg`<circle cx="6" cy="17" r="2.5"/><circle cx="18" cy="7" r="2.5"/><path d="M8.5 16c4.5 0 2.5-8 7-8"/>`);
      case 'ontology': return common(svg`<circle cx="12" cy="5" r="3"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="18" r="3"/><path d="M10.7 7.7 7.4 15M13.3 7.7l3.3 7.3M9 18h6"/>`);
      case 'access': return common(svg`<path d="M12 3 20 6v5c0 5-3.2 8.5-8 10-4.8-1.5-8-5-8-10V6Z"/><path d="m8.5 12 2.2 2.2 4.8-5"/>`);
      case 'rules': return common(svg`<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>`);
      case 'workflows': return common(svg`<circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="12" cy="18" r="2.5"/><path d="M8.5 6h7M7.5 8l3.5 7.5M16.5 8 13 15.5"/>`);
      case 'integration': return common(svg`<path d="M9 8 6.5 5.5a3.5 3.5 0 0 0-5 5L5 14a3.5 3.5 0 0 0 5 0l1-1M15 16l2.5 2.5a3.5 3.5 0 0 0 5-5L19 10a3.5 3.5 0 0 0-5 0l-1 1M8 12h8"/>`);
      case 'improve': return common(svg`<path d="M12 3.5 13.8 8l4.7.4-3.6 3 1.1 4.6L12 13.6 8 16l1.1-4.6-3.6-3L10.2 8Z"/>`);
      case 'pending': return common(svg`<path d="M8 4.5h8M9 4.5V3.8A1.8 1.8 0 0 1 10.8 2h2.4A1.8 1.8 0 0 1 15 3.8v.7"/><rect x="5" y="4.5" width="14" height="16" rx="2"/><path d="M8.5 11.5h7M8.5 15.5h4.5"/>`);
      case 'review': return common(svg`<path d="M7 5h13M7 12h13M7 19h9"/><circle cx="4" cy="5" r="1.4"/><circle cx="4" cy="12" r="1.4"/><circle cx="4" cy="19" r="1.4"/>`);
    }
  }

  private renderTabs() {
    return html`
      <nav class="nr-index__tabs" role="tablist" aria-label=${this.t('a11y.tabs')} @keydown=${this.onTabKeydown}>
        ${TABS.map(tab => {
          const label = this.t(`tab.${tab}`);
          const needsAttention = tab === 'integration' && integrationFitNeedsAttention(
            this.integrationFit?.rows ?? [], this.integrationFit?.report.plugins,
          );
          return html`
            <button
              id=${`nr-tab-${tab}`}
              type="button"
              role="tab"
              class=${this.activeTab === tab ? 'is-active' : ''}
              aria-label=${needsAttention ? `${label}, ${this.t('integration.fit.needsAdjust')}` : label}
              title=${label}
              aria-selected=${this.activeTab === tab ? 'true' : 'false'}
              aria-controls=${`nr-panel-${tab}`}
              tabindex=${this.activeTab === tab ? '0' : '-1'}
              @click=${() => void this.activateTab(tab)}
            ><span class="nr-tab__icon">${this.tabIcon(tab)}${this.tabHasTobe(tab) ? html`<i class="nr-tab__source" title=${this.t('tobe.tabSource')}></i>` : nothing}${changedDot(needsAttention, () => this.t('integration.fit.needsAdjust'))}</span><span class="nr-tab__label">${label}</span></button>
          `;
        })}
      </nav>
    `;
  }

  private tabHasTobe(tab: NewReleaseTab): boolean {
    return !!this.data?.artifacts.all.some(artifact => artifact.source === 'tobe' && tabForArtifactPath(artifact.path) === tab);
  }

  private hasPreparedChanges(): boolean {
    return !!this.data?.changeId || !!this.data?.manifest?.changes.length;
  }

  private async cancelChanges() {
    if (this.implementationActive || this.version !== 'tobe' || !this.hasPreparedChanges() || this.loading || this.changing || this.requestBusy) return;
    if (!window.confirm(this.t('review.clearConfirm'))) return;
    const context = { project: this.project, moduleName: this.moduleName, version: this.version };
    const moduleKey = `${context.project}/${context.moduleName}`;
    const requestKeys = [this.requestKey,
      ChangeRequestDrafts.key(context.project, context.moduleName, this.expectedChangeId),
      ChangeRequestDrafts.key(context.project, context.moduleName, null)];
    this.pendingMutations += 1;
    this.changing = true;
    this.mutationError = '';
    try {
      await discardTobe(context.project, context.moduleName, undefined, false);
      for (const key of requestKeys) this.requestDrafts.forget(key);
      this.changeByModule.delete(moduleKey);
      this.revisionByModule.delete(moduleKey);
      if (!contextStillCurrent(context, this)) return;
      this.requestText = '';
      this.savedRequest = '';
      this.requestKey = null;
      this.requestError = '';
      this.expectedChangeId = null;
      this.expectedRevisionId = null;
      this.version = 'asis';
      window.dispatchEvent(new CustomEvent(NEW_RELEASE_TOBE_UPDATED_EVENT, { detail: { project: context.project, moduleName: context.moduleName, version: 'asis' } }));
      await this.loadModule();
    } catch (error) {
      if (contextStillCurrent(context, this)) this.mutationError = this.revisionError(error);
    } finally {
      this.pendingMutations -= 1;
      this.changing = this.pendingMutations > 0;
    }
  }

  private async discardPaths(paths: Ns5TobeArtifactPath[]) {
    if (this.implementationActive || !paths.length || this.changing) return;
    if (!window.confirm(this.t('tobe.discardConfirm', { count: paths.length }))) return;
    this.changing = true;
    this.mutationError = '';
    try {
      for (const path of paths) await discardTobe(this.project, this.moduleName, path);
      if (!this.data?.manifest || Object.keys(this.data.manifest.base).length <= paths.length) this.version = 'asis';
      await this.loadModule();
    } catch (error) {
      this.mutationError = this.revisionError(error);
    } finally {
      this.changing = false;
    }
  }

  private validationIssues(): NewReleaseValidationIssue[] {
    return this.data?.validation.issues ?? [];
  }

  private formatDiffValue(value: unknown): string {
    const text = this.fullDiffValue(value);
    return text.length > 140 ? `${text.slice(0, 137)}…` : text;
  }

  private fullDiffValue(value: unknown): string {
    if (value === undefined) return this.t('tobe.diffEmpty');
    return typeof value === 'string' ? value : JSON.stringify(value, null, 2);
  }

  private originLabel(origin: ReturnType<typeof originForChange>): string {
    if (!origin) return this.t('tobe.origin.unknown');
    const date = new Date(origin.operation.at);
    const at = Number.isNaN(date.getTime()) ? origin.operation.at : date.toLocaleString(document.documentElement?.lang || 'pt-BR');
    return this.t(`tobe.origin.${origin.operation.source}`, { at })
      + (origin.earlier ? ` · ${this.t('tobe.origin.earlier', { count: origin.earlier })}` : '');
  }

  private diffCopyText(): string {
    const diffs = visibleDiffs(this.data?.diffs ?? [], 'review');
    return diffs.map(diff => [diff.path, ...diff.entries.map(entry => {
      const origin = originForChange(this.changeOrigins, diff.path, entry.jsonPath);
      return [
        entry.jsonPath,
        `${this.t('tobe.diffBefore')}: ${this.fullDiffValue(entry.before)}`,
        `${this.t('tobe.diffAfter')}: ${this.fullDiffValue(entry.after)}`,
        ...(origin ? [this.originLabel(origin)] : []),
        ...(origin?.operation.request ? [`${this.t('tobe.origin.request')}: ${origin.operation.request}`] : []),
        ...(origin?.operation.taskId ? [this.t('tobe.origin.task', { id: origin.operation.taskId })] : []),
      ].join('\n');
    })].join('\n\n')).join('\n\n');
  }

  private async copyDiffs(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.diffCopyText());
      this.diffCopyFeedback = this.t('common.copied');
    } catch {
      this.diffCopyFeedback = this.t('common.copyFailed');
    }
  }

  private moduleThread = resolveModuleThread;
  private openThread = dispatchThreadOpen;

  private async openOriginTask(taskId: string): Promise<void> {
    try {
      const thread = await this.moduleThread(this.project, this.moduleName);
      this.openThread(thread.threadId, taskId);
    } catch (error) {
      this.mutationError = this.revisionError(error);
    }
  }

  private renderTobeStatus() {
    const manifest = this.data?.manifest;
    if (!manifest) return nothing;
    const errors = this.validationIssues().filter(issue => issue.severity === 'error').length;
    const warnings = this.validationIssues().filter(issue => issue.severity === 'warning' && !issue.baseline).length;
    const previous = this.validationIssues().filter(issue => issue.severity === 'warning' && issue.baseline).length;
    return html`
      ${this.activeTab === 'review' ? html`<section class="nr-index__tobe" aria-label=${this.t('tobe.statusLabel')} aria-live="polite">
        <div class="nr-index__tobe-main">
          <strong>${this.t('status.tobe', { count: manifest.changes.length })}</strong>
          <span>${this.t('tobe.byline', {
            author: manifest.author,
            date: new Date(manifest.updatedAt).toLocaleString(document.documentElement.lang || 'pt-BR'),
          })}</span>
        </div>
        <div class="nr-index__tobe-health">
          <span class=${errors ? 'has-errors' : ''}>${this.t('summary.errors', { count: errors })}</span>
          <span class=${warnings ? 'has-warnings' : ''}>${this.t('summary.warnings', { count: warnings })}</span>
          ${previous ? html`<span>${this.t('review.log.previous', { count: previous })}</span>` : nothing}
        </div>
      </section>` : nothing}
      ${this.data?.stalePaths.length ? html`
        <section class="nr-index__stale" role="alert">
          <div><strong>${this.t('tobe.staleTitle')}</strong><p>${this.t('tobe.staleBody')}</p></div>
          <div class="nr-index__stale-list">
            ${this.data.stalePaths.map(path => html`
              <span><code>${path}</code><button type="button" ?disabled=${this.changing || this.implementationActive} @click=${() => void this.discardPaths([path])}>${this.t('tobe.recopy')}</button></span>
            `)}
          </div>
        </section>
      ` : nothing}
    `;
  }

  private renderValidationLog() {
    if (this.activeTab !== 'review' || this.version !== 'tobe' || !this.hasPreparedChanges()) return nothing;
    const issues = this.validationIssues().filter(issue => issue.severity !== 'warning' || !issue.baseline);
    const previous = this.validationIssues().filter(issue => issue.severity === 'warning' && issue.baseline);
    return html`<section class="nr-index__log" aria-label=${this.t('review.log.title')}>
      <h2>${this.t('review.log.title')}</h2>
      ${issues.length ? html`<ul>${issues.map(issue => html`<li class=${`is-${issue.severity}`}>
        <div><strong>${this.t(`review.log.${issue.severity}`)}</strong><code>${issue.artifact}${issue.path && issue.path !== '$' ? ` · ${issue.path}` : ''}</code></div>
        <p>${issue.message}</p>
      </li>`)}</ul>` : previous.length ? nothing : html`<p>${this.t('review.log.empty')}</p>`}
      ${previous.length ? html`<details class="nr-index__previous">
        <summary>${this.t('review.log.previous', { count: previous.length })}</summary>
        <ul>${previous.map(issue => html`<li>
          <div><code>${issue.artifact}${issue.path && issue.path !== '$' ? ` · ${issue.path}` : ''}</code></div>
          <p>${issue.message}</p>
        </li>`)}</ul>
      </details>` : nothing}
    </section>`;
  }

  private renderDiffs() {
    if (this.activeTab === 'improve' || this.activeTab === 'pending') return nothing;
    const diffs = visibleDiffs(this.data?.diffs ?? [], this.activeTab);
    if (!diffs.length) return nothing;
    return html`
      <details class=${`nr-index__diff${this.activeTab === 'review' ? ' nr-index__diff--plain' : ''}`}>
        <summary>${this.t('tobe.diffTitle', { count: diffs.reduce((total, item) => total + item.entries.length, 0) })}</summary>
        ${this.activeTab === 'review' ? html`
          <div class="nr-index__diff-actions">
            <button type="button" class="nr-index__copy-button" ?disabled=${this.loading || this.requestBusy}
              @click=${() => void this.copyDiffs()}>${this.t('common.copy')}</button>
            ${this.version === 'tobe' && this.hasPreparedChanges() ? html`<button type="button" ?disabled=${this.loading || this.changing || this.requestBusy || this.implementationActive}
              @click=${() => void this.cancelChanges()}>${this.t('review.clearChanges')}</button>` : nothing}
            ${this.diffCopyFeedback ? html`<span role="status">${this.diffCopyFeedback}</span>` : nothing}
          </div>
        ` : nothing}
        ${diffs.map(diff => html`
          <section>
            <header>
              <code>${diff.path}</code>
              <div>
                <span>${this.t('tobe.diffCount', { count: diff.entries.length })}</span>
                ${this.version === 'tobe' ? html`<button type="button" ?disabled=${this.changing || this.implementationActive} @click=${() => void this.discardPaths([diff.path])}>${this.t('tobe.discardPath')}</button>` : nothing}
              </div>
            </header>
            <div class="nr-index__diff-lines">
              ${diff.entries.map(entry => {
                const origin = originForChange(this.changeOrigins, diff.path, entry.jsonPath);
                return html`
                <article>
                  <code>${entry.jsonPath}</code>
                  <span class="is-before">${this.formatDiffValue(entry.before)}</span>
                  <span aria-hidden="true">${this.t('tobe.diffArrow')}</span>
                  <span class="is-after">${this.formatDiffValue(entry.after)}</span>
                  <details class="nr-index__diff-detail">
                    <summary>${this.t('tobe.diffDetails')} · ${this.originLabel(origin)}</summary>
                    ${origin?.operation.request ? html`<p>${this.t('tobe.origin.request')}: ${origin.operation.request}</p>` : nothing}
                    ${origin?.operation.taskId ? html`<button type="button" @click=${() => void this.openOriginTask(origin.operation.taskId!)}>${this.t('tobe.origin.task', { id: origin.operation.taskId })}</button>` : nothing}
                    <div><strong>${this.t('tobe.diffBefore')}</strong><pre>${this.fullDiffValue(entry.before)}</pre></div>
                    <div><strong>${this.t('tobe.diffAfter')}</strong><pre>${this.fullDiffValue(entry.after)}</pre></div>
                  </details>
                </article>
              `; })}
            </div>
          </section>
        `)}
      </details>
    `;
  }

  private get revisionControlsDisabled() {
    return !!historicalReleaseId(this.version) && !this.data?.confirmedRound;
  }

  private renderTabContent() {
    const contentVersion: NewReleaseVersion = this.implementationActive && !historicalReleaseId(this.version)
      ? 'release:implementation-active' : this.version;
    if (this.activeTab === 'general') {
      return html`
        <new-release--widgets--general-102035
          .project=${this.project}
          .moduleName=${this.moduleName}
          .version=${contentVersion}
          .catalogVersion=${this.version}
          .originOutsideRevision=${this.revisionControlsDisabled}
          .data=${this.data}
          .t=${this.t}
        ></new-release--widgets--general-102035>
      `;
    }
    if (this.activeTab === 'ontology') {
      return html`
        <new-release--widgets--ontology-102035
          .project=${this.project}
          .moduleName=${this.moduleName}
          .version=${contentVersion}
          .data=${this.data}
          .t=${this.t}
        ></new-release--widgets--ontology-102035>
      `;
    }
    if (this.activeTab === 'journeys') {
      return html`
        <new-release--widgets--journeys-102035
          .project=${this.project}
          .moduleName=${this.moduleName}
          .version=${contentVersion}
          .data=${this.data}
          .t=${this.t}
        ></new-release--widgets--journeys-102035>
      `;
    }
    if (this.activeTab === 'access') {
      return html`
        <new-release--widgets--access-102035
          .project=${this.project}
          .moduleName=${this.moduleName}
          .version=${contentVersion}
          .data=${this.data}
          .t=${this.t}
        ></new-release--widgets--access-102035>
      `;
    }
    if (this.activeTab === 'rules') {
      return html`
        <new-release--widgets--rules-102035
          .project=${this.project}
          .moduleName=${this.moduleName}
          .version=${contentVersion}
          .data=${this.data}
          .t=${this.t}
        ></new-release--widgets--rules-102035>
      `;
    }
    if (this.activeTab === 'workflows') {
      return html`
        <new-release--widgets--workflows-102035
          .project=${this.project}
          .moduleName=${this.moduleName}
          .version=${contentVersion}
          .data=${this.data}
          .t=${this.t}
        ></new-release--widgets--workflows-102035>
      `;
    }
    if (this.activeTab === 'integration') {
      return html`
        <new-release--widgets--integration-102035
          .project=${this.project}
          .moduleName=${this.moduleName}
          .version=${contentVersion}
          .data=${this.data}
          .t=${this.t}
          .implementationActive=${this.implementationActive}
          .fit=${this.integrationFit}
          .fitReadError=${this.integrationFitReadError}
          .fitLoading=${this.integrationFitLoading}
          .refreshFit=${this.refreshIntegrationFit}
        ></new-release--widgets--integration-102035>
      `;
    }
    if (this.activeTab === 'improve') {
      const historical = !!historicalReleaseId(this.version);
      const artifact = this.improveArtifact;
      const live = historical ? { selectedIds: [] as string[], dismissedIds: [] as string[] } : improveDecisionIds(artifact);
      const selectedIds = live.selectedIds;
      const dismissedIds = live.dismissedIds;
      const frozen = historical ? (this.improveFrozen ?? []) : null;
      const requestStatus = historical ? nothing : html`${this.renderImproveRequestStatus()}${this.renderImproveCalculationFeedback()}`;
      if (this.improveLoading) return this.renderLoading();
      if (this.improveReadError) return html`${requestStatus}<p role="alert">${this.improveReadError}</p>`;
      if (historical && this.improveHistoryNote === 'absent') {
        return html`<p role="status">${this.t('improve.history.absent')}</p>`;
      }
      if (historical && this.improveHistoryNote === 'legacy' && this.improveLegacy) {
        const photo = this.improveLegacy;
        const verdicts = [
          ...(photo.outcome.approvedIds || []).map(id => ({ id, verdict: 'approved' })),
          ...(photo.outcome.rejectedIds || []).map(id => ({ id, verdict: 'rejected' })),
        ];
        return html`
          <section aria-readonly="true">
            <p role="status">${this.t('improve.history.legacy')}</p>
            <p>${this.t('improve.legacy.origin')} ${this.improveShownCode('origin', photo.outcome.origin)} · ${this.t('improve.legacy.result')} ${this.improveShownCode('outcome', photo.outcome.result)}</p>
            <ul>
              ${verdicts.map(row => html`<li>${row.id} · ${this.improveShownCode('outcome', row.verdict)}</li>`)}
            </ul>
            <ul>
              ${photo.decisions.map(row => html`<li>${row.suggestionId} · ${this.improveShownCode('action', row.result)} · ${this.improveShownCode('origin', row.origin)}</li>`)}
            </ul>
          </section>
        `;
      }
      return html`
        ${requestStatus}
        ${this.improveWriteError ? html`<p role="alert">${this.improveWriteError}</p>` : nothing}
        <new-release--widgets--improve-102035
          .project=${this.project}
          .moduleName=${this.moduleName}
          .version=${contentVersion}
          .t=${this.t}
          .artifact=${artifact}
          .frozenDecisions=${frozen}
          .selectedIds=${selectedIds}
          .dismissedIds=${dismissedIds}
          .implementationActive=${this.implementationActive}
          .canEdit=${!this.revisionControlsDisabled}
          .canCalculate=${this.improveCalculateAllowed()}
          .calculating=${this.improveCalculating}
          .writing=${this.improveWriting}
        ></new-release--widgets--improve-102035>
      `;
    }
    if (this.activeTab === 'pending') {
      return html`<new-release--widgets--pending-102035 .t=${this.t} .view=${this.pendingView} .moduleName=${this.moduleName} .retryLocked=${this.pendingRetryBusy || this.pendingRetryBlocked()} .retryFailed=${this.pendingRetryFailed}></new-release--widgets--pending-102035>`;
    }
    if (this.activeTab === 'review') {
      return html`
        <new-release--widgets--review-102035
          .identityError=${this.identityError}
          .project=${this.project}
          .moduleName=${this.moduleName}
          .version=${this.version}
          .data=${this.data}
          .request=${this.savedRequest}
          .changesContent=${this.renderDiffs()}
          .t=${this.t}
        ></new-release--widgets--review-102035>
      `;
    }
    return html`
      <section class="nr-index__placeholder">
        <span class="nr-index__placeholder-mark" aria-hidden="true"></span>
        <div>
          <h2>${this.t('tab.placeholder.title', { tab: this.t(`tab.${this.activeTab}`) })}</h2>
          <p>${this.t('tab.placeholder.body')}</p>
        </div>
      </section>
    `;
  }

  private renderLoading() {
    return html`
      <div class="nr-index__loading" aria-live="polite">
        <span>${this.t('state.loading')}</span>
        <div></div><div></div><div></div>
      </div>
    `;
  }

  private renderRequest() {
    if (this.implementationActive) return nothing;
    if (this.data?.confirmedRound) return nothing;
    if (historicalReleaseId(this.version)) return html`
      <section class="nr-index__request nr-index__request--history">
        <div><strong>${this.t('request.historyTitle')}</strong><p>${this.t('request.historyBody')}</p></div>
        <button type="button" ?disabled=${this.changing} @click=${() => void this.reuseHistory()}>${this.t('request.reuseHistory')}</button>
      </section>
    `;
    const showFeedback = this.requestFeedbackTab === this.activeTab;
    const unsaved = (!this.savedRequest && !this.requestText.trim()) || this.canSubmitRequest();
    return html`
      <details class="nr-index__request" ?open=${this.presentation === 'prompt' || this.requestReady || !this.savedRequest || !!(showFeedback && (this.requestResult || this.requestError))}>
        <summary><strong>${this.t('request.title')}</strong><span>${this.requestBusy && !this.requestTimedOut ? this.t('request.running') : this.requestTimedOut ? this.t('request.timedOutShort') : this.requestReady && !this.requestText.trim() ? this.t('request.ready') : unsaved ? this.t('request.unsaved') : this.t('request.saved')}</span></summary>
        <div class="nr-index__request-body">
          <p>${this.t('request.description')}</p>
          <label for="nr-change-request">${this.t('request.label')}</label>
          <textarea id="nr-change-request" rows="15" .value=${this.requestText} ?disabled=${this.requestBusy || this.improveCalculating} placeholder=${this.t('request.placeholder')} @input=${(event: Event) => { this.requestText = (event.currentTarget as HTMLTextAreaElement).value; }}></textarea>
          ${showFeedback && this.requestResult && this.requestTask?.snapshot.status !== 'failed' ? html`<pre aria-live="polite">${this.requestResult}</pre>` : nothing}
          ${showFeedback && this.requestAssumptions.length ? html`<div><strong>${this.t('request.assumptions')}:</strong><ul>${this.requestAssumptions.map(item => html`<li>${item}</li>`)}</ul></div>` : nothing}
          ${showFeedback && this.requestTask ? this.renderRequestTask() : nothing}
          ${showFeedback && this.requestTask?.snapshot.status === 'failed' ? html`<div class="nr-index__request-failure" role="alert">${this.requestTask.snapshot.last_update_log ? html`<p>${this.t('request.failed')}</p>` : nothing}<pre>${this.requestTask.snapshot.last_update_log || this.requestResult}</pre><button type="button" @click=${() => void this.copyRequestFailure()}>${this.t('common.copy')}</button><span role="status">${this.requestCopyFeedback}</span></div>` : nothing}
          ${showFeedback && this.requestFileStates.length ? html`<ul>${this.requestFileStates.map(item => html`<li><code>${item.path}</code> — ${this.t(`request.fileState.${item.state}`)}</li>`)}</ul>` : nothing}
          ${this.identityError ? html`<p class="nr-index__request-error" role="alert">${this.identityError === 'pending' ? this.t('request.identityPending') : this.t('request.identityUnavailable', { reason: this.identityError })}</p>` : nothing}
          ${showFeedback && this.requestError ? html`<p class="nr-index__request-error" role="alert">${this.requestError}</p>` : nothing}
          <div class="nr-index__request-actions">
            <button class="nr-request-action" type="button" ?disabled=${this.requestBusy || this.changing || this.improveCalculating || !this.canSubmitRequest()} @click=${() => void this.saveRequest()}>${this.t('request.save')}</button>
          </div>
        </div>
      </details>
    `;
  }

  private renderRequestTask() {
    const requestTask = this.requestTask!;
    const orderAt = requestTask.messageId.split('/').pop() || '';
    const context: ExecutionContext = {
      message: { threadId: requestTask.threadId, orderAt, createAt: orderAt.slice(0, 14), senderId: requestTask.snapshot.owner,
        content: '', taskId: requestTask.id.replace(/^task(?:\/#?|#)/u, ''), taskStatus: requestTask.snapshot.status },
      task: requestTask.snapshot,
      isTest: false,
    };
    return html`<div class="nr-index__request-task">
      <p>${this.t('request.taskExecuted', { id: requestTask.id, cost: requestTask.cost === null ? this.t('request.costUnavailable') : `$${requestTask.cost.toFixed(2)}` })}</p>
      <collab-messages-task-102025 .context=${context} taskid=${context.message.taskId} threadId=${requestTask.threadId}
        messageid=${requestTask.messageId} userId=${getUserId() || ''} lastChanged=${`${requestTask.id}:${requestTask.snapshot.last_updated}`}
        @taskclick=${() => { if (requestTask.threadId) dispatchThreadOpen(requestTask.threadId, context.message.taskId); }}
      ></collab-messages-task-102025>
    </div>`;
  }

  private async copyRequestFailure(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.requestTask?.snapshot.last_update_log || this.requestResult);
      this.requestCopyFeedback = this.t('common.copied');
    } catch {
      this.requestCopyFeedback = this.t('common.copyFailed');
    }
  }

  private renderPendingSummary() {
    const header = this.pendingView?.header;
    if (!header || header.kind === 'none') return nothing;
    const key = header.kind === 'unreadable' ? 'pending.readError'
      : header.kind === 'generating' ? 'pending.generating'
      : header.kind === 'zero' ? 'pending.header.zero'
      : header.kind === 'one' ? 'pending.header.one'
      : 'pending.header.many';
    const count = header.kind === 'many' ? header.count : this.pendingView?.count ?? 0;
    return html`<p class="nr-index__pending-summary" role="status">${this.t(key, { count })}</p>`;
  }

  private renderEmpty() {
    const selectedModule = !!this.project && !!this.moduleName;
    return html`
      <section class="nr-index__empty">
        <span aria-hidden="true"></span>
        <h2>${this.t(selectedModule ? 'state.unreadableTitle' : 'state.emptyTitle')}</h2>
        <p>${this.t(selectedModule ? 'state.unreadableBody' : 'state.emptyBody')}</p>
        ${selectedModule && this.mutationError ? html`<p role="alert">${this.mutationError}</p>` : nothing}
        ${selectedModule && this.data?.errors?.length ? html`<ul>${this.data.errors.map(error => html`<li>${this.t('state.errorPath', { path: error.path, message: error.message })}</li>`)}</ul>` : nothing}
      </section>
    `;
  }

  private renderRequestProgress() {
    if (!this.requestBusy || this.requestTimedOut) return nothing;
    return html`<div class="nr-index__request-progress" role="dialog" aria-modal="true" aria-label=${this.t('request.progressTitle')}>
      <div class="nr-index__request-progress-card">
        <span class="nr-index__request-progress-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 1 0 9 9"/></svg></span>
        <strong>${this.t('request.progressTitle')}</strong>
        <p>${this.t('request.progressHint')}</p>
        <progress max="600" value=${this.requestElapsedSeconds} aria-label=${this.t('request.progressElapsed')}></progress>
        <small>${this.t('request.progressElapsed')} · ${Math.floor(this.requestElapsedSeconds / 60)} / 10 ${this.t('request.minutes')}</small>
      </div>
    </div>`;
  }

  render() {
    const pendingChanges = !this.loading && this.version === 'tobe' && this.data?.module
      ? visibleDiffs(this.data.diffs, 'review').reduce((count, diff) => count + diff.entries.length, 0)
      : null;
    return html`
      <main class="nr-index" ?inert=${this.requestBusy && !this.requestTimedOut} aria-busy=${this.loading || (this.requestBusy && !this.requestTimedOut) ? 'true' : 'false'}>
        ${this.renderTabs()}
        ${this.renderPendingSummary()}
        ${this.implementationActive ? html`<p class="nr-index__implementation-lock" role="status">${this.t('request.applicationActive')}</p>` : nothing}
        ${this.requestHandoffNotice ? html`<p class="nr-index__implementation-lock" role="status">${this.t(this.requestHandoffNotice)}</p>` : nothing}
        ${pendingChanges !== null && this.activeTab !== 'review' ? html`<p class="nr-index__changes-summary" role="status">${this.t(
          pendingChanges === 0 ? 'tobe.noChanges' : pendingChanges === 1 ? 'tobe.onePendingChange' : 'tobe.pendingChanges',
          { count: pendingChanges },
        )}</p>` : nothing}

        ${!this.loading && this.data?.module && this.activeTab === 'general' ? this.renderRequest() : nothing}
        ${!this.loading && this.version !== 'tobe' && this.data?.baseProvenance?.status === 'unverified' ? html`<p class="nr-index__base-warning" role="status">${this.t('request.baseUnverified')}</p>` : nothing}

        ${this.renderTobeStatus()}

        ${this.loading ? this.renderLoading() : !this.data?.module ? this.renderEmpty() : html`
          ${this.languagePending ? html`<button type="button" class="nr-button" ?disabled=${this.changing || this.requestBusy || this.implementationActive || !!this.activeEditor()?.dirty} @click=${this.retryLanguages}>${this.t('general.languagesRetry')}</button>` : nothing}
          ${this.data.errors.length || this.mutationError ? html`
            <section class="nr-index__errors">
              ${this.data.errors.length ? html`<strong>${this.t('state.errorTitle')}</strong>` : nothing}
              ${this.mutationError ? html`<p>${this.mutationError}</p>` : nothing}
              ${this.data.errors.map(error => html`<p>${this.t('state.errorPath', { path: error.path, message: error.message })}</p>`)}
            </section>
          ` : nothing}
          <section
            id=${`nr-panel-${this.activeTab}`}
            class="nr-index__content"
            role="tabpanel"
            aria-labelledby=${`nr-tab-${this.activeTab}`}
            tabindex="0"
          ><fieldset class="nr-index__revision-content" ?disabled=${this.revisionControlsDisabled}>
            ${this.renderCommonControls()}
            ${this.presentation === 'prompt' && !this.tabDetail && !this.dedicatedPanel() && this.activeEditor()?.mode !== 'edit' ? this.renderRequest() : nothing}
            <div class="nr-common__graph" ?hidden=${this.presentation !== 'graph' && !this.tabDetail && !this.dedicatedPanel() && this.activeEditor()?.mode !== 'edit'}>
              <div style=${`zoom: ${this.dedicatedPanel() || this.tabDetail || this.activeEditor()?.mode === 'edit' ? 1 : this.graphZoom}`}>
                ${this.renderTabContent()}
              </div>
            </div>
            ${this.presentation === 'text' && !this.tabDetail && !this.dedicatedPanel() && this.activeEditor()?.mode !== 'edit' ? this.renderTextTree() : nothing}
          </fieldset>
            ${this.activeTab === 'general' && this.revisionControlsDisabled
              ? keyed(JSON.stringify([this.project, this.moduleName]), html`<new-release--origin-panel-102035
                .project=${this.project}
                .moduleName=${this.moduleName}
                .language=${document.documentElement.lang}
              ></new-release--origin-panel-102035>`) : nothing}
          </section>
          ${this.activeTab !== 'review' ? this.renderDiffs() : nothing}
          ${this.renderValidationLog()}
        `}
      </main>
      ${this.renderRequestProgress()}
    `;
  }
}
