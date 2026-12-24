/// <mls fileReference="_102035_/l2/newRelease/widgets/integration/integration.ts" enhancement="_102027_/l2/enhancementLit" />

import { html, nothing, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { StateLitElement } from '/_102029_/l2/stateLitElement.js';
import type { Ns5SiblingModule } from '/_102035_/l2/solution/ns5Siblings.js';
import {
  type Ns5IntegrationArtifact,
  type Ns5IntegrationItem,
  type Ns5IntegrationPlugin,
  type Ns5IntegrationExternalSystem,
  type Ns5IntegrationConnection,
  type Ns5OntologyEntityArtifact,
  type Ns5OntologyEntityV3,
} from '/_102035_/l2/solution/types.js';
import type { NewReleaseVersion } from '/_102035_/l2/newRelease/helpers/context.js';
import type { NewReleaseModuleData } from '/_102035_/l2/newRelease/helpers/l4Reader.js';
import type { NewReleaseTranslate } from '/_102035_/l2/newRelease/helpers/i18n.js';
import { hasItemDiff, hasPluginDiff, hasConnectionDiff, hasExternalSystemDiff, idScope } from '/_102035_/l2/newRelease/helpers/itemDiffs.js';
import { changedDot } from '/_102035_/l2/newRelease/helpers/changedDot.js';
import type { IntegrationFitRowView, readIntegrationFitView } from '/_102035_/l2/newRelease/integrationFitView.js';
import {
  readIntegrationWorkspace,
  type IntegrationWorkspace,
} from '/_102035_/l2/newRelease/integrationRequests.js';
import {
  announceNewReleaseChange,
  canDiscardNewReleaseDraft,
  requestNewReleasePresentation,
  requestNewReleaseEdit,
  type NewReleaseTabPresentation,
  type NewReleaseEditableTab,
  type NewReleaseEditMode,
} from '/_102035_/l2/newRelease/editContract.js';
import type { NewReleaseValidationIssue } from '/_102035_/l2/solution/candidate/tobePaths.js';
import { ns5OntologyEntityView } from '/_102035_/l2/solution/ontologyView.js';
import { ns5ArrivalEffects, ns5ArrivalEntityIds, type Ns5ArrivalEffect, type Ns5ArrivalEntityEffects } from '/_102035_/l2/solution/arrivalEffects.js';
import {
  INTEGRATION_ITEM_LABELS,
  groupIntegrationAdjustments,
  integrationOracleIssues,
  normalizeIntegration,
  patchIntegrationItem,
  patchExternalSystem,
  patchExternalSetting,
  patchExternalOperation,
  patchServeConnectionEntityEffects,
  recordIntegrationFitClick,
  saveIntegrationFitDecision,
  saveIntegrationFitPluginDecision,
  type IntegrationPluginView,
} from '/_102035_/l2/newRelease/widgets/integration/integrationModel.js';

interface IntegrationIssueView { severity: 'error' | 'warning'; code: string; message: string; }
type IntegrationLane = 'inbound' | 'outbound';

// Keep the Studio widget independent from the generator/runtime graph: solution/types.js
// re-exports level-1 values that are intentionally unavailable in the browser.
const INTEGRATION_KINDS: readonly Ns5IntegrationItem['kind'][] = ['event', 'moduleEndpoint', 'external'];
const INTEGRATION_EFFECTS: readonly NonNullable<Ns5IntegrationItem['effect']>[] = ['create', 'update', 'transition'];
const SERVE_EFFECTS: readonly NonNullable<Ns5IntegrationConnection['effect']>[] = ['list', 'read', 'create', 'update', 'remove'];

@customElement('new-release--widgets--integration-102035')
export class NewReleaseIntegration102035 extends StateLitElement implements NewReleaseEditableTab<Ns5IntegrationArtifact | null> {
  @property({ type: Number }) project = 0;
  @property({ type: String, attribute: 'module-name' }) moduleName = '';
  @property({ type: String }) version: NewReleaseVersion = 'asis';
  @property({ attribute: false }) data: NewReleaseModuleData | null = null;
  @property({ attribute: false }) t: NewReleaseTranslate = key => key;
  @property({ type: String }) mode: NewReleaseEditMode = 'view';
  @property({ type: Boolean }) dirty = false;
  @property({ type: Boolean }) implementationActive = false;
  @property({ attribute: false }) fit: Awaited<ReturnType<typeof readIntegrationFitView>> = null;
  @property({ type: Boolean }) fitReadError = false;
  @property({ type: Boolean }) fitLoading = false;
  @property({ attribute: false }) refreshFit?: () => Promise<void>;

  @state() private selected = '';
  @state() private expandedPlugin = '';
  @state() private saving = false;
  private snapshot = '';
  @state() private draft: Ns5IntegrationArtifact | null = null;
  @state() private workspace: IntegrationWorkspace = { siblings: [], siblingSystems: [], received: [], sent: [], errors: [] };
  @state() private loadingWorkspace = false;
  @state() private gateIssues: IntegrationIssueView[] = [];
  @state() private suppliedIssues: NewReleaseValidationIssue[] = [];
  @state() private editMessage = '';
  @state() private savingFit = false;
  @state() private fitWriteError = false;

  createRenderRoot() { return this; }

  updated(changed: PropertyValues) {
    if (changed.has('project') || changed.has('moduleName')) void this.loadWorkspace();
    if (changed.has('project') || changed.has('moduleName') || changed.has('version')) this.fitWriteError = false;
    if (changed.has('data') || changed.has('version') || changed.has('moduleName') || changed.has('project')) { this.cancelEdit(); this.selected = ''; this.expandedPlugin = ''; }
    if (changed.has('data') || changed.has('selected') || changed.has('mode') || changed.has('t')) this.present();
  }

  getDraft(): Ns5IntegrationArtifact | null {
    const artifact = this.currentArtifact();
    return artifact ? structuredClone(artifact) : null;
  }

  setIssues(issues: NewReleaseValidationIssue[]) { this.suppliedIssues = integrationOracleIssues(issues); }

  private sourceValue(): unknown { return this.data?.artifacts.integration.value || null; }
  private changedItem(lane: 'inbound' | 'outbound' | 'plugins', id: string) {
    if (!id) return false;
    if (lane === 'plugins') return hasPluginDiff(this.data?.diffs || [], this.view().plugins, id);
    return hasItemDiff(this.data?.diffs || [], 'integration.defs.ts', idScope(lane, 'id', id));
  }
  private view() { return normalizeIntegration(this.mode === 'edit' && this.draft ? this.draft : this.sourceValue()); }
  private currentArtifact(): Ns5IntegrationArtifact | null {
    if (this.mode === 'edit' && this.draft) return this.draft;
    const view = normalizeIntegration(this.sourceValue());
    return view.schema === 'v2' ? view.raw as Ns5IntegrationArtifact : null;
  }
  private entities(): (Ns5OntologyEntityArtifact | Ns5OntologyEntityV3)[] { return this.data?.artifacts.entities.flatMap(item => item.value ? [item.value] : []) || []; }
  private journeys() { return this.data?.artifacts.journeys.map(item => item.value).filter((item): item is NonNullable<typeof item> => !!item) || []; }
  private workflows() { return this.data?.artifacts.workflows.value; }
  private actors() { return this.data?.artifacts.access.value?.actors || []; }

  private async loadWorkspace() {
    if (!this.project || !this.moduleName) return;
    this.loadingWorkspace = true;
    this.workspace = await readIntegrationWorkspace(this.project, this.moduleName);
    this.loadingWorkspace = false;
  }

  private beginEdit() {
    const artifact = this.currentArtifact();
    if (!artifact || this.version.startsWith('release:')) return;
    this.draft = structuredClone(artifact);
    this.snapshot = JSON.stringify(this.draft);
    this.mode = 'edit';
    this.dirty = false;
    this.gateIssues = [];
    this.editMessage = '';
  }

  private cancelEdit() {
    this.draft = null;
    this.mode = 'view';
    this.dirty = false;
    this.gateIssues = [];
    this.editMessage = '';
  }

  private updateDraft(next: Ns5IntegrationArtifact) {
    this.draft = next;
    this.dirty = JSON.stringify(next) !== this.snapshot;
    this.gateIssues = [];
    this.editMessage = '';
  }

  private updateItem(lane: IntegrationLane, index: number, patch: Partial<Omit<Ns5IntegrationItem, 'id' | 'event'>>) {
    if (!this.draft) return;
    this.updateDraft(patchIntegrationItem(this.draft, lane, index, patch));
  }

  private updatePlugin(index: number, patch: Partial<Pick<Ns5IntegrationPlugin, 'description' | 'usedBy'>>) {
    if (!this.draft) return;
    this.updateDraft({ ...this.draft, plugins: this.draft.plugins.map((plugin, position) => position === index ? { ...plugin, ...patch } : plugin) });
  }

  private updateSystem(id: string, patch: Partial<Pick<Ns5IntegrationExternalSystem, 'title' | 'description'>>) {
    if (this.draft) this.updateDraft(patchExternalSystem(this.draft, id, patch));
  }
  private updateSetting(systemId: string, id: string, patch: Partial<Ns5IntegrationExternalSystem['settings'][number]>) {
    if (this.draft) this.updateDraft(patchExternalSetting(this.draft, systemId, id, patch));
  }
  private updateOperation(systemId: string, id: string, patch: Partial<Ns5IntegrationExternalSystem['operations'][number]>) {
    if (this.draft) this.updateDraft(patchExternalOperation(this.draft, systemId, id, patch));
  }
  private changedSystem(id: string) {
    return hasExternalSystemDiff(this.data?.diffs || [], id) || this.view().connections.some(connection =>
      connection.connectionId === id && hasConnectionDiff(this.data?.diffs || [], connection.connectionId, connection.operationId));
  }
  private systemConnections(system: Ns5IntegrationExternalSystem, operationId: string) {
    return this.view().connections.filter(connection => connection.connectionId === system.id && connection.operationId === operationId);
  }
  private otherConnections() {
    const systems = this.view().externalSystems;
    return this.view().connections.filter(connection => !systems.some(system => system.id === connection.connectionId && system.operations.some(operation => operation.operationId === connection.operationId)));
  }
  private renderConnection(connection: Ns5IntegrationConnection) {
    return html`<article class="nr-integration__connection"><button type="button" @click=${() => this.select(`connection:${connection.connectionId}:${connection.operationId}`)}>${connection.connectionId}.${connection.operationId}${changedDot(hasConnectionDiff(this.data?.diffs || [], connection.connectionId, connection.operationId), this.t)}</button><p>${connection.description}</p></article>`;
  }
  private renderSystem(system: Ns5IntegrationExternalSystem) {
    return html`<article class="nr-integration__system"><button type="button" @click=${() => this.select(`system:${system.id}`)}><strong>${system.title || system.id}</strong>${changedDot(this.changedSystem(system.id), this.t)}</button><p>${system.description}</p><small>${this.t('integration.externalSystemSettingsCount', {count: system.settings.length})} · ${this.t('integration.externalSystemOperationsCount', {count: system.operations.length})}</small></article>`;
  }
  private renderSystemDetail(system: Ns5IntegrationExternalSystem) {
    const editing = this.mode === 'edit' && !!this.draft;
    return html`<div class="nr-integration__system-detail"><label><span>${this.t('integration.externalSystemId')}</span><input readonly .value=${system.id}></label><label><span>${this.t('integration.externalSystemTitle')}</span><input ?readonly=${!editing} .value=${system.title} @input=${(event: Event) => this.updateSystem(system.id, {title: (event.currentTarget as HTMLInputElement).value})}></label><label><span>${this.t('integration.externalSystemDescription')}</span><textarea ?readonly=${!editing} .value=${system.description} @input=${(event: Event) => this.updateSystem(system.id, {description: (event.currentTarget as HTMLTextAreaElement).value})}></textarea></label><section class="nr-integration__settings"><h3>${this.t('integration.settings')}</h3>${system.settings.map(setting => html`<article><label><span>${this.t('integration.settingId')}</span><input readonly .value=${setting.id}></label><label><span>${this.t('integration.settingTitle')}</span><input ?readonly=${!editing} .value=${setting.title} @input=${(event: Event) => this.updateSetting(system.id, setting.id, {title: (event.currentTarget as HTMLInputElement).value})}></label><label><span>${this.t('integration.settingDescription')}</span><textarea ?readonly=${!editing} .value=${setting.description} @input=${(event: Event) => this.updateSetting(system.id, setting.id, {description: (event.currentTarget as HTMLTextAreaElement).value})}></textarea></label><label class="nr-integration__secret"><span>${this.t('integration.settingSecret')}</span><input type="checkbox" ?disabled=${!editing} .checked=${setting.secret} @change=${(event: Event) => this.updateSetting(system.id, setting.id, {secret: (event.currentTarget as HTMLInputElement).checked})}></label></article>`)}</section><section class="nr-integration__operations"><h3>${this.t('integration.operations')}</h3>${system.operations.map(operation => html`<article><label><span>${this.t('integration.operationId')}</span><input readonly .value=${operation.operationId}></label><label><span>${this.t('integration.operationDirection')}</span><select ?disabled=${!editing} @change=${(event: Event) => this.updateOperation(system.id, operation.operationId, {direction: (event.currentTarget as HTMLSelectElement).value as 'call' | 'serve'})}><option value="call" ?selected=${operation.direction === 'call'}>${this.t('integration.operationCall')}</option><option value="serve" ?selected=${operation.direction === 'serve'}>${this.t('integration.operationServe')}</option></select></label><label><span>${this.t('integration.operationDescription')}</span><textarea ?readonly=${!editing} .value=${operation.description} @input=${(event: Event) => this.updateOperation(system.id, operation.operationId, {description: (event.currentTarget as HTMLTextAreaElement).value})}></textarea></label>${this.systemConnections(system, operation.operationId).map(connection => this.renderConnection(connection))}</article>`)}</section></div>`;
  }
  private renderConnectionDetail(connection: Ns5IntegrationConnection) {
    const arrival = connection.direction === 'serve' && Array.isArray(connection.entityEffects);
    return html`<dl>${Object.entries(connection).filter(([key]) => arrival ? !['entityEffects', 'entityRefs', 'effect'].includes(key) : key !== 'entityEffects').map(([key, value]) => html`<div><dt>${this.t(`integration.connection${key[0].toUpperCase()}${key.slice(1)}`)}</dt><dd>${key === 'direction' ? this.t(`integration.operation${connection.direction === 'call' ? 'Call' : 'Serve'}`) : key === 'effect' ? this.t(`integration.connectionEffect.${connection.effect}`) : Array.isArray(value) ? value.join(', ') : String(value)}</dd></div>`)}</dl>
      ${arrival ? (this.mode === 'edit'
        ? this.renderArrivalEditor(ns5ArrivalEffects(connection, 'serve'), 'serve', entityEffects => {
          if (this.draft) this.updateDraft(patchServeConnectionEntityEffects(this.draft, connection.connectionId, connection.operationId, entityEffects));
        })
        : html`<dl>${this.renderArrivalDetail(ns5ArrivalEffects(connection, 'serve'), 'serve')}</dl>`) : nothing}`;
  }

  private arrivalEffectLabel(kind: 'inbound' | 'serve', effect: Ns5ArrivalEffect) {
    return this.t(`integration.${kind === 'inbound' ? 'effect' : 'connectionEffect'}.${effect}`);
  }

  private renderArrivalDetail(entries: Ns5ArrivalEntityEffects[], kind: 'inbound' | 'serve') {
    return html`<div><dt>${this.t('integration.entityEffects')}</dt><dd>${entries.length ? html`<ul>${entries.map(({ entityId, effects }) => html`<li><code>${entityId}</code> ${effects.map(effect => this.arrivalEffectLabel(kind, effect)).join(', ')}</li>`)}</ul>` : this.t('integration.notDeclared')}</dd></div>`;
  }

  private renderArrivalEditor(entries: Ns5ArrivalEntityEffects[], kind: 'inbound' | 'serve', update: (entries: Ns5ArrivalEntityEffects[]) => void) {
    const vocabulary: readonly Ns5ArrivalEffect[] = kind === 'inbound' ? INTEGRATION_EFFECTS : SERVE_EFFECTS;
    const entities = this.entities();
    return html`<fieldset class="nr-integration__arrival is-wide">
      <legend>${this.t('integration.entityEffects')}</legend>
      ${entries.map((entry, index) => {
        const otherEntries = entries.filter((_, position) => position !== index);
        const entityIds = [...new Set([entry.entityId, ...entities.map(entity => entity.entityId)])]
          .filter(id => id && (id === entry.entityId || !otherEntries.some(other => other.entityId === id)));
        const replace = (next: Ns5ArrivalEntityEffects) => update(entries.map((row, position) => position === index ? next : row));
        return html`<div class="nr-integration__arrival-row">
          <label><span>${this.t('integration.arrivalEntity')}</span><select @change=${(event: Event) => replace({ ...entry, entityId: (event.currentTarget as HTMLSelectElement).value })}>
            <option value="" ?selected=${!entry.entityId}>${this.t('integration.choose')}</option>
            ${entityIds.map(id => html`<option value=${id} ?selected=${id === entry.entityId}>${entities.find(entity => entity.entityId === id)?.title || id}</option>`)}
          </select></label>
          <div class="nr-integration__arrival-effects" role="group" aria-label=${this.t('integration.effect')}>
            ${vocabulary.map(effect => html`<label><input type="checkbox" .checked=${entry.effects.includes(effect)} ?disabled=${effect === 'transition' && otherEntries.some(other => other.effects.includes(effect)) && !entry.effects.includes(effect)} @change=${(event: Event) => {
              const checked = (event.currentTarget as HTMLInputElement).checked;
              replace({ ...entry, effects: checked ? [...entry.effects, effect] : entry.effects.filter(value => value !== effect) });
            }}><span>${this.arrivalEffectLabel(kind, effect)}</span></label>`)}
          </div>
          <button type="button" @click=${() => update(otherEntries)}>${this.t('integration.removeArrivalEntity')}</button>
        </div>`;
      })}
      <button type="button" @click=${() => update([...entries, { entityId: '', effects: [] }])}>${this.t('integration.addArrivalEntity')}</button>
    </fieldset>`;
  }

  private renderInboundArrivalEditor(item: Ns5IntegrationItem, index: number) {
    const entries = ns5ArrivalEffects(item, 'inbound');
    const transitioning = entries.find(entry => entry.effects.includes('transition'));
    const entity = this.entities().find(entity => entity.entityId === transitioning?.entityId);
    const transitions = entity ? ns5OntologyEntityView(entity).transitions.map(transition => transition.transitionId) : [];
    return html`${this.renderArrivalEditor(entries, 'inbound', entityEffects => {
      const nextTransitioning = entityEffects.find(entry => entry.effects.includes('transition'));
      const transitionRef = nextTransitioning && nextTransitioning.entityId === transitioning?.entityId ? item.transitionRef : undefined;
      this.updateItem('inbound', index, { entityEffects, transitionRef });
    })}
    ${transitioning ? html`<label><span>${this.t('integration.transition')}</span><select @change=${(event: Event) => this.updateItem('inbound', index, { transitionRef: (event.currentTarget as HTMLSelectElement).value || undefined })}>
      <option value="" ?selected=${!item.transitionRef}>${this.t('integration.choose')}</option>
      ${[...new Set([...(item.transitionRef ? [item.transitionRef] : []), ...transitions])].map(id => html`<option value=${id} ?selected=${item.transitionRef === id}>${id}</option>`)}
    </select></label>` : nothing}`;
  }

  private renderItemDetail(item: Ns5IntegrationItem, lane: IntegrationLane) {
    const arrival = lane === 'inbound' && Array.isArray(item.entityEffects);
    return html`<dl>${Object.entries(item).filter(([key]) => !arrival || !['writes', 'effect', 'entityRefs'].includes(key)).map(([key, value]) => key === 'entityEffects'
      ? (arrival ? this.renderArrivalDetail(ns5ArrivalEffects(item, 'inbound'), 'inbound') : nothing)
      : html`<div><dt>${this.t(INTEGRATION_ITEM_LABELS[key as keyof Ns5IntegrationItem])}</dt><dd>${key === 'maps' && Array.isArray(value)
        ? html`<ul>${value.map((entry: NonNullable<Ns5IntegrationItem['maps']>[number]) => html`<li><code>${entry.field}</code> — ${entry.from
          ? html`${this.t('integration.map.from')} <code>${entry.from}</code>`
          : entry.whenMissing
            ? html`${this.t(`integration.map.whenMissing.${entry.whenMissing.source}`)}: ${entry.whenMissing.how}`
            : this.t('integration.notRecorded')}</li>`)}</ul>`
        : Array.isArray(value) ? value.join(', ') : value}</dd></div>`)}</dl>`;
  }

  private transitionOptions() { return this.entities().flatMap(entity => ['create', ...ns5OntologyEntityView(entity).transitions.map(transition => transition.transitionId)].map(transition => `${entity.entityId}.${transition}`)); }
  private usedByLabels() {
    const labels = new Map<string, string>();
    for (const journey of this.journeys()) {
      for (const step of journey.business.steps) labels.set(`${journey.journeyId}.${step.stepId}`, step.title);
    }
    for (const process of this.workflows()?.processes ?? []) {
      for (const task of process.tasks) labels.set(`${process.processId}.${task.taskId}`, task.description);
    }
    return labels;
  }

  private siblingsForGate(): Ns5SiblingModule[] { return this.workspace.siblings; }

  private async saveEdit() {
    if (!this.draft || !this.dirty || this.saving || this.version.startsWith('release:')) return;
    this.saving = true;
    try {
      if (this.loadingWorkspace || this.workspace.errors.length) throw new Error(this.workspace.errors.map(error => `${error.path}: ${error.message}`).join('\n') || 'Integration workspace is loading');
      const gate = await import('/_102035_/l2/solution/gates/integration70/gate.js');
      const result = gate.validateNs5Integration(this.draft.inbound, this.draft.outbound, this.draft.plugins, {
        moduleName: this.moduleName,
        actors: this.actors(),
        entities: this.entities().map(ns5OntologyEntityView),
        registryModuleNames: [this.moduleName, ...this.workspace.siblings.map(sibling => sibling.moduleName)],
        siblings: this.siblingsForGate(),
        siblingSystems: this.workspace.siblingSystems,
        sourcePrompt: this.data?.module?.sourcePrompt || '',
        journeySteps: this.journeys().map(journey => ({ journeyId: journey.journeyId, stepIds: journey.business.steps.map(step => step.stepId) })),
        processTasks: this.workflows()?.processes.map(process => ({ processId: process.processId, taskIds: process.tasks.map(task => task.taskId) })) || [],
      }, this.draft.connections || [], this.draft.externalSystems || []);
      this.gateIssues = result.issues;
      if (!result.ok) {
        this.editMessage = this.t('integration.gateBlocked');
        return;
      }
      await announceNewReleaseChange(this, { path: 'integration.defs.ts', jsonPath: '$', value: structuredClone(this.draft) });
      this.cancelEdit();
    } catch (error) {
      this.editMessage = this.t('integration.gateUnavailable', { message: error instanceof Error ? error.message : String(error) });
    } finally { this.saving = false; }
  }

  private renderIssues() {
    const oracle = integrationOracleIssues([...(this.data?.validation.issues || []), ...this.suppliedIssues]);
    const issues = [...new Map([...oracle, ...this.gateIssues].map(issue => [`${issue.code}:${issue.message}`, issue])).values()];
    if (!issues.length && !this.editMessage) return this.renderIntegrity();
    return html`${this.renderIntegrity()}<section class="nr-integration__issues" role="alert"><strong>${this.t('integration.issues')}</strong>${this.editMessage ? html`<p>${this.editMessage}</p>` : nothing}${issues.map(issue => html`<div class=${`is-${issue.severity}`}><code>${issue.code}</code><p>${issue.message}</p></div>`)}</section>`;
  }

  private renderIntegrity() {
    const checks = (this.data?.finalizeReport?.checks || []).filter(item => item.checkId === 'I11' || item.checkId === 'I12');
    if (!checks.length) return nothing;
    return html`<section class="nr-integration__integrity">${checks.map(check => html`<article class=${`is-${check.status}`}><span>${check.checkId}</span><strong>${this.t(`oracle.${check.checkId}`)}</strong><p>${this.t(`oracle.status.${check.status}`)}</p><small>${this.t('general.oracleCounts', { errors: check.errorCount, warnings: check.warningCount })}</small></article>`)}</section>`;
  }

  private renderItem(item: Ns5IntegrationItem, lane: IntegrationLane, index: number) {
    const arrival = lane === 'inbound' && Array.isArray(item.entityEffects);
    if (this.mode === 'edit' && this.draft) {
      const peer = lane === 'inbound' ? item.from || '' : item.to || '';

      const transitions = item.writes?.length === 1 ? this.entities().filter(entity => entity.entityId === item.writes![0]).flatMap(entity => ns5OntologyEntityView(entity).transitions) : [];
      return html`<article class="nr-integration__item is-edit">
        <header><div><span>${this.t(`integration.${lane}.singular`)}</span><code>${item.id}</code></div></header>
        <div class="nr-integration__form">
          <label><span>${this.t('integration.kind')}</span><select @change=${(event: Event) => this.updateItem(lane, index, { kind: (event.currentTarget as HTMLSelectElement).value as Ns5IntegrationItem['kind'] })}>${INTEGRATION_KINDS.map(kind => html`<option value=${kind} ?selected=${item.kind === kind}>${this.t(`integration.kind.${kind}`)}</option>`)}</select></label>
          <label><span>${lane === 'inbound' ? this.t('integration.from') : this.t('integration.to')}</span>${item.kind === 'external' ? html`<input .value=${peer} @input=${(event: Event) => this.updateItem(lane, index, lane === 'inbound' ? { from: (event.currentTarget as HTMLInputElement).value } : { to: (event.currentTarget as HTMLInputElement).value })}>` : html`<select @change=${(event: Event) => this.updateItem(lane, index, lane === 'inbound' ? { from: (event.currentTarget as HTMLSelectElement).value } : { to: (event.currentTarget as HTMLSelectElement).value })}>${lane === 'inbound' ? html`<option value="organization" ?selected=${peer === 'organization'}>${this.t('integration.organization')}</option>` : html`<option value="any" ?selected=${peer === 'any'}>${this.t('integration.any')}</option>`}${[...new Set([peer, ...this.workspace.siblings.map(sibling => sibling.moduleName)])].filter(value => value && value !== "any" && value !== "organization").map(value => html`<option value=${value} ?selected=${peer === value}>${value}</option>`)}</select>`}</label>
          <label><span>${this.t('integration.id')}</span><input readonly .value=${item.id}></label>
          <label><span>${this.t('integration.event')}</span><input readonly .value=${item.event || ''}></label>
          ${lane === 'inbound' ? (arrival ? this.renderInboundArrivalEditor(item, index) : html`
            <label><span>${this.t('integration.effect')}</span><select @change=${(event: Event) => {
              const value = (event.currentTarget as HTMLSelectElement).value;
              this.updateItem(lane, index, value
                ? { effect: value as Ns5IntegrationItem['effect'], transitionRef: undefined }
                : { effect: undefined, transitionRef: undefined });
            }}><option value="" ?selected=${!item.effect}>${this.t('integration.choose')}</option>${INTEGRATION_EFFECTS.map(effect => html`<option value=${effect} ?selected=${item.effect === effect}>${this.t(`integration.effect.${effect}`)}</option>`)}</select></label>
            <label><span>${this.t('integration.writes')}</span><select multiple @change=${(event: Event) => this.updateItem(lane, index, { writes: [...(event.currentTarget as HTMLSelectElement).selectedOptions].map(option => option.value) })}>${[...new Set([...(item.writes || []), ...this.entities().map(entity => entity.entityId)])].map(id => html`<option value=${id} ?selected=${item.writes?.includes(id)}>${this.entities().find(entity => entity.entityId === id)?.title || id}</option>`)}</select></label>
            ${item.effect === 'transition' ? html`<label><span>${this.t('integration.transition')}</span><select @change=${(event: Event) => this.updateItem(lane, index, { transitionRef: (event.currentTarget as HTMLSelectElement).value })}><option value="" ?selected=${!item.transitionRef}>${this.t('integration.choose')}</option>${[...new Set([...(item.transitionRef ? [item.transitionRef] : []), ...transitions.map(transition => transition.transitionId)])].map(id => html`<option value=${id} ?selected=${item.transitionRef === id}>${id}</option>`)}</select></label>` : nothing}
          `) : html`
            <label><span>${this.t('integration.on')}</span><select @change=${(event: Event) => this.updateItem(lane, index, { on: (event.currentTarget as HTMLSelectElement).value })}><option value="" ?selected=${!item.on}>${this.t('integration.choose')}</option>${[...new Set([...(item.on ? [item.on] : []), ...this.transitionOptions()])].map(option => html`<option value=${option} ?selected=${item.on === option}>${option}</option>`)}</select></label>
          `}
          ${arrival ? nothing : html`<label><span>${this.t('integration.entities')}</span><select multiple @change=${(event: Event) => this.updateItem(lane, index, { entityRefs: [...(event.currentTarget as HTMLSelectElement).selectedOptions].map(option => option.value) })}>${[...new Set([...item.entityRefs, ...this.entities().map(entity => entity.entityId)])].map(id => html`<option value=${id} ?selected=${item.entityRefs.includes(id)}>${this.entities().find(entity => entity.entityId === id)?.title || id}</option>`)}</select></label>`}
          <label class="is-wide"><span>${this.t('integration.itemDescription')}</span><textarea .value=${item.description} @input=${(event: Event) => this.updateItem(lane, index, { description: (event.currentTarget as HTMLTextAreaElement).value })}></textarea></label>
        </div>
      </article>`;
    }
    const trigger = lane === 'inbound' ? item.from : item.on;
    const destination = lane === 'inbound'
      ? (arrival ? ns5ArrivalEntityIds(item, 'inbound') : item.writes || item.entityRefs).join(', ')
      : item.to;
    return html`<article class="nr-integration__flow"><span>${trigger || this.t('integration.notDeclared')}</span><span aria-hidden="true">→</span><button type="button" @click=${() => this.select(`${lane}:${index}`)}>${item.event || item.id}${changedDot(this.changedItem(lane, item.id), this.t)}</button><span aria-hidden="true">→</span><span>${destination === 'any' ? this.t('integration.any') : destination || this.t('integration.notDeclared')}</span></article>`;
  }

  private renderLane(lane: IntegrationLane, items: Ns5IntegrationItem[]) {
    return html`<section class=${`nr-integration__lane lane-${lane}`}><header><span>${this.t(`integration.${lane}`)}</span><strong>${items.length}</strong></header><div>${items.map((item, index) => this.renderItem(item, lane, index))}${!items.length ? html`<p class="nr-integration__lane-empty">${this.t(`integration.${lane}Empty`)}</p>` : nothing}</div></section>`;
  }

  private pluginFit(pluginId: string) { return this.fit?.report.plugins?.find(item => item.pluginId === pluginId); }

  private renderPlugin(plugin: IntegrationPluginView, index: number) {
    if (this.mode === 'edit' && this.draft) {
      const current = this.draft.plugins[index];
      if (!current) return nothing;
      const options = [...new Set([...current.usedBy, ...this.usedByLabels().keys()])];
      return html`<article class="nr-integration__plugin is-edit"><header><label>${this.t('integration.plugin')}<input readonly .value=${current.pluginId}></label></header><label>${this.t('integration.usedBy')}<select multiple @change=${(event: Event) => this.updatePlugin(index, {usedBy: [...(event.currentTarget as HTMLSelectElement).selectedOptions].map(option => option.value)})}>${options.map(value => html`<option value=${value} ?selected=${current.usedBy.includes(value)}>${value}</option>`)}</select></label><label>${this.t('integration.itemDescription')}<textarea .value=${current.description} @input=${(event: Event) => this.updatePlugin(index, {description: (event.currentTarget as HTMLTextAreaElement).value})}></textarea></label></article>`;
    }
    const fit = this.pluginFit(plugin.pluginId);
    const unavailable = fit?.status === 'unavailable';
    const decision = unavailable ? (fit.state === 'declined' ? 'open' : 'declined') : null;
    const status = fit?.state === 'declined' ? 'integration.fit.declined'
      : fit ? `integration.fit.plugin.${fit.status}` : 'integration.notRecorded';
    const expanded = this.expandedPlugin === plugin.pluginId;
    return html`
      <article class="nr-integration__plugin">
        <button type="button" aria-expanded=${expanded} @click=${() => { this.expandedPlugin = expanded ? '' : plugin.pluginId; }}>
          <strong>${plugin.pluginId}</strong>${changedDot(this.changedItem('plugins', plugin.pluginId), this.t)}
          <span>${this.t(status)}</span>
        </button>
        ${expanded ? this.renderPluginDetails(plugin) : nothing}
        ${decision ? html`<button type="button" ?disabled=${this.fitActionsDisabled} @click=${() => this.runPluginDecision(plugin.pluginId, decision)}>
          ${this.t(`integration.fit.action.${decision}`)}
        </button>` : nothing}
      </article>
    `;
  }

  private renderPluginDetails(plugin: IntegrationPluginView) {
    const labels = this.usedByLabels();
    return html`
      <p>${plugin.description}</p>
      ${plugin.usedBy.length ? html`
        <section>
          <strong>${this.t('integration.usedBy')}</strong>
          <ul>${plugin.usedBy.map(id => html`<li>${labels.get(id) || html`<code>${id}</code>`}</li>`)}</ul>
        </section>
      ` : plugin.legacyEntityRefs.map(id => html`<code>${id}</code>`)}
      ${this.pluginFit(plugin.pluginId)?.status === 'unavailable' ? html`<p>${this.t('integration.fit.plugin.unavailableEffect')}</p>` : nothing}
    `;
  }

  private select(id: string) {
    if (this.saving || !canDiscardNewReleaseDraft(this)) return;
    if (this.version === 'asis' && this.currentArtifact()) { requestNewReleaseEdit(this, id); return; }
    this.cancelEdit(); this.selected = id;
    if (!this.version.startsWith('release:')) this.beginEdit();
    this.present();
  }
  private back() {
    if (this.saving || !canDiscardNewReleaseDraft(this)) return;
    this.cancelEdit(); this.selected = ''; requestNewReleasePresentation(this, 'graph'); this.present();
  }
  private present() {
    const view = this.view();
    const connectionNode = ({ connectionId, operationId, description }: Ns5IntegrationConnection) => ({
      id: `connection:${connectionId}:${operationId}`,
      label: `${connectionId}.${operationId}`,
      value: '',
      searchText: `${connectionId} ${operationId} ${description}`,
      changed: hasConnectionDiff(this.data?.diffs || [], connectionId, operationId),
      children: [],
    });
    const presentation: NewReleaseTabPresentation = {
      detail: !!this.selected, back: () => this.back(), select: id => { if (id.includes(':')) this.select(id); },
      nodes: [
        ...(['inbound', 'outbound', 'plugins'] as const).filter(lane => lane !== 'plugins' || view.plugins.length).map(lane => ({id: lane, label: this.t(`integration.${lane}`), value: '', children: view[lane].map((item, index) => ({id: `${lane}:${index}`, label: 'pluginId' in item ? item.pluginId : item.id, value: '', searchText: `${'event' in item ? item.event || '' : ''} ${item.description}`, changed: this.changedItem(lane, 'pluginId' in item ? item.pluginId : item.id), children: []}))})),
        {id: 'systems', label: this.t('integration.externalSystems'), value: '', children: view.externalSystems.map(system => ({id: `system:${system.id}`, label: system.title || system.id, value: system.description, searchText: `${system.id} ${system.title} ${system.description}`, changed: this.changedSystem(system.id), children: [
          {id: `settings:${system.id}`, label: this.t('integration.settings'), value: '', children: system.settings.map(setting => ({id: `setting:${system.id}:${setting.id}`, label: setting.title || setting.id, value: '', searchText: setting.description, changed: this.changedSystem(system.id), children: []}))},
          {id: `operations:${system.id}`, label: this.t('integration.operations'), value: '', children: system.operations.map(operation => {
            const connections = this.systemConnections(system, operation.operationId).map(connectionNode);
            return {id: `operation:${system.id}:${operation.operationId}`, label: operation.operationId, value: connections.length ? operation.description : '', searchText: operation.description, changed: this.changedSystem(system.id), children: connections};
          })},
        ]}))},
        {id: 'otherConnections', label: this.t('integration.otherConnections'), value: '', children: this.otherConnections().map(connectionNode)},
      ],
    };
    this.dispatchEvent(new CustomEvent('nr-view-state', {bubbles: true, composed: true, detail: presentation}));
  }

  private renderRequests() {
    const requests = [...this.workspace.received.map(item => ({ ...item, direction: 'received' as const })), ...this.workspace.sent.map(item => ({ ...item, direction: 'sent' as const }))];
    return html`<section class="nr-integration__requests"><header><div><span>${this.t('integration.requests')}</span><p>${this.t('integration.requestsDescription')}</p></div><strong>${requests.length}</strong></header><div class="nr-integration__request-list">${this.loadingWorkspace ? html`<p>${this.t('integration.requestsLoading')}</p>` : requests.map(request => html`<article class=${`is-${request.direction}`}><i></i><div><span>${request.direction === 'sent' ? this.t('integration.requestSent') : this.t('integration.requestReceived')}</span><strong>${request.value.eventId}</strong><p>${request.value.description}</p><code>${request.value.requestedBy} → ${request.targetModule === 'organization' ? request.value.to : request.targetModule}</code></div><b>${this.t('integration.requested')}</b></article>`)}${!this.loadingWorkspace && !requests.length ? html`<p>${this.t('integration.requestsEmpty')}</p>` : nothing}</div></section>`;
  }

  private get fitActionsDisabled() {
    return this.implementationActive || this.fitLoading || this.savingFit || this.version.startsWith('release:');
  }

  private async runFitAction(row: IntegrationFitRowView, decision?: 'declined' | 'open') {
    if (this.fitActionsDisabled || !this.fit?.rows.includes(row)) return;
    const { project, moduleName, version, fit } = this;
    const sameContext = () => this.isConnected && this.project === project && this.moduleName === moduleName && this.version === version;
    this.fitWriteError = false;
    if (!decision && row.state === 'remap') {
      this.dispatchEvent(new CustomEvent('nr-request-change', { bubbles: true, composed: true, detail: { text: row.action.request } }));
      return;
    }
    this.savingFit = true;
    try {
      if (decision) {
        await saveIntegrationFitDecision(project, fit.report, row.key, decision);
        if (sameContext()) await this.refreshFit?.();
      } else if (row.state === 'needsAdjust' && 'action' in row) {
        const { moduleName: target, request: text } = row.action;
        await recordIntegrationFitClick(project, moduleName, row);
        if (sameContext() && !this.implementationActive) {
          window.dispatchEvent(new CustomEvent('nr-open-module-request', { detail: { moduleName: target, text } }));
        }
      }
    } catch (error) {
      console.error('[newRelease] Integration adjustment could not be saved', error);
      if (sameContext()) this.fitWriteError = true;
    } finally {
      this.savingFit = false;
    }
  }

  private async runPluginDecision(pluginId: string, decision: 'declined' | 'open') {
    if (this.fitActionsDisabled || !this.fit) return;
    const { project, moduleName, version, fit } = this;
    const sameContext = () => this.isConnected && this.project === project && this.moduleName === moduleName && this.version === version;
    this.fitWriteError = false;
    this.savingFit = true;
    try {
      await saveIntegrationFitPluginDecision(project, fit.report, pluginId, decision);
      if (sameContext()) await this.refreshFit?.();
    } catch (error) {
      console.error('[newRelease] Integration plugin decision could not be saved', error);
      if (sameContext()) this.fitWriteError = true;
    } finally {
      this.savingFit = false;
    }
  }

  private renderFitRow(row: IntegrationFitRowView) {
    const primary = row.state === 'remap' ? 'remap' : row.state === 'needsAdjust' && 'action' in row ? 'adjust' : '';
    const t = this.t;
    const statusParams: Record<string, string> = row.state === 'fixedValue' || row.state === 'handled' ? { value: row.value }
      : { target: row.state === 'targetBusy' ? row.target : row.producer };
    return html`
      <li>
        <div><strong>${t('integration.fit.field')}</strong> <code>${row.field}</code></div>
        <div><strong>${t('integration.from')}</strong> <code>${row.from || t('integration.fit.emptyFrom')}</code></div>
        <div>
          ${t(`integration.fit.${row.state}`, statusParams)}
          ${'reason' in row ? html`<small>${t(`integration.fit.reason.${row.reason}`, { from: row.from, producer: row.producer, record: row.published ?? '' })}</small>` : nothing}
        </div>
        ${primary ? html`<button type="button" ?disabled=${this.fitActionsDisabled} @click=${() => void this.runFitAction(row)}>${t(`integration.fit.action.${primary}`)}</button>` : nothing}
      </li>
    `;
  }

  private renderFitAdjustments() {
    const groups = groupIntegrationAdjustments(this.fit?.rows ?? []);
    const i11Deferred = this.data?.validation.coverage.oracle.reason?.startsWith('I11 not checked here:') ?? false;
    if (!groups.length && !i11Deferred && !this.fitLoading && !this.fitReadError && !this.fitWriteError) return nothing;
    const t = this.t;
    return html`
      <section class="nr-integration__fit" aria-labelledby="nr-integration-fit-title" aria-busy=${this.fitLoading ? 'true' : 'false'}>
        <h2 id="nr-integration-fit-title">${t('integration.fit.title')}</h2>
        ${i11Deferred ? html`<p class="nr-integration__i11-note" role="status">${t('integration.fit.i11Deferred')}</p>` : nothing}
        ${this.fitReadError ? html`<p role="alert">${t('integration.fit.readError')}</p>` : nothing}
        ${this.fitWriteError ? html`<p role="alert">${t('integration.fit.writeError')}</p>` : nothing}
        ${groups.map(group => {
          const row = group.find(item => item.state !== 'fixedValue' && item.state !== 'handled') ?? group[0];
          const decision = row.state === 'declined' ? 'open'
            : group.some(item => item.state === 'remap' || (item.state === 'needsAdjust' && 'action' in item)) ? 'declined' : null;
          return html`
            <article>
              <header>
                <h3>${t('integration.fit.event', { event: row.event, producer: row.producer })}</h3>
                ${decision ? html`<button type="button" ?disabled=${this.fitActionsDisabled} @click=${() => void this.runFitAction(row, decision)}>${t(`integration.fit.action.${decision}`)}</button>` : nothing}
              </header>
              <ul>${group.map(item => this.renderFitRow(item))}</ul>
            </article>
          `;
        })}
      </section>
    `;
  }

  render() {
    const view = this.view();
    if (!this.sourceValue()) return html`<section class="nr-integration__empty"><h2>${this.t('integration.emptyTitle')}</h2><p>${this.t('integration.emptyBody')}</p>${this.renderIssues()}${this.renderRequests()}</section>`;
    if (view.schema === 'unknown') return html`<section class="nr-integration__unknown" role="alert"><h2>${this.t('integration.unknownTitle')}</h2><p>${this.t('integration.unknownBody', { version: view.schemaVersion || this.t('integration.notRecorded') })}</p><pre>${JSON.stringify(view.raw, null, 2)}</pre></section>`;
    const [lane, position] = this.selected.split(':');
    const index = Number(position);
    const item = lane === 'inbound' || lane === 'outbound' ? view[lane][index] : null;
    const plugin = lane === 'plugins' ? view.plugins[index] : null;
    const system = lane === 'system' ? view.externalSystems.find(value => value.id === position) : null;
    const connection = lane === 'connection' ? view.connections.find(value => value.connectionId === position && value.operationId === this.selected.split(':')[2]) : null;
    const detailSystem = system || (lane === 'setting' || lane === 'operation' ? view.externalSystems.find(value => value.id === position) : null);
    return html`<section class="nr-integration">
      ${this.selected ? nothing : this.renderFitAdjustments()}
      ${this.selected ? html`<section class="nr-integration__detail"><header><h2>${detailSystem?.title || connection?.connectionId || plugin?.pluginId || item?.event || item?.id}</h2>${view.schema === 'v2' && this.mode === 'view' && !this.version.startsWith('release:') && (!connection || (connection.direction === 'serve' && Array.isArray(connection.entityEffects))) ? html`<button type="button" @click=${this.beginEdit}>${this.t('integration.edit')}</button>` : nothing}</header>
        <fieldset ?disabled=${this.saving}>${item && (lane === 'inbound' || lane === 'outbound') ? (this.mode === 'edit' ? this.renderItem(item, lane, index) : this.renderItemDetail(item, lane)) : plugin ? (this.mode === 'edit' ? this.renderPlugin(plugin, index) : this.renderPluginDetails(plugin)) : detailSystem ? this.renderSystemDetail(detailSystem) : connection ? this.renderConnectionDetail(connection) : nothing}</fieldset>
        ${this.mode === 'edit' ? html`<footer class="nr-integration__edit-footer"><span>${this.t(this.dirty ? 'integration.unsaved' : 'integration.noChanges')}</span><div><button type="button" ?disabled=${this.saving} @click=${() => {if (canDiscardNewReleaseDraft(this)) this.cancelEdit();}}>${this.t('integration.cancel')}</button><button class="is-primary" type="button" ?disabled=${!this.dirty || this.saving} @click=${this.saveEdit}>${this.t('integration.save')}</button></div></footer>` : nothing}
      </section>` : html`<div class="nr-integration__lanes">${this.renderLane('inbound', view.inbound)}${this.renderLane('outbound', view.outbound)}</div>${view.plugins.length ? html`<section class="nr-integration__plugins"><header><span>${this.t('integration.plugins')}</span><strong>${view.plugins.length}</strong></header><div>${view.plugins.map((plugin, index) => this.renderPlugin(plugin, index))}</div></section>` : nothing}<section class="nr-integration__systems"><header><span>${this.t('integration.externalSystems')}</span><strong>${view.externalSystems.length}</strong></header><p>${this.t('integration.externalSystemsDescription')}</p><div class="nr-integration__system-list">${view.externalSystems.map(system => this.renderSystem(system))}${!view.externalSystems.length ? html`<p>${this.t('integration.externalSystemsEmpty')}</p>` : nothing}</div></section><section class="nr-integration__connections"><h3>${this.t('integration.otherConnections')}</h3>${this.otherConnections().map(connection => this.renderConnection(connection))}${!this.otherConnections().length ? html`<p>${this.t('integration.connectionsEmpty')}</p>` : nothing}</section>${this.renderRequests()}`}
      ${this.renderIssues()}
    </section>`;
  }
}

declare global { interface HTMLElementTagNameMap { 'new-release--widgets--integration-102035': NewReleaseIntegration102035; } }
