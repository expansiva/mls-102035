/// <mls fileReference="_102035_/l2/newRelease/widgets/general/catalogPanel.ts" enhancement="_102027_/l2/enhancementLit" />

import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { live } from 'lit/directives/live.js';
import { StateLitElement } from '/_102029_/l2/stateLitElement.js';
import { buildCatalogCard, CATALOG_CATEGORIES, type CatalogCardInput, type CatalogCardOverride, type CatalogCategory } from '/_102035_/l2/newRelease/catalog/card.js';
import { catalogExport, CatalogExportError, loadCatalogCard, saveCatalogCard, type CatalogExportRecord, type CatalogProposedCard } from '/_102035_/l2/newRelease/catalog/client.js';
import { CatalogPackRefusal } from '/_102035_/l2/newRelease/catalog/pack.js';
import { historicalReleaseId, type NewReleaseVersion } from '/_102035_/l2/newRelease/helpers/context.js';
import { readJson } from '/_102035_/l2/solution/fs.js';
import type { Ns5ModuleArtifact } from '/_102035_/l2/solution/types.js';

const messages = {
  title: ['Module catalog', 'Catálogo de módulos', 'Catálogo de módulos'],
  edit: ['Catalog card', 'Ficha do catálogo', 'Ficha del catálogo'],
  fillCard: ['Fill in, choose a category and save the card in the General tab to export.', 'Preencha a ficha, escolha uma categoria e salve na aba Geral para exportar.', 'Completa la ficha, elige una categoría y guárdala en la pestaña General para exportar.'],
  view: ['View exported module', 'Ver módulo exportado', 'Ver módulo exportado'],
  send: ['Send for approval', 'Enviar para aprovação', 'Enviar para aprobación'],
  save: ['Save card', 'Salvar ficha', 'Guardar ficha'],
  saved: ['Card saved.', 'Ficha salva.', 'Ficha guardada.'],
  sent: ['Export sent.', 'Exportação enviada.', 'Exportación enviada.'],
  loading: ['Loading…', 'Carregando…', 'Cargando…'],
  cardFailed: ['Could not load the card.', 'Não foi possível carregar a ficha.', 'No se pudo cargar la ficha.'],
  saveFailed: ['Could not save the card.', 'Não foi possível salvar a ficha.', 'No se pudo guardar la ficha.'],
  exportFailed: ['Could not export the module.', 'Não foi possível exportar o módulo.', 'No se pudo exportar el módulo.'],
  invalidData: ['The catalog returned an invalid response.', 'O catálogo devolveu uma resposta inválida.', 'El catálogo devolvió una respuesta no válida.'],
  historyFailed: ['Could not load export history.', 'Não foi possível carregar o histórico de exportação.', 'No se pudo cargar el historial de exportación.'],
  locked: ['Sharing is unavailable during implementation.', 'O compartilhamento fica indisponível durante a implementação.', 'No se puede compartir durante la implementación.'],
  badSlug: ['The module name must produce a catalog address with 2–64 lowercase letters, digits or hyphens.', 'O nome do módulo deve gerar um endereço com 2 a 64 letras minúsculas, números ou hífens.', 'El nombre del módulo debe generar una dirección de 2 a 64 letras minúsculas, números o guiones.'],
  chooseCategory: ['Choose a category.', 'Escolha uma categoria.', 'Elige una categoría.'],
  titleRequired: ['Enter a title.', 'Informe um título.', 'Introduce un título.'],
  countriesRequired: ['Enter at least one country.', 'Informe pelo menos um país.', 'Introduce al menos un país.'],
  languagesRequired: ['Enter at least one language.', 'Informe pelo menos um idioma.', 'Introduce al menos un idioma.'],
  cardTitle: ['Title', 'Título', 'Título'],
  summary: ['Summary', 'Resumo', 'Resumen'],
  description: ['Description', 'Descrição', 'Descripción'],
  keywords: ['Keywords', 'Palavras-chave', 'Palabras clave'],
  category: ['Category', 'Categoria', 'Categoría'],
  countries: ['Countries', 'Países', 'Países'],
  languages: ['Languages', 'Idiomas', 'Idiomas'],
  slug: ['Catalog address', 'Endereço no catálogo', 'Dirección del catálogo'],
  sourceLanguage: ['Source language', 'Idioma de origem', 'Idioma de origen'],
  dependencies: ['Dependencies', 'Dependências', 'Dependencias'],
  l4SchemaVersion: ['L4 schema version', 'Versão do esquema L4', 'Versión del esquema L4'],
  rejectionReason: ['Rejection reason', 'Motivo da recusa', 'Motivo del rechazo'],
  commaSeparated: ['Separate values with commas.', 'Separe os valores por vírgulas.', 'Separa los valores con comas.'],
  communication: ['Communication', 'Comunicação', 'Comunicación'],
  finance: ['Finance', 'Finanças', 'Finanzas'],
  sales: ['Sales', 'Vendas', 'Ventas'],
  operations: ['Operations', 'Operações', 'Operaciones'],
  people: ['People', 'Pessoas', 'Personas'],
  content: ['Content', 'Conteúdo', 'Contenido'],
  integration: ['Integration', 'Integração', 'Integración'],
  other: ['Other', 'Outro', 'Otro'],
  pending: ['Awaiting approval', 'Aguardando aprovação', 'Pendiente de aprobación'],
  approved: ['Approved', 'Aprovado', 'Aprobado'],
  rejected: ['Rejected', 'Recusado', 'Rechazado'],
  superseded: ['Replaced by a newer request', 'Substituído por um pedido mais recente', 'Sustituido por una solicitud más reciente'],
  withdrawn: ['Withdrawn', 'Retirado', 'Retirado'],
  unknown: ['Status unavailable', 'Situação indisponível', 'Estado no disponible'],
  requests: ['Export requests', 'Pedidos de exportação', 'Solicitudes de exportación'],
  noRequests: ['No export requests yet.', 'Ainda não há pedidos de exportação.', 'Todavía no hay solicitudes de exportación.'],
  item: ['Catalog listing', 'Publicação no catálogo', 'Publicación en el catálogo'],
  versions: ['Versions', 'Versões', 'Versiones'],
  version: ['Version {number}', 'Versão {number}', 'Versión {number}'],
  copies: ['Copies', 'Cópias', 'Copias'],
  stars: ['Stars', 'Estrelas', 'Estrellas'],
  starsCount: ['{number}★ ({count})', '{number}★ ({count})', '{number}★ ({count})'],
  comments: ['Comments', 'Comentários', 'Comentarios'],
  reports: ['Open reports', 'Denúncias abertas', 'Denuncias abiertas'],
  none: ['None', 'Nenhum', 'Ninguno'],
  noDate: ['Date unavailable', 'Data indisponível', 'Fecha no disponible'],
  snapshotVersion: ['This snapshot was exported as version {number} on {date}.', 'Este snapshot foi exportado como versão {number} em {date}.', 'Este snapshot se exportó como versión {number} el {date}.'],
  snapshotRequest: ['This snapshot was sent on {date}.', 'Este snapshot foi enviado em {date}.', 'Este snapshot se envió el {date}.'],
  snapshotNotExported: ['This snapshot has not been exported.', 'Este snapshot não foi exportado.', 'Este snapshot no se ha exportado.'],
  spam: ['Spam', 'Spam', 'Spam'],
  offensive: ['Offensive content', 'Conteúdo ofensivo', 'Contenido ofensivo'],
  wrong_content: ['Incorrect content', 'Conteúdo incorreto', 'Contenido incorrecto'],
  copyright: ['Copyright', 'Direitos autorais', 'Derechos de autor'],
  security: ['Security', 'Segurança', 'Seguridad'],
} satisfies Record<string, [string, string, string]>;

type Message = keyof typeof messages;
const missingFieldMessage = { category: 'chooseCategory', slug: 'badSlug' } as const;
type TextField = 'title' | 'summary' | 'description';
type ListField = 'keywords' | 'countries' | 'languages';

interface CatalogRequest {
  id: string;
  createdAt: string;
  status: string;
  reason?: string | null;
  version?: number | null;
}
interface CatalogListing {
  status: string;
  copiesCount: number;
  versions: { version: number; createdAt: string }[];
  starsDistribution: Record<string, number>;
  comments: { userName: string; text: string; createdAt: string }[];
  openReports: { reason: string; createdAt: string }[];
}
interface CatalogMine {
  module: string;
  requests: CatalogRequest[];
  item: CatalogListing | null;
}

export function catalogPanelActions(version: NewReleaseVersion, implementationActive: boolean) {
  return { edit: version === 'asis', share: version === 'asis' && !implementationActive, history: version !== 'tobe' };
}

export async function catalogExportHistory(
  project: number,
  moduleName: string,
  version: NewReleaseVersion,
  records: readonly CatalogExportRecord[],
) {
  if (!catalogPanelActions(version, false).history) return null;
  const response = await fetch('/exec', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'catalogExported', project, module: moduleName }),
  });
  const body = await response.json().catch(() => null) as {
    statusCode?: number; msg?: string; error?: string; modules?: CatalogMine[];
  } | null;
  if (!response.ok || (typeof body?.statusCode === 'number' && body.statusCode >= 300)) {
    throw new CatalogExportError('catalog.history_failed', body?.msg || body?.error || '', response.status);
  }
  if (!Array.isArray(body?.modules)) throw new CatalogExportError('catalog.invalid_body', '');
  const mine = body.modules.find(entry => entry.module === moduleName);
  const localById = new Map(records.map(record => [record.requestId, record]));
  const requests = (mine?.requests ?? []).map(request => ({
    ...request,
    proposed: localById.get(request.id)?.proposed,
  }));
  const onServer = new Map(requests.map(request => [request.id, request]));
  for (const record of records) {
    if (!onServer.has(record.requestId)) requests.push({
      id: record.requestId, status: record.status, createdAt: record.exportedAt, proposed: record.proposed,
    });
  }
  const releaseId = historicalReleaseId(version);
  const snapshot = releaseId === null ? null : records
    .filter(record => record.releaseId === releaseId)
    .map(record => ({
      date: record.exportedAt,
      status: onServer.get(record.requestId)?.status ?? record.status,
      version: onServer.get(record.requestId)?.version,
    }));
  return { requests, item: mine?.item ?? null, snapshot };
}

type History = NonNullable<Awaited<ReturnType<typeof catalogExportHistory>>>;

function fileInfo(project: number, moduleName: string, shortName: 'exports') {
  return { project, level: 4 as const, folder: `${moduleName}/pipeline/catalog`, shortName, extension: '.json' };
}

@customElement('new-release--catalog-panel-102035')
export class CatalogPanel102035 extends StateLitElement {
  @property({ attribute: false }) project = 0;
  @property({ attribute: false }) moduleName = '';
  @property({ attribute: false }) module?: Ns5ModuleArtifact | null;
  @property({ attribute: false }) version: NewReleaseVersion = 'asis';
  @property({ attribute: false }) implementationActive = false;
  @property({ attribute: false }) language = 'en';
  @state() private draft?: CatalogCardOverride;
  @state() private savedCategory?: CatalogCategory;
  @state() private dirty = false;
  @state() private cardFeedback?: { key: Message; reason?: string; status?: string };
  @state() private missing: Message[] = [];
  @state() private cardBusy = false;
  @state() private history?: History;
  @state() private historyFeedback?: { key: Message; reason?: string };
  @state() private historyBusy = false;

  createRenderRoot() { return this; }

  private message(key: Message, values: Record<string, string | number> = {}) {
    const locale = this.language.toLowerCase().split('-')[0];
    const index = locale === 'pt' ? 1 : locale === 'es' ? 2 : 0;
    return messages[key][index].replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? ''));
  }

  private status(value: string) {
    switch (value) {
      case 'pending': case 'approved': case 'rejected': case 'superseded': case 'withdrawn':
        return this.message(value);
      default: return this.message('unknown');
    }
  }

  private date(value: string) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? this.message('noDate') : date.toLocaleString(this.language || 'en');
  }

  private get cardInput(): CatalogCardInput {
    const module = this.module;
    return {
      moduleName: this.moduleName,
      title: module?.title ?? '',
      description: (module as (Ns5ModuleArtifact & { description?: string }) | undefined)?.description || module?.sourcePrompt || '',
      productLanguages: module?.productLanguages ?? [],
      authorLanguage: module?.userLanguage || module?.defaultLanguage || '',
      dependencies: [],
      l4SchemaVersion: module?.schemaVersion || '',
      card: this.draft,
    };
  }

  private async openCard(event: Event) {
    if (!(event.currentTarget as HTMLDetailsElement).open || this.draft || this.cardBusy) return;
    this.cardBusy = true;
    this.cardFeedback = undefined;
    try {
      const { draft, savedCategory } = await loadCatalogCard(this.project, this.moduleName);
      this.draft = draft;
      this.savedCategory = savedCategory;
    } catch {
      this.cardFeedback = { key: 'cardFailed' };
    } finally {
      this.cardBusy = false;
    }
  }

  private get canExport() {
    return catalogPanelActions(this.version, this.implementationActive).share && !!this.savedCategory && !this.dirty
      && !!buildCatalogCard(this.cardInput).card.title.trim();
  }

  private async saveCard() {
    if (!this.draft || this.cardBusy || !this.isConnected || !catalogPanelActions(this.version, this.implementationActive).edit) return;
    const card = buildCatalogCard(this.cardInput).card;
    if (!card.title.trim()) return;
    this.cardFeedback = undefined;
    this.missing = [];
    this.cardBusy = true;
    try {
      await saveCatalogCard(this.project, this.moduleName, card);
      this.savedCategory = card.category;
      this.dirty = false;
      this.cardFeedback = { key: 'saved' };
    } catch {
      this.cardFeedback = { key: 'saveFailed' };
    } finally {
      this.cardBusy = false;
    }
  }

  private async exportCard() {
    if (!this.canExport || this.cardBusy || !this.isConnected) return;
    this.cardFeedback = undefined;
    const { card, missing } = buildCatalogCard(this.cardInput);
    this.missing = missing.map(field => missingFieldMessage[field]);
    if (!card.countries.length) this.missing.push('countriesRequired');
    if (!card.languages.length) this.missing.push('languagesRequired');
    if (this.missing.length) return;
    this.cardBusy = true;
    try {
      const record = await catalogExport(this.project, this.moduleName);
      this.cardFeedback = { key: 'sent', status: record.status };
      if (this.history) void this.loadHistory();
    } catch (error) {
      this.cardFeedback = error instanceof CatalogPackRefusal ? { key: 'locked' } : {
        key: 'exportFailed',
        reason: error instanceof CatalogExportError ? error.message : undefined,
      };
    } finally {
      this.cardBusy = false;
    }
  }

  private async loadHistory() {
    if (this.historyBusy) return;
    this.historyBusy = true;
    this.historyFeedback = undefined;
    try {
      const local = await readJson<CatalogExportRecord[]>(fileInfo(this.project, this.moduleName, 'exports'));
      this.history = (await catalogExportHistory(this.project, this.moduleName, this.version, Array.isArray(local) ? local : [])) ?? undefined;
    } catch (error) {
      this.historyFeedback = {
        key: error instanceof CatalogExportError && error.code === 'catalog.invalid_body' ? 'invalidData' : 'historyFailed',
        reason: error instanceof CatalogExportError ? error.message : undefined,
      };
    } finally {
      this.historyBusy = false;
    }
  }

  private updateCard(change: CatalogCardOverride) {
    this.draft = { ...this.draft, ...change };
    this.dirty = true;
    this.missing = [];
    this.cardFeedback = undefined;
  }

  private textField(field: TextField, label: Message, value: string) {
    const update = (event: Event) => this.updateCard({ [field]: (event.target as HTMLInputElement | HTMLTextAreaElement).value });
    return html`<label>${this.message(label)}
      ${field === 'summary' || field === 'description'
        ? html`<textarea rows=${field === 'summary' ? 2 : 4} .value=${live(value)} @input=${update}></textarea>`
        : html`<input type="text" .value=${live(value)} @input=${update}>`}
    </label>`;
  }

  private listField(field: ListField, value: string[]) {
    return html`<label>${this.message(field)}
      <input type="text" .value=${value.join(', ')} @change=${(event: Event) => {
        const input = event.target as HTMLInputElement;
        this.updateCard({ [field]: input.value.split(',').map(entry => entry.trim()).filter(Boolean) });
      }}>
    </label>`;
  }

  private renderCard() {
    const card = buildCatalogCard(this.cardInput).card;
    const titleMissing = !card.title.trim();
    return html`
      <details @toggle=${this.openCard}>
        <summary>${this.message('edit')}</summary>
        ${this.draft ? html`
          <form @submit=${(event: SubmitEvent) => { event.preventDefault(); void this.exportCard(); }}>
            <fieldset ?disabled=${this.cardBusy}>
              ${this.textField('title', 'cardTitle', card.title)}
              ${this.textField('summary', 'summary', card.summary)}
              ${this.textField('description', 'description', card.description)}
              <label>${this.message('category')}
                <select .value=${live(card.category ?? '')} @change=${(event: Event) => {
                  const value = (event.target as HTMLSelectElement).value;
                  this.updateCard({ category: CATALOG_CATEGORIES.find(category => category === value) });
                }}>
                  <option value="" ?selected=${!card.category}>${this.message('chooseCategory')}</option>
                  ${CATALOG_CATEGORIES.map(category => html`<option value=${category} ?selected=${category === card.category}>${this.message(category)}</option>`)}
                </select>
              </label>
              <small>${this.message('commaSeparated')}</small>
              ${this.listField('keywords', card.keywords)}
              ${this.listField('countries', card.countries)}
              ${this.listField('languages', card.languages)}
              <div class="catalog-panel__actions">
                <button class="nr-button nr-button--secondary" type="button" ?disabled=${titleMissing} @click=${() => void this.saveCard()}>${this.message('save')}</button>
                <button class="nr-button nr-button--primary" type="submit" ?disabled=${!this.canExport}>${this.message('send')}</button>
              </div>
            </fieldset>
          </form>
        ` : nothing}
        <div role="status">
          ${this.implementationActive ? html`<p>${this.message('locked')}</p>` : nothing}
          ${this.draft && titleMissing ? html`<p>${this.message('titleRequired')}</p>` : nothing}
          ${this.draft && (!this.savedCategory || this.dirty) ? html`<p>${this.message('fillCard')}</p>` : nothing}
          ${this.missing.map(key => html`<p>${this.message(key)}</p>`)}
          ${this.cardBusy ? html`<p>${this.message('loading')}</p>` : nothing}
          ${this.cardFeedback ? html`<p>${this.message(this.cardFeedback.key)} ${this.cardFeedback.status ? this.status(this.cardFeedback.status) : ''} ${this.cardFeedback.reason}</p>` : nothing}
        </div>
      </details>`;
  }

  private renderHistory(history: History) {
    const { requests, item, snapshot } = history;
    return html`
      ${snapshot !== null ? html`
        ${snapshot.length ? snapshot.map(entry => html`<p>
          ${entry.version == null
            ? html`${this.message('snapshotRequest', { date: this.date(entry.date) })} ${this.status(entry.status)}`
            : this.message('snapshotVersion', { number: entry.version, date: this.date(entry.date) })}
        </p>`) : html`<p>${this.message('snapshotNotExported')}</p>`}
      ` : nothing}
      <h4>${this.message('requests')}</h4>
      ${requests.length ? html`<ul>${requests.map(request => html`<li>
        ${this.date(request.createdAt)} · ${this.status(request.status)}
        ${request.version == null ? nothing : html` · ${this.message('version', { number: request.version })}`}
        ${request.status === 'rejected' && request.reason ? html`<p><strong>${this.message('rejectionReason')}</strong> ${request.reason}</p>` : nothing}
        ${request.proposed ? this.renderSentCard(request.proposed) : nothing}
      </li>`)}</ul>` : html`<p>${this.message('noRequests')}</p>`}
      ${item ? this.renderListing(item) : nothing}
    `;
  }

  private renderSentCard(card: CatalogProposedCard) {
    const fields: [Message, string][] = [
      ['cardTitle', card.title],
      ['summary', card.summary],
      ['description', card.description],
      ['keywords', card.keywords.join(', ')],
      ['category', card.category ? this.message(card.category) : ''],
      ['countries', card.countries.join(', ')],
      ['languages', card.languages.join(', ')],
      ['slug', card.slug],
      ['sourceLanguage', card.sourceLanguage],
      ['dependencies', card.dependencies.references.join(', ')],
      ['l4SchemaVersion', card.l4SchemaVersion],
    ];
    return html`<dl>${fields.map(([label, value]) => html`
      <dt>${this.message(label)}</dt><dd>${value || this.message('none')}</dd>
    `)}</dl>`;
  }

  private renderListing(item: CatalogListing) {
    return html`
      <h4>${this.message('item')}</h4>
      <p>${this.status(item.status)}</p>
      <dl>
        <dt>${this.message('copies')}</dt><dd>${item.copiesCount}</dd>
        <dt>${this.message('stars')}</dt>
        <dd>${Object.entries(item.starsDistribution).map(([number, count]) => this.message('starsCount', { number, count })).join(' · ')}</dd>
        <dt>${this.message('versions')}</dt>
        <dd><ul>${item.versions.map(version => html`<li>${this.message('version', { number: version.version })} · ${this.date(version.createdAt)}</li>`)}</ul></dd>
        <dt>${this.message('comments')}</dt>
        <dd>${item.comments.length ? html`<ul>${item.comments.map(comment => html`<li><strong>${comment.userName}</strong> · ${this.date(comment.createdAt)}<div>${comment.text}</div></li>`)}</ul>` : this.message('none')}</dd>
        <dt>${this.message('reports')}</dt>
        <dd>${item.openReports.length ? html`<ul>${item.openReports.map(report => {
          const reason = ['spam', 'offensive', 'wrong_content', 'copyright', 'security'].includes(report.reason) ? report.reason as Message : 'other';
          return html`<li>${this.date(report.createdAt)} · ${this.message(reason)}</li>`;
        })}</ul>` : this.message('none')}</dd>
      </dl>
    `;
  }

  render() {
    const actions = catalogPanelActions(this.version, this.implementationActive);
    if (!actions.history) return nothing;
    return html`
      <section class="catalog-panel" aria-label=${this.message('title')}>
        <h3>${this.message('title')}</h3>
        ${actions.edit ? this.renderCard() : nothing}
        <details @toggle=${(event: Event) => {
          if ((event.currentTarget as HTMLDetailsElement).open) void this.loadHistory();
        }}>
          <summary>${this.message('view')}</summary>
          <div class="catalog-panel__history">
            <div role="status">
              ${this.historyBusy ? html`<p>${this.message('loading')}</p>` : nothing}
              ${this.historyFeedback ? html`<p>${this.message(this.historyFeedback.key)} ${this.historyFeedback.reason}</p>` : nothing}
            </div>
            ${this.history ? this.renderHistory(this.history) : nothing}
          </div>
        </details>
      </section>
    `;
  }
}
