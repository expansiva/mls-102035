/// <mls fileReference="_102035_/l2/newRelease/widgets/pending/pending.ts" enhancement="_102027_/l2/enhancementLit" />

import { html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { StateLitElement } from '/_102029_/l2/stateLitElement.js';
import type { NewReleaseTranslate } from '/_102035_/l2/newRelease/helpers/i18n.js';
import type { ModuleLogLayer } from '/_102035_/l2/solution/log/types.js';
import type {
  PendingAction,
  PendingRow,
  PendingView,
} from '/_102035_/l2/newRelease/widgets/pending/pendingModel.js';
import { pendingRetryPayload } from '/_102035_/l2/newRelease/helpers/pendingRetry.js';

/** The screen listens and sends. This component only names the row it would retry. */
export const PENDING_RETRY_EVENT = 'nr-pending-retry';

export interface PendingRetryIntent {
  command: string;
  agent: string;
  rowId: string;
}

@customElement('new-release--widgets--pending-102035')
export class NewReleasePending102035 extends StateLitElement {
  @property({ attribute: false }) t: NewReleaseTranslate = key => key;
  @property({ attribute: false }) view: PendingView | null = null;
  /** Module shown on the screen. A stored command for any other module has no button. */
  @property({ type: String }) moduleName = '';
  /** Screen lock: generation in progress, an open request, or a historical version. */
  @property({ type: Boolean }) retryLocked = false;
  /** The last send failed. The text is the translated `pending.retry.error`, never the raw failure. */
  @property({ type: Boolean }) retryFailed = false;

  createRenderRoot() { return this; }

  /**
   * One button per shared command, on the first row whose command s3a accepts.
   * An earlier row with an agent outside the chain does not hide a later valid row.
   */
  private buttonOwner(view: PendingView): Map<string, string> {
    const byId = new Map(view.rows.map(row => [row.id, row]));
    const owner = new Map<string, string>();
    for (const group of view.retryGroups) {
      const rowId = group.rowIds.find(id => {
        const row = byId.get(id);
        return !!row && (row.kind === 'line' || row.kind === 'orphan')
          && pendingRetryPayload(group.command, row.agent, this.moduleName) !== null;
      });
      if (rowId) owner.set(rowId, group.command);
    }
    return owner;
  }

  private actionKey(action: PendingAction): string {
    if (action === 'retry') return 'pending.action.retry';
    if (action === 'askAgain') return 'pending.action.askAgain';
    if (action === 'adjustRequest') return 'pending.action.adjustRequest';
    return 'pending.action.ourDefect';
  }

  private layerKey(layer: ModuleLogLayer): string {
    return `pending.layer.${layer}`;
  }

  /** A button exists only when s3a accepts this row's command for the module on screen. */
  private accepted(row: Extract<PendingRow, { action: PendingAction }>, command: string | undefined): command is string {
    return row.action === 'retry'
      && !!command
      && pendingRetryPayload(command, row.agent, this.moduleName) !== null;
  }

  private onRetry(event: Event) {
    if (this.retryLocked) return;
    const button = event.currentTarget as HTMLButtonElement;
    const command = button.dataset.command ?? '';
    const agent = button.dataset.agent ?? '';
    const rowId = button.dataset.rowId ?? '';
    if (!rowId || pendingRetryPayload(command, agent, this.moduleName) === null) return;
    const detail: PendingRetryIntent = { command, agent, rowId };
    this.dispatchEvent(new CustomEvent<PendingRetryIntent>(PENDING_RETRY_EVENT, {
      bubbles: true,
      composed: true,
      detail,
    }));
  }

  /** A row whose command has its button on another row says so: it is not a defect. */
  private renderAction(row: Extract<PendingRow, { action: PendingAction }>, owner: ReadonlyMap<string, string>) {
    const command = owner.get(row.id);
    if (this.accepted(row, command)) {
      return html`<button type="button" data-action="retry" data-row-id=${row.id} data-command=${command} data-agent=${row.agent} ?disabled=${this.retryLocked} @click=${(event: Event) => this.onRetry(event)}>${this.t('pending.action.retry')}</button>`;
    }
    if (row.action === 'retry' && row.command && [...owner.values()].includes(row.command)) {
      // No "above": a row with an agent outside the chain may come before the one that has the button.
      return html`<p data-field="action" data-action="sameButton">${this.t('pending.action.sameButton')}</p>`;
    }
    const shown = row.action === 'retry' ? 'ourDefect' : row.action;
    return html`<p data-field="action" data-action=${shown}>${this.t(row.action === 'retry' ? 'pending.action.ourDefect' : this.actionKey(row.action))}</p>`;
  }

  private renderRow(row: PendingRow, owner: ReadonlyMap<string, string>) {
    if (row.kind === 'readError') {
      return html`<article class="nr-pending__row" data-id=${row.id} data-kind="readError" data-layer=${row.layer}>
        <p data-field="layer">${this.t(this.layerKey(row.layer))}</p>
        <h3>${this.t('pending.readError')}</h3>
        <p data-field="path">${row.path}</p>
      </article>`;
    }
    if (row.kind === 'running') {
      return html`<article class="nr-pending__row" data-id=${row.id} data-kind="running" data-layer=${row.layer} data-unverified=${row.unverified ? 'true' : 'false'}>
        <p data-field="layer">${this.t(this.layerKey(row.layer))}</p>
        <h3>${this.t('pending.generating')}</h3>
        <p data-field="agent">${row.agent}</p>
        ${row.unverified ? html`<p data-field="unverified">${this.t('pending.unverified')}</p>` : nothing}
      </article>`;
    }
    if (row.kind === 'orphan') {
      return html`<article class="nr-pending__row" data-id=${row.id} data-kind="orphan" data-layer=${row.layer} data-type="abend">
        <p data-field="layer">${this.t(this.layerKey(row.layer))}</p>
        <h3>${this.t('pending.orphan')}</h3>
        <p data-field="agent">${row.agent}</p>
        ${this.renderAction(row, owner)}
      </article>`;
    }
    return html`<article class="nr-pending__row" data-id=${row.id} data-kind="line" data-layer=${row.layer} data-type=${row.type}>
      <p data-field="layer">${this.t(this.layerKey(row.layer))}</p>
      <h3 data-field="what">${row.what}</h3>
      <p data-field="where">${this.t('pending.where')}: ${row.where}</p>
      <p data-field="why">${this.t('pending.why')}: ${row.why}</p>
      ${this.renderAction(row, owner)}
    </article>`;
  }

  render() {
    const view = this.view;
    if (!view?.hasLog) return nothing;
    if (view.empty) {
      return html`<section class="nr-pending" data-empty="true">${this.t('pending.empty')}</section>`;
    }
    const owner = this.buttonOwner(view);
    return html`<section class="nr-pending" data-empty="false" data-generating=${view.generating ? 'true' : 'false'} data-retry-locked=${this.retryLocked ? 'true' : 'false'}>
      ${this.retryFailed ? html`<p data-field="retry-error" role="alert">${this.t('pending.retry.error')}</p>` : nothing}
      ${view.rows.map(row => this.renderRow(row, owner))}
    </section>`;
  }
}
