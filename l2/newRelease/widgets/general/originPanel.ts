/// <mls fileReference="_102035_/l2/newRelease/widgets/general/originPanel.ts" enhancement="_102027_/l2/enhancementLit" />

import { html, nothing, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { live } from 'lit/directives/live.js';
import { StateLitElement } from '/_102029_/l2/stateLitElement.js';
import type { CatalogOrigin } from '/_102035_/l2/newRelease/catalog/import.js';
import { readJson } from '/_102035_/l2/solution/fs.js';

const messages = {
  origin: ['Copied from {title}, version {version}, on {date}', 'Copiado de {title}, versão {version}, em {date}', 'Copiado de {title}, versión {version}, el {date}'],
  open: ['Open original catalog card', 'Abrir ficha original no catálogo', 'Abrir ficha original del catálogo'],
  close: ['Close original catalog card', 'Fechar ficha original do catálogo', 'Cerrar ficha original del catálogo'],
  loading: ['Loading…', 'Carregando…', 'Cargando…'],
  failed: ['The catalog request failed.', 'A solicitação ao catálogo falhou.', 'La solicitud al catálogo falló.'],
  invalid: ['The catalog returned an invalid card.', 'O catálogo devolveu uma ficha inválida.', 'El catálogo devolvió una ficha no válida.'],
  originError: ['Could not read the copy origin.', 'Não foi possível ler a origem da cópia.', 'No se pudo leer el origen de la copia.'],
  noDate: ['unknown date', 'data indisponível', 'fecha no disponible'],
  versions: ['Available versions', 'Versões disponíveis', 'Versiones disponibles'],
  rating: ['Catalog rating', 'Avaliação no catálogo', 'Valoración en el catálogo'],
  ratingValue: ['{average} out of 5 ({count})', '{average} de 5 ({count})', '{average} de 5 ({count})'],
  unrated: ['No ratings yet', 'Ainda sem avaliações', 'Aún sin valoraciones'],
  ownRating: ['Your organization’s rating', 'Avaliação da sua organização', 'Valoración de tu organización'],
  noOwnRating: ['Your organization has not rated this module.', 'Sua organização ainda não avaliou este módulo.', 'Tu organización aún no ha valorado este módulo.'],
  star: ['Rate {value} out of 5', 'Avaliar com {value} de 5', 'Valorar con {value} de 5'],
  rated: ['Rating saved.', 'Avaliação salva.', 'Valoración guardada.'],
  comment: ['Write a comment', 'Escrever um comentário', 'Escribir un comentario'],
  sendComment: ['Post comment', 'Publicar comentário', 'Publicar comentario'],
  commented: ['Comment posted.', 'Comentário publicado.', 'Comentario publicado.'],
  comments: ['Comments', 'Comentários', 'Comentarios'],
  emptyComments: ['No comments yet.', 'Ainda sem comentários.', 'Aún sin comentarios.'],
  reportItem: ['Report catalog item', 'Denunciar item do catálogo', 'Denunciar elemento del catálogo'],
  reportComment: ['Report comment', 'Denunciar comentário', 'Denunciar comentario'],
  reason: ['Reason', 'Motivo', 'Motivo'],
  chooseReason: ['Choose a reason', 'Escolha um motivo', 'Elige un motivo'],
  reportText: ['Details (optional)', 'Detalhes (opcional)', 'Detalles (opcional)'],
  sendReport: ['Send report', 'Enviar denúncia', 'Enviar denuncia'],
  cancel: ['Cancel', 'Cancelar', 'Cancelar'],
  reported: ['Report sent.', 'Denúncia enviada.', 'Denuncia enviada.'],
  spam: ['Spam', 'Spam', 'Spam'],
  offensive: ['Offensive content', 'Conteúdo ofensivo', 'Contenido ofensivo'],
  wrong_content: ['Incorrect content', 'Conteúdo incorreto', 'Contenido incorrecto'],
  copyright: ['Copyright', 'Direitos autorais', 'Derechos de autor'],
  security: ['Security', 'Segurança', 'Seguridad'],
  other: ['Other', 'Outro', 'Otro'],
} as const;

const stars = [1, 2, 3, 4, 5] as const;
const reasons = ['spam', 'offensive', 'wrong_content', 'copyright', 'security', 'other'] as const;
type Star = typeof stars[number];
type Reason = typeof reasons[number];
type Language = 'en' | 'pt' | 'es';
type ReportTarget = { targetType: 'item' | 'comment'; targetId: string };
type CatalogCall =
  | { action: 'catalogItem'; itemId: string; lang: Language }
  | { action: 'catalogStar'; itemId: string; stars: Star }
  | { action: 'catalogComment'; itemId: string; text: string; language: Language }
  | ({ action: 'catalogReport'; reason: Reason; text?: string } & ReportTarget);

interface CatalogRating {
  starsCount: number;
  starsAverage: number | null;
}

interface OriginalCard {
  item: CatalogRating & { id: string; title: string; summary: string; description: string };
  versions: { version: number }[];
  comments: { id: string; userName: string; text: string; createdAt: string }[];
  myStars: Star | null;
}

async function catalogExec<T>(project: number, call: CatalogCall): Promise<T | null> {
  const response = await fetch('/exec', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ project, ...call }),
  });
  const result = await response.json().catch(() => null) as (T & { statusCode?: number; msg?: string; error?: string }) | null;
  if (!response.ok || (typeof result?.statusCode === 'number' && result.statusCode >= 300)) {
    const targetId = 'targetId' in call ? call.targetId : call.itemId;
    const reason = result?.msg || result?.error || '';
    const escapedId = targetId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    throw new Error(targetId ? reason.replace(new RegExp(` ?${escapedId}`, 'gi'), '') : reason);
  }
  return result;
}

@customElement('new-release--origin-panel-102035')
export class OriginPanel102035 extends StateLitElement {
  @property({ attribute: false }) project = 0;
  @property({ attribute: false }) moduleName = '';
  @property({ attribute: false }) language = 'en';
  @state() private origin?: CatalogOrigin;
  @state() private card?: OriginalCard;
  @state() private busy = false;
  @state() private error?: string;
  @state() private notice?: 'rated' | 'commented' | 'reported';
  @state() private comment = '';
  @state() private report?: ReportTarget;
  @state() private reason: Reason | '' = '';
  @state() private reportText = '';

  createRenderRoot() { return this; }

  protected willUpdate(changed: PropertyValues<this>): void {
    super.willUpdate(changed);
    if (changed.has('project') || changed.has('moduleName')) void this.loadOrigin();
  }

  private get locale(): Language {
    const base = this.language.toLowerCase().split('-')[0];
    return base === 'pt' || base === 'es' ? base : 'en';
  }

  private message(key: keyof typeof messages, values: Record<string, string | number> = {}) {
    return messages[key][this.locale === 'pt' ? 1 : this.locale === 'es' ? 2 : 0]
      .replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? ''));
  }

  private date(value: string) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? this.message('noDate') : date.toLocaleDateString(this.locale);
  }

  private async loadOrigin() {
    const { project, moduleName } = this;
    if (!project || !moduleName) return;
    try {
      const origin = await readJson<CatalogOrigin>({ project, level: 4, folder: `${moduleName}/pipeline/catalog`, shortName: 'origin', extension: '.json' });
      if (origin?.item && origin.title && this.project === project && this.moduleName === moduleName) this.origin = origin;
    } catch {
      this.error = this.message('originError');
    }
  }

  private async run(action: () => Promise<void>) {
    if (this.busy) return;
    this.busy = true;
    this.error = undefined;
    this.notice = undefined;
    try {
      await action();
    } catch (error) {
      this.error = error instanceof Error && error.message ? error.message : this.message('failed');
    } finally {
      this.busy = false;
    }
  }

  private async loadCard(itemId: string) {
    const card = await catalogExec<OriginalCard>(this.project, { action: 'catalogItem', itemId, lang: this.locale });
    if (card?.item?.id !== itemId || !Array.isArray(card.versions) || !Array.isArray(card.comments)) {
      throw new Error(this.message('invalid'));
    }
    this.card = card;
  }

  private openCard = () => {
    if (!this.origin || this.busy) return;
    if (this.card) {
      this.card = undefined;
      this.error = undefined;
      this.notice = undefined;
      this.cancelReport();
      return;
    }
    const itemId = this.origin.item;
    return this.run(() => this.loadCard(itemId));
  };

  private rate(stars: Star) {
    const card = this.card;
    if (!card || stars === card.myStars) return;
    return this.run(async () => {
      const rating = await catalogExec<CatalogRating>(this.project, { action: 'catalogStar', itemId: card.item.id, stars });
      if (typeof rating?.starsCount !== 'number') throw new Error(this.message('invalid'));
      this.card = { ...card, item: { ...card.item, ...rating }, myStars: stars };
      this.notice = 'rated';
    });
  }

  private postComment = (event: Event) => {
    event.preventDefault();
    const text = this.comment.trim();
    if (!this.card || !text) return;
    const itemId = this.card.item.id;
    return this.run(async () => {
      await catalogExec(this.project, { action: 'catalogComment', itemId, text, language: this.locale });
      this.comment = '';
      this.notice = 'commented';
      await this.loadCard(itemId);
    });
  };

  private startReport(targetType: ReportTarget['targetType'], targetId: string) {
    this.cancelReport();
    this.report = { targetType, targetId };
  }

  private cancelReport = () => {
    this.report = undefined;
    this.reason = '';
    this.reportText = '';
  };

  private postReport = (event: Event) => {
    event.preventDefault();
    const { report, reason } = this;
    if (!report || !reason) return;
    return this.run(async () => {
      const text = this.reportText.trim();
      await catalogExec(this.project, { action: 'catalogReport', ...report, reason, ...(text ? { text } : {}) });
      this.cancelReport();
      this.notice = 'reported';
    });
  };

  private renderReport(targetId: string) {
    if (this.report?.targetId !== targetId) return nothing;
    return html`
      <form class="origin-panel__form" @submit=${this.postReport}>
        <label>${this.message('reason')}
          <select required .value=${live(this.reason)} ?disabled=${this.busy}
            @change=${(event: Event) => { this.reason = (event.target as HTMLSelectElement).value as Reason | ''; }}>
            <option value="">${this.message('chooseReason')}</option>
            ${reasons.map(reason => html`<option value=${reason}>${this.message(reason)}</option>`)}
          </select>
        </label>
        <label>${this.message('reportText')}
          <textarea maxlength="2000" rows="2" .value=${live(this.reportText)} ?disabled=${this.busy}
            @input=${(event: Event) => { this.reportText = (event.target as HTMLTextAreaElement).value; }}></textarea>
        </label>
        <div class="origin-panel__actions">
          <button class="nr-button" type="submit" ?disabled=${this.busy || !this.reason}>${this.message('sendReport')}</button>
          <button class="nr-button" type="button" ?disabled=${this.busy} @click=${this.cancelReport}>${this.message('cancel')}</button>
        </div>
      </form>
    `;
  }

  private renderCard(card: OriginalCard) {
    const { item } = card;
    return html`
      <div class="origin-panel__card">
        <h3>${item.title}</h3>
        ${item.summary ? html`<p>${item.summary}</p>` : nothing}
        ${item.description && item.description !== item.summary ? html`<p>${item.description}</p>` : nothing}
        ${card.versions.length ? html`<p>${this.message('versions')} · ${card.versions.map(entry => entry.version).join(', ')}</p>` : nothing}
        <p>${this.message('rating')} · ${item.starsAverage == null ? this.message('unrated')
          : this.message('ratingValue', { average: new Intl.NumberFormat(this.locale).format(item.starsAverage), count: item.starsCount })}</p>
        <div class="origin-panel__actions" role="group" aria-label=${this.message('ownRating')}>
          ${stars.map(star => html`<button type="button" class="nr-button origin-panel__star"
            aria-label=${this.message('star', { value: star })} aria-pressed=${card.myStars === star}
            ?disabled=${this.busy} @click=${() => this.rate(star)}>${star} ★</button>`)}
        </div>
        <p>${card.myStars == null ? this.message('noOwnRating') : `${this.message('ownRating')} · ${card.myStars}/5`}</p>
        <button class="nr-button" type="button" ?disabled=${this.busy} @click=${() => this.startReport('item', item.id)}>${this.message('reportItem')}</button>
        ${this.renderReport(item.id)}

        <h4>${this.message('comments')}</h4>
        ${card.comments.length ? html`<ul class="origin-panel__comments">${card.comments.map(comment => html`
          <li>
            <p><strong>${comment.userName}</strong> <small>${this.date(comment.createdAt)}</small></p>
            <p>${comment.text}</p>
            <button class="nr-button" type="button" ?disabled=${this.busy} @click=${() => this.startReport('comment', comment.id)}>${this.message('reportComment')}</button>
            ${this.renderReport(comment.id)}
          </li>`)}</ul>` : html`<p>${this.message('emptyComments')}</p>`}
        <form class="origin-panel__form" @submit=${this.postComment}>
          <label>${this.message('comment')}
            <textarea required maxlength="2000" rows="3" .value=${live(this.comment)} ?disabled=${this.busy}
              @input=${(event: Event) => { this.comment = (event.target as HTMLTextAreaElement).value; }}></textarea>
          </label>
          <button class="nr-button" type="submit" ?disabled=${this.busy || !this.comment.trim()}>${this.message('sendComment')}</button>
        </form>
      </div>
    `;
  }

  render() {
    if (!this.origin) return this.error ? html`<p role="alert">${this.error}</p>` : nothing;
    const { title, version, date } = this.origin;
    return html`
      <section class="origin-panel" aria-busy=${this.busy}>
        <p><strong>${this.message('origin', { title, version, date: this.date(date) })}</strong></p>
        <button class="nr-button" type="button" aria-expanded=${!!this.card} ?disabled=${this.busy}
          @click=${this.openCard}>${this.message(this.card ? 'close' : 'open')}</button>
        ${this.card ? this.renderCard(this.card) : nothing}
        ${this.busy ? html`<p role="status">${this.message('loading')}</p>` : nothing}
        ${this.notice ? html`<p role="status">${this.message(this.notice)}</p>` : nothing}
        ${this.error ? html`<p role="alert">${this.error}</p>` : nothing}
      </section>
    `;
  }
}
