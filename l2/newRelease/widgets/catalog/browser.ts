/// <mls fileReference="_102035_/l2/newRelease/widgets/catalog/browser.ts" enhancement="_102027_/l2/enhancementLit"/>

import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { StateLitElement } from '/_102029_/l2/stateLitElement.js';
import { appendPage, catalogRequest, emptyCatalogFilters, searchBody, type CatalogCard, type CatalogDetail, type CatalogFacets, type CatalogFilters, type CatalogPage } from './browserCore.js';

const words = {
  en: { search: 'Search modules', query: 'Search', country: 'Country', all: 'All', other: 'Include other countries', category: 'Category', language: 'Language', sort: 'Sort', relevance: 'Relevance', copies: 'Most copied', copyCount: 'copies', stars: 'Top rated', recent: 'Newest', load: 'More modules', empty: 'No modules found.', loading: 'Loading catalog…', back: 'Back to results', detail: 'Details', versions: 'Versions', comments: 'Comments', ratings: 'Ratings', copy: 'Copy', copySoon: 'Copy will be available soon.', error: 'Could not load catalog.' },
  pt: { search: 'Pesquisar módulos', query: 'Pesquisar', country: 'País', all: 'Todos', other: 'Incluir outros países', category: 'Categoria', language: 'Idioma', sort: 'Ordem', relevance: 'Relevância', copies: 'Mais copiados', copyCount: 'cópias', stars: 'Mais estrelas', recent: 'Mais recentes', load: 'Mais módulos', empty: 'Nenhum módulo encontrado.', loading: 'Carregando catálogo…', back: 'Voltar aos resultados', detail: 'Detalhes', versions: 'Versões', comments: 'Comentários', ratings: 'Avaliações', copy: 'Copiar', copySoon: 'A cópia estará disponível em breve.', error: 'Não foi possível carregar o catálogo.' },
  es: { search: 'Buscar módulos', query: 'Buscar', country: 'País', all: 'Todos', other: 'Incluir otros países', category: 'Categoría', language: 'Idioma', sort: 'Orden', relevance: 'Relevancia', copies: 'Más copiados', copyCount: 'copias', stars: 'Mejor valorados', recent: 'Más recientes', load: 'Más módulos', empty: 'No se encontraron módulos.', loading: 'Cargando catálogo…', back: 'Volver a resultados', detail: 'Detalles', versions: 'Versiones', comments: 'Comentarios', ratings: 'Valoraciones', copy: 'Copiar', copySoon: 'La copia estará disponible pronto.', error: 'No se pudo cargar el catálogo.' },
};

@customElement('new-release--catalog-browser-102035')
export class NewReleaseCatalogBrowser102035 extends StateLitElement {
  @property({ type: Number }) project = 0;
  @property({ type: String, attribute: 'item-id' }) itemId = '';
  @property({ type: String }) lang = 'en';
  @state() private filters: CatalogFilters = { ...emptyCatalogFilters };
  @state() private facets: CatalogFacets | null = null;
  @state() private items: CatalogCard[] = [];
  @state() private detail: CatalogDetail | null = null;
  @state() private cursor: string | null = null;
  @state() private busy = false;
  @state() private error = '';
  @state() private facetsError = '';
  private epoch = 0;
  private facetsEpoch = 0;
  private initialized = false;
  private skipInitialUpdate = true;

  createRenderRoot() { return this; }
  private get w() { return words[this.uiLang]; }
  private get uiLang() {
    const language = this.lang.trim().toLowerCase().split('-')[0];
    return language === 'pt' || language === 'es' ? language : 'en';
  }

  firstUpdated() {
    this.initialized = true;
    void this.loadFacets();
    if (this.itemId) void this.openItem(this.itemId);
    else void this.search(false);
  }

  updated(changed: Map<string, unknown>) {
    if (!this.initialized) return;
    if (this.skipInitialUpdate) { this.skipInitialUpdate = false; return; }
    if (changed.has('project')) { void this.loadFacets(); void this.search(false); }
    if (changed.has('itemId') && this.itemId) void this.openItem(this.itemId);
  }

  private async post(body: Record<string, unknown>) {
    const response = await fetch('/exec', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    let parsed: unknown = null;
    try { parsed = await response.json(); } catch { /* report HTTP status */ }
    return { ok: response.ok, status: response.status, body: parsed };
  }

  private async loadFacets() {
    const epoch = ++this.facetsEpoch;
    this.facets = null;
    this.facetsError = '';
    try {
      const facets = await catalogRequest<CatalogFacets>(body => this.post(body), { action: 'catalogFacets', project: this.project });
      if (epoch === this.facetsEpoch) this.facets = facets;
    } catch (error) {
      if (epoch === this.facetsEpoch) this.facetsError = error instanceof Error ? error.message : this.w.error;
    }
  }

  private async search(more: boolean) {
    if (more && (!this.cursor || this.busy)) return;
    const epoch = ++this.epoch;
    const cursor = more ? this.cursor : null;
    if (!more) { this.items = []; this.cursor = null; this.detail = null; }
    this.busy = true;
    this.error = '';
    try {
      const page = await catalogRequest<CatalogPage>(body => this.post(body), searchBody(this.project, this.filters, this.uiLang, cursor));
      if (epoch !== this.epoch) return;
      this.items = appendPage(more ? this.items : [], page);
      this.cursor = page.nextCursor;
    } catch (error) { if (epoch === this.epoch) this.error = error instanceof Error ? error.message : this.w.error; }
    finally { if (epoch === this.epoch) this.busy = false; }
  }

  private changeFilter<K extends keyof CatalogFilters>(key: K, value: CatalogFilters[K]) {
    this.filters = { ...this.filters, [key]: value };
    void this.search(false);
  }

  private async openItem(id: string) {
    const epoch = ++this.epoch;
    this.busy = true;
    this.error = '';
    try {
      const detail = await catalogRequest<CatalogDetail>(body => this.post(body), { action: 'catalogItem', project: this.project, itemId: id, lang: this.uiLang });
      if (epoch === this.epoch) this.detail = detail;
    } catch (error) { if (epoch === this.epoch) this.error = error instanceof Error ? error.message : this.w.error; }
    finally { if (epoch === this.epoch) this.busy = false; }
  }

  private optionList(facets: Array<{ code: string; count: number }> | undefined) {
    return facets?.map(facet => html`<option value=${facet.code}>${facet.code} (${facet.count})</option>`) ?? nothing;
  }

  render() {
    const w = this.w;
    return html`<section class="nr-catalog" aria-label=${w.search}>
      ${this.detail ? html`<button type="button" @click=${() => { this.detail = null; this.itemId = ''; }}>${w.back}</button>
        <article class="nr-catalog__detail"><h2>${this.detail.item.title}</h2><p>${this.detail.item.summary}</p><p>${this.detail.item.description}</p>
          <p>${this.detail.item.category} · ★ ${this.detail.item.starsAverage ?? '–'} (${this.detail.item.starsCount}) · ${this.detail.item.copiesCount} ${w.copyCount}</p>
          <h3>${w.versions}</h3><ul>${this.detail.versions.map(version => html`<li>${w.versions} ${version.version}</li>`)}</ul>
          <h3>${w.ratings}</h3><p>${Object.entries(this.detail.starsDistribution).map(([stars, count]) => `${stars}★: ${count}`).join(' · ')}</p>
          <h3>${w.comments}</h3>${this.detail.comments.map(comment => html`<p><strong>${comment.userName}</strong> · ${comment.text}</p>`)}
          <button type="button" disabled title=${w.copySoon}>${w.copy}</button>
        </article>` : html`
        <div class="nr-catalog__filters">
          <label>${w.query}<input type="search" .value=${this.filters.q} @input=${(event: Event) => this.changeFilter('q', (event.target as HTMLInputElement).value)}></label>
          <label>${w.country}<select .value=${this.filters.country} @change=${(event: Event) => this.changeFilter('country', (event.target as HTMLSelectElement).value)}><option value="">${w.all}</option>${this.optionList(this.facets?.countries)}</select></label>
          <label class="nr-catalog__check"><input type="checkbox" .checked=${this.filters.includeOtherCountries} @change=${(event: Event) => this.changeFilter('includeOtherCountries', (event.target as HTMLInputElement).checked)}>${w.other}</label>
          <label>${w.category}<select .value=${this.filters.category} @change=${(event: Event) => this.changeFilter('category', (event.target as HTMLSelectElement).value)}><option value="">${w.all}</option>${this.optionList(this.facets?.categories)}</select></label>
          <label>${w.language}<select .value=${this.filters.language} @change=${(event: Event) => this.changeFilter('language', (event.target as HTMLSelectElement).value)}><option value="">${w.all}</option>${this.optionList(this.facets?.languages)}</select></label>
          <label>${w.sort}<select .value=${this.filters.sort} @change=${(event: Event) => this.changeFilter('sort', (event.target as HTMLSelectElement).value as CatalogFilters['sort'])}><option value="relevance">${w.relevance}</option><option value="copies">${w.copies}</option><option value="stars">${w.stars}</option><option value="recent">${w.recent}</option></select></label>
        </div>
        <div class="nr-catalog__cards">${this.items.map(item => html`<button type="button" class="nr-catalog__card" @click=${() => void this.openItem(item.id)}><strong>${item.title}</strong><span>${item.summary}</span><small>${item.category} · ★ ${item.starsAverage ?? '–'} (${item.starsCount}) · ${item.copiesCount} ${w.copyCount}</small></button>`)}</div>
        ${!this.busy && !this.error && this.items.length === 0 ? html`<p>${w.empty}</p>` : nothing}
        ${this.cursor ? html`<button type="button" ?disabled=${this.busy} @click=${() => void this.search(true)}>${w.load}</button>` : nothing}
      `}
      ${this.busy ? html`<p role="status">${w.loading}</p>` : nothing}
      ${this.facetsError ? html`<p role="alert">${this.facetsError}</p>` : nothing}
      ${this.error ? html`<p role="alert">${this.error}</p>` : nothing}
    </section>`;
  }
}
