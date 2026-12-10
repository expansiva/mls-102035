/// <mls fileReference="_102035_/l2/newRelease/widgets/improve/improve.ts" enhancement="_102027_/l2/enhancementLit" />

import { html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { StateLitElement } from '/_102029_/l2/stateLitElement.js';
import type { NewReleaseVersion } from '/_102035_/l2/newRelease/helpers/context.js';
import type { NewReleaseTranslate } from '/_102035_/l2/newRelease/helpers/i18n.js';
import {
  canDiscardNewReleaseDraft,
  requestNewReleaseEdit,
} from '/_102035_/l2/newRelease/editContract.js';
import {
  improveDecisionIntent,
  presentImprove,
  toggleImproveSelection,
  type ImproveArtifactInput,
  type ImproveFrozenDecisionInput,
  type ImproveView,
} from '/_102035_/l2/newRelease/widgets/improve/improveModel.js';

export const IMPROVE_INTENT_EVENT = 'nr-improve-intent';

@customElement('new-release--widgets--improve-102035')
export class NewReleaseImprove102035 extends StateLitElement {
  @property({ type: Number }) project = 0;
  @property({ type: String, attribute: 'module-name' }) moduleName = '';
  @property({ type: String }) version: NewReleaseVersion = 'asis';
  @property({ attribute: false }) t: NewReleaseTranslate = key => key;
  @property({ attribute: false }) artifact: ImproveArtifactInput | null = null;
  @property({ attribute: false }) frozenDecisions: ImproveFrozenDecisionInput[] | null = null;
  @property({ attribute: false }) selectedIds?: readonly string[];
  @property({ attribute: false }) dismissedIds?: readonly string[];
  @property({ type: Boolean }) implementationActive = false;
  @property({ type: Boolean }) canEdit = true;

  createRenderRoot() { return this; }

  private view(): ImproveView {
    return presentImprove(this.artifact, {
      version: this.version,
      canEdit: this.canEdit,
      implementationActive: this.implementationActive,
      frozenDecisions: this.frozenDecisions,
      ...(this.selectedIds !== undefined ? { selectedIds: this.selectedIds } : {}),
      ...(this.dismissedIds !== undefined ? { dismissedIds: this.dismissedIds } : {}),
    });
  }

  private emitIntent(action: 'selected' | 'dismissed' | 'reopened', suggestionIds: string[]) {
    this.dispatchEvent(new CustomEvent(IMPROVE_INTENT_EVENT, {
      bubbles: true,
      composed: true,
      detail: improveDecisionIntent(action, suggestionIds),
    }));
  }

  private beginDecide() {
    if (this.implementationActive || !this.canEdit) return;
    if (this.version === 'asis') {
      if (canDiscardNewReleaseDraft(this)) requestNewReleaseEdit(this, 'improve');
    }
  }

  private onToggle(id: string) {
    const view = this.view();
    if (!view.canDecide) {
      this.beginDecide();
      return;
    }
    const next = toggleImproveSelection(view, id);
    this.emitIntent('selected', next);
  }

  private onDismiss(id: string) {
    const view = this.view();
    if (!view.canDecide) {
      this.beginDecide();
      return;
    }
    const row = view.rows.find(item => item.id === id);
    if (!row || row.classification === 'generatorDefect') return;
    this.emitIntent('dismissed', [id]);
  }

  render() {
    const view = this.view();
    if (view.empty) {
      return html`<section class="nr-improve" data-empty="true">${this.t('improve.empty')}</section>`;
    }
    return html`<section class="nr-improve">
      ${view.rows.map(row => html`<article class="nr-improve__row" data-id=${row.id} data-priority=${row.priority} data-selectable=${row.selectable}>
        <h3>${row.title}</h3>
        <p data-field="priority">${row.priority}</p>
        <p data-field="value">${row.value}</p>
        <p data-field="origin">${row.origin}</p>
        <p data-field="evidence">${row.evidence.join(', ')}</p>
        <p data-field="history">${row.history.map(entry => entry.action).join(', ')}</p>
        ${row.snapshotOrigin ? html`<p data-field="snapshot">${row.snapshotOrigin} ${row.snapshotVerdict || ''} ${row.snapshotResult || ''}</p>` : nothing}
        ${row.selectable ? html`<button type="button" data-action="select" ?disabled=${!view.canDecide && this.version !== 'asis'} @click=${() => this.onToggle(row.id)}>${row.selected ? this.t('improve.selected') : this.t('improve.select')}</button>` : nothing}
        ${row.classification === 'moduleGap' ? html`<button type="button" data-action="dismiss" @click=${() => this.onDismiss(row.id)}>${row.dismissed ? this.t('improve.dismissed') : this.t('improve.dismiss')}</button>` : nothing}
      </article>`)}
      <p data-field="calculable">${view.calculableIds.join(',')}</p>
    </section>`;
  }
}
