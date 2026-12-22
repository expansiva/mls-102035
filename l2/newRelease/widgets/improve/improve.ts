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
export const IMPROVE_CALCULATE_EVENT = 'nr-improve-calculate';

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
  @property({ type: Boolean }) canCalculate = false;
  @property({ type: Boolean }) calculating = false;
  @property({ type: Boolean }) writing = false;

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
    if (this.writing) return;
    const view = this.view();
    if (!view.canDecide) {
      this.beginDecide();
      return;
    }
    const next = toggleImproveSelection(view, id);
    this.emitIntent('selected', next);
  }

  private onDismiss(id: string) {
    if (this.writing) return;
    const view = this.view();
    if (!view.canDecide) {
      this.beginDecide();
      return;
    }
    const row = view.rows.find(item => item.id === id);
    if (!row?.selectable || row.dismissed) return;
    this.emitIntent('dismissed', [id]);
  }

  private canEmitCalculate(view: ImproveView) {
    const historical = this.version.startsWith('release:') || Array.isArray(this.frozenDecisions);
    return this.canCalculate && this.canEdit && !this.writing && !this.implementationActive
      && !this.calculating && !historical && view.selectedIds.length > 0;
  }

  private onCalculate() {
    const view = this.view();
    if (!this.canEmitCalculate(view)) return;
    this.dispatchEvent(new CustomEvent(IMPROVE_CALCULATE_EVENT, {
      bubbles: true,
      composed: true,
      detail: {
        project: this.project,
        moduleName: this.moduleName,
        version: this.version,
        selectedIds: [...view.selectedIds],
      },
    }));
  }

  private onReopen(id: string) {
    if (this.writing) return;
    const view = this.view();
    if (!view.canDecide) {
      this.beginDecide();
      return;
    }
    const row = view.rows.find(item => item.id === id);
    if (!row?.dismissed) return;
    this.emitIntent('reopened', [id]);
  }

  private label(key: string, fallback: string) {
    const text = this.t(key);
    return text && text !== key ? text : fallback;
  }

  private priorityLabel(priority: string) {
    return this.label(`improve.priority.${priority}`, priority);
  }

  private historyLabel(action: string | undefined) {
    if (!action) return '';
    return this.label(`improve.history.${action}`, action);
  }

  render() {
    const view = this.view();
    const historical = this.version.startsWith('release:') || Array.isArray(this.frozenDecisions);
    if (view.empty) {
      return html`<section class="nr-improve" data-empty="true" data-state="empty">${this.t('improve.empty')}</section>`;
    }
    return html`<section class="nr-improve" data-readonly=${historical ? 'true' : 'false'} data-state=${historical ? 'historical' : 'current'} data-writing=${this.writing ? 'true' : 'false'}>
      ${view.rows.map(row => {
        const state = row.dismissed ? 'dismissed' : row.selected ? 'selected' : 'open';
        const historyText = row.history.map(entry => entry.action === 'selected' && entry.origin === 'automatic'
          ? this.t(entry.occurredAt ? 'improve.history.automaticDated' : 'improve.history.automatic', entry.occurredAt ? { date: entry.occurredAt } : {})
          : this.historyLabel(entry.action)).filter(Boolean).join(', ');
        return html`<article class="nr-improve__row" data-id=${row.id} data-priority=${row.priority} data-state=${state} data-selectable=${row.selectable}>
        <h3>${row.title}</h3>
        <p data-field="priority">${this.priorityLabel(row.priority)}${row.basis ? html` <span data-field="basis">${this.label(`improve.basis.${row.basis}`, row.basis)}</span>` : nothing}</p>
        ${row.value && row.value !== row.motivation && row.value !== row.proposedChange ? html`<p data-field="value">${row.value}</p>` : nothing}
        ${row.motivation ? html`<p data-field="motivation">${this.t('improve.motivation')}: ${row.motivation}</p>` : nothing}
        ${row.proposedChange ? html`<p data-field="proposedChange">${this.t('improve.proposedChange')}: ${row.proposedChange}</p>` : nothing}
        ${historyText ? html`<p data-field="history">${historyText}</p>` : nothing}
        ${row.status === 'implemented' ? html`<p data-field="attended">${this.t('improve.attended')}${row.implemented?.releaseRef ? ` ${row.implemented.releaseRef}` : ''}${row.implemented?.occurredAt ? ` ${row.implemented.occurredAt}` : ''}</p>` : nothing}
        ${row.selected ? html`<p data-field="decision">${this.t('improve.selected')}</p>` : nothing}
        ${row.dismissed ? html`<p data-field="decision">${this.t('improve.dismissed')}</p>` : nothing}
        ${row.snapshotOrigin ? html`<p data-field="snapshot">${this.label(`improve.origin.${row.snapshotOrigin}`, row.snapshotOrigin)} ${row.snapshotVerdict ? this.label(`improve.verdict.${row.snapshotVerdict}`, row.snapshotVerdict) : ''} ${row.snapshotResult || ''}</p>` : nothing}
        ${!historical && row.selectable && !row.dismissed ? html`<button type="button" data-action="select" ?disabled=${this.writing || (!view.canDecide && this.version !== 'asis')} @click=${() => this.onToggle(row.id)}>${row.selected ? this.t('improve.selected') : this.t('improve.select')}</button>` : nothing}
        ${!historical && row.selectable && !row.dismissed ? html`<button type="button" data-action="dismiss" ?disabled=${this.writing || (!view.canDecide && this.version !== 'asis')} @click=${() => this.onDismiss(row.id)}>${this.t('improve.dismiss')}</button>` : nothing}
        ${!historical && row.dismissed ? html`<button type="button" data-action="reopen" ?disabled=${this.writing || (!view.canDecide && this.version !== 'asis')} @click=${() => this.onReopen(row.id)}>${this.t('improve.reopen')}</button>` : nothing}
      </article>`;
      })}
      ${!historical && this.implementationActive ? html`<p data-field="implementationActive">${this.t('improve.implementationActive')}</p>` : nothing}
      ${!historical ? html`<button type="button" data-action="calculate" ?disabled=${!this.canEmitCalculate(view)} @click=${() => this.onCalculate()}>${this.t(this.calculating ? 'improve.calculating' : 'improve.calculate')}</button>` : nothing}
    </section>`;
  }
}
