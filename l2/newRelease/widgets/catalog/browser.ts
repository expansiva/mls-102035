/// <mls fileReference="_102035_/l2/newRelease/widgets/catalog/browser.ts" enhancement="_102027_/l2/enhancementLit"/>

import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { StateLitElement } from '/_102029_/l2/stateLitElement.js';
import { CATALOG_IMPORT_DRAFT_SAVE_FAILED, CATALOG_IMPORT_MODULE_EXISTS, CatalogImportRefusal, importModule } from '/_102035_/l2/newRelease/catalog/import.js';
import { liveFiles } from '/_102035_/l2/solution/fs.js';
import { appendPage, catalogRequest, CatalogRequestError, emptyCatalogFilters, searchBody, type CatalogCard, type CatalogDetail, type CatalogFacets, type CatalogFilters, type CatalogPage } from './browserCore.js';

const words = {
  en: { search: 'Search modules', query: 'Search', country: 'Country', all: 'All', other: 'Include other countries', category: 'Category', language: 'Language', sort: 'Sort', relevance: 'Relevance', copies: 'Most copied', copyCount: 'copies', stars: 'Top rated', recent: 'Newest', load: 'More modules', empty: 'No modules found with these filters.', loading: 'Loading catalog…', back: 'Back to results', detail: 'Details', versions: 'Versions', comments: 'Comments', ratings: 'Ratings', copy: 'Copy', error: 'Could not load catalog. Please try again.', notConfigured: 'This project is not connected to the catalog. Create or recreate the project to use the catalog.' },
  pt: { search: 'Pesquisar módulos', query: 'Pesquisar', country: 'País', all: 'Todos', other: 'Incluir outros países', category: 'Categoria', language: 'Idioma', sort: 'Ordem', relevance: 'Relevância', copies: 'Mais copiados', copyCount: 'cópias', stars: 'Mais estrelas', recent: 'Mais recentes', load: 'Mais módulos', empty: 'Nenhum módulo encontrado com esses filtros.', loading: 'Carregando catálogo…', back: 'Voltar aos resultados', detail: 'Detalhes', versions: 'Versões', comments: 'Comentários', ratings: 'Avaliações', copy: 'Copiar', error: 'Não foi possível carregar o catálogo. Tente novamente.', notConfigured: 'Este projeto não está ligado ao catálogo. Crie ou refaça o projeto para usar o catálogo.' },
  es: { search: 'Buscar módulos', query: 'Buscar', country: 'País', all: 'Todos', other: 'Incluir otros países', category: 'Categoría', language: 'Idioma', sort: 'Orden', relevance: 'Relevancia', copies: 'Más copiados', copyCount: 'copias', stars: 'Mejor valorados', recent: 'Más recientes', load: 'Más módulos', empty: 'No se encontraron módulos con estos filtros.', loading: 'Cargando catálogo…', back: 'Volver a resultados', detail: 'Detalles', versions: 'Versiones', comments: 'Comentarios', ratings: 'Valoraciones', copy: 'Copiar', error: 'No se pudo cargar el catálogo. Inténtalo de nuevo.', notConfigured: 'Este proyecto no está conectado al catálogo. Crea o vuelve a crear el proyecto para usar el catálogo.' },
};

const copyWords = {
  en: {
    name: 'Suggested module name', version: 'Version', latest: 'Latest', copying: 'Copying module…',
    invalidName: 'Start with a lowercase letter and use up to 60 letters or digits.',
    exists: 'This module already exists. Choose another name. No copy was counted for this attempt.',
    tooLarge: 'The package exceeds 10 MB.', unavailable: 'The package is unavailable or its download link has expired.',
    denied: 'This project could not access the catalog.', unconfigured: 'The catalog is unavailable for this project.',
    transport: 'The catalog could not be reached.', download: 'Could not download the catalog package.',
    invalidPackage: 'The downloaded package is invalid.',
    importFailed: 'The module could not be imported. The download may already have counted a copy.',
    draftSaveFailed: 'The full module is available only in this browser. The project draft did not confirm the save. The download may already have counted a copy.',
    importExists: 'The name was taken during the download. Choose another name.',
    selectFailed: 'The module was imported, but could not be selected.',
  },
  pt: {
    name: 'Nome sugerido para o módulo', version: 'Versão', latest: 'Mais recente', copying: 'Copiando módulo…',
    invalidName: 'Comece com uma letra minúscula e use até 60 letras ou números.',
    exists: 'Este módulo já existe. Escolha outro nome. Nenhuma cópia foi contada nesta tentativa.',
    tooLarge: 'O pacote excede 10 MB.', unavailable: 'O pacote está indisponível ou o link de download expirou.',
    denied: 'Este projeto não conseguiu acessar o catálogo.', unconfigured: 'O catálogo está indisponível para este projeto.',
    transport: 'Não foi possível conectar ao catálogo.', download: 'Não foi possível baixar o pacote do catálogo.',
    invalidPackage: 'O pacote baixado é inválido.',
    importFailed: 'Não foi possível importar o módulo. O download já pode ter contado uma cópia.',
    draftSaveFailed: 'O módulo completo está disponível somente neste navegador. O rascunho do projeto não confirmou o salvamento. O download já pode ter contado uma cópia.',
    importExists: 'O nome foi ocupado durante o download. Escolha outro nome.',
    selectFailed: 'O módulo foi importado, mas não foi possível selecioná-lo.',
  },
  es: {
    name: 'Nombre sugerido para el módulo', version: 'Versión', latest: 'Más reciente', copying: 'Copiando módulo…',
    invalidName: 'Empieza con una letra minúscula y usa hasta 60 letras o números.',
    exists: 'Este módulo ya existe. Elige otro nombre. No se contabilizó ninguna copia en este intento.',
    tooLarge: 'El paquete supera los 10 MB.', unavailable: 'El paquete no está disponible o el enlace de descarga ha caducado.',
    denied: 'Este proyecto no pudo acceder al catálogo.', unconfigured: 'El catálogo no está disponible para este proyecto.',
    transport: 'No se pudo conectar con el catálogo.', download: 'No se pudo descargar el paquete del catálogo.',
    invalidPackage: 'El paquete descargado no es válido.',
    importFailed: 'No se pudo importar el módulo. Es posible que la descarga ya haya contabilizado una copia.',
    draftSaveFailed: 'El módulo completo está disponible solo en este navegador. El borrador del proyecto no confirmó el guardado. Es posible que la descarga ya haya contabilizado una copia.',
    importExists: 'El nombre se ocupó durante la descarga. Elige otro nombre.',
    selectFailed: 'El módulo se importó, pero no se pudo seleccionar.',
  },
};

// The L4 unpacker accepts a stricter name than the download route.
const MODULE_NAME = /^[a-z][A-Za-z0-9]{0,59}$/;

interface CatalogCopyRequest extends Record<string, unknown> {
  action: 'catalogCopy';
  project: number;
  itemId: string;
  module: string;
  version?: number;
}

export interface CatalogCopySelection {
  project: number;
  module: string;
  missing: string[];
}

interface CatalogSourceModule {
  source?: { module?: string } | null;
}

interface CopyableCatalogDetail extends CatalogDetail {
  item: CatalogDetail['item'] & CatalogSourceModule & { slug?: string };
  versions: Array<CatalogDetail['versions'][number] & CatalogSourceModule>;
}

async function readCopyPackage(value: unknown, requestedVersion: number | undefined) {
  const data = value as { encoding?: unknown; data?: unknown; version?: unknown; sizeBytes?: unknown; sha256?: unknown } | null;
  const maxBytes = 10 * 1024 * 1024;
  if (data?.encoding !== 'base64' || typeof data.data !== 'string'
    || typeof data.version !== 'number' || !Number.isSafeInteger(data.version) || data.version < 1
    || (requestedVersion !== undefined && data.version !== requestedVersion)
    || typeof data.sizeBytes !== 'number' || !Number.isSafeInteger(data.sizeBytes) || data.sizeBytes < 1 || data.sizeBytes > maxBytes
    || data.data.length !== Math.ceil(data.sizeBytes / 3) * 4
    || typeof data.sha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(data.sha256)) return null;

  const decoded = atob(data.data);
  if (decoded.length !== data.sizeBytes || btoa(decoded) !== data.data) return null;
  const bytes = Uint8Array.from(decoded, char => char.charCodeAt(0));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const sha256 = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  return sha256 === data.sha256.toLowerCase() ? { bytes, version: data.version } : null;
}

@customElement('new-release--catalog-browser-102035')
export class NewReleaseCatalogBrowser102035 extends StateLitElement {
  @property({ type: Number }) project = 0;
  @property({ type: String, attribute: 'item-id' }) itemId = '';
  @property({ type: String }) lang = 'en';
  @property({ attribute: false }) onCopyBusy?: (busy: boolean) => void;
  @property({ attribute: false }) onCopyImported?: (result: CatalogCopySelection) => Promise<void>;
  @state() private filters: CatalogFilters = { ...emptyCatalogFilters };
  @state() private facets: CatalogFacets | null = null;
  @state() private items: CatalogCard[] = [];
  @state() private detail: CopyableCatalogDetail | null = null;
  @state() private cursor: string | null = null;
  @state() private busy = false;
  @state() private error = '';
  @state() private facetsError = '';
  @state() private copyName: string | null = null;
  @state() private copyVersion?: number;
  @state() private copying = false;
  @state() private copyImported = false;
  @state() private copyError = '';
  private epoch = 0;
  private facetsEpoch = 0;
  private initialized = false;
  private skipInitialUpdate = true;

  createRenderRoot() { return this; }
  private get w() { return words[this.uiLang]; }
  private get copyText() { return copyWords[this.uiLang]; }
  private errorText(error: unknown) { return error instanceof CatalogRequestError && error.code === 'catalog.not_configured' ? this.w.notConfigured : this.w.error; }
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
      if (epoch === this.facetsEpoch) this.facetsError = this.errorText(error);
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
    } catch (error) { if (epoch === this.epoch) this.error = this.errorText(error); }
    finally { if (epoch === this.epoch) this.busy = false; }
  }

  private changeFilter<K extends keyof CatalogFilters>(key: K, value: CatalogFilters[K]) {
    this.filters = { ...this.filters, [key]: value };
    void this.search(false);
  }

  private async openItem(id: string) {
    const epoch = ++this.epoch;
    this.copyName = null;
    this.copyVersion = undefined;
    this.copyImported = false;
    this.copyError = '';
    this.busy = true;
    this.error = '';
    try {
      const detail = await catalogRequest<CopyableCatalogDetail>(body => this.post(body), { action: 'catalogItem', project: this.project, itemId: id, lang: this.uiLang });
      if (epoch === this.epoch) this.detail = detail;
    } catch (error) { if (epoch === this.epoch) this.error = this.errorText(error); }
    finally { if (epoch === this.epoch) this.busy = false; }
  }

  private suggestedName() {
    const detail = this.detail;
    const version = this.copyVersion ?? detail?.versions[0]?.version;
    const name = detail?.versions.find(entry => entry.version === version)?.source?.module
      ?? detail?.item.source?.module ?? detail?.item.slug ?? '';
    return MODULE_NAME.test(name) ? name : '';
  }

  private copyResponseError(status: number, error: { code?: unknown; msg?: unknown; error?: unknown } | null, itemId: string) {
    const w = this.copyText;
    if (status === 409 && error?.code === 'catalog.module_exists') return w.exists;
    if (status === 400 && error?.code === 'catalog.invalid_module') return w.invalidName;
    if (status === 413) return w.tooLarge;
    if (status === 503 && error?.code === 'catalog.credential_rejected') return w.denied;
    if (status === 503 && error?.code === 'catalog.not_configured') return w.unconfigured;
    if (status === 503 && error?.code === 'catalog.transport_unavailable') return w.transport;
    const label = status === 502 ? w.unavailable : w.download;
    const reason = typeof error?.msg === 'string' ? error.msg : typeof error?.error === 'string' ? error.error : '';
    const readable = reason.replaceAll(itemId, '').replace(/\b[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\b/gi, '').trim();
    return readable ? `${label} ${readable}` : label;
  }

  private async copy() {
    const detail = this.detail;
    const select = this.onCopyImported;
    if (!detail || !select || this.copying || this.copyImported || this.copyName === null) return;
    const module = this.copyName.trim();
    const project = this.project;
    const version = this.copyVersion;
    const itemId = detail.item.id;
    const w = this.copyText;
    this.copyError = '';
    if (!MODULE_NAME.test(module)) {
      this.copyError = w.invalidName;
      return;
    }
    if (liveFiles(mls.stor.files).some(file => file.project === project && file.level === 4 && file.folder?.split('/')[0] === module)) {
      this.copyError = w.exists;
      return;
    }
    this.copying = true;
    const onBusy = this.onCopyBusy;
    onBusy?.(true);
    try {
      const request: CatalogCopyRequest = { action: 'catalogCopy', project, itemId, module, ...(version !== undefined ? { version } : {}) };
      const response = await this.post(request);
      const error = response.body as { statusCode?: unknown; code?: unknown; msg?: unknown; error?: unknown } | null;
      const status = response.ok && typeof error?.statusCode === 'number' ? error.statusCode : response.status;
      if (!response.ok || status >= 400) {
        this.copyError = this.copyResponseError(status, error, itemId);
        return;
      }
      const pack = await readCopyPackage(response.body, version).catch(() => null);
      if (!pack) {
        this.copyError = w.invalidPackage;
        return;
      }
      try {
        const result = await importModule(project, pack.bytes, { module, itemId, version: String(pack.version), title: detail.item.title });
        this.copyImported = true;
        await select({ project, module, missing: result.missing });
      } catch (error) {
        if (this.copyImported) this.copyError = w.selectFailed;
        else if (error instanceof CatalogImportRefusal && error.code === CATALOG_IMPORT_MODULE_EXISTS) {
          this.copyError = `${w.importExists} ${w.importFailed}`;
        } else if (error instanceof CatalogImportRefusal && error.code === CATALOG_IMPORT_DRAFT_SAVE_FAILED) {
          this.copyError = w.draftSaveFailed;
        } else this.copyError = w.importFailed;
      }
    } catch {
      this.copyError = w.download;
    } finally {
      this.copying = false;
      onBusy?.(false);
    }
  }

  private renderCopy(detail: CatalogDetail) {
    if (!this.onCopyImported) return nothing;
    const w = this.copyText;
    if (this.copyName === null) return html`<button type="button" @click=${() => { this.copyName = this.suggestedName(); }}>${this.w.copy}</button>`;
    return html`<form class="nr-catalog__copy" @submit=${(event: Event) => { event.preventDefault(); void this.copy(); }}>
      <label>${w.version}<select .value=${String(this.copyVersion ?? '')} ?disabled=${this.copying || this.copyImported} @change=${(event: Event) => {
        const value = (event.target as HTMLSelectElement).value;
        const previousName = this.suggestedName();
        this.copyVersion = value ? Number(value) : undefined;
        if (this.copyName === previousName) this.copyName = this.suggestedName();
      }}>
        <option value="">${w.latest}</option>
        ${detail.versions.map(entry => html`<option value=${entry.version}>${entry.version}</option>`)}
      </select></label>
      <label>${w.name}<input .value=${this.copyName} ?disabled=${this.copying || this.copyImported} @input=${(event: Event) => {
        this.copyName = (event.target as HTMLInputElement).value;
        this.copyError = '';
      }}></label>
      <button type="submit" ?disabled=${this.copying || this.copyImported}>${this.w.copy}</button>
      ${this.copying ? html`<p role="status">${w.copying}</p>` : nothing}
      ${this.copyError ? html`<p role="alert">${this.copyError}</p>` : nothing}
    </form>`;
  }

  private optionList(facets: Array<{ code: string; count: number }> | undefined) {
    return facets?.map(facet => html`<option value=${facet.code}>${facet.code} (${facet.count})</option>`) ?? nothing;
  }

  render() {
    const w = this.w;
    return html`<section class="nr-catalog" aria-label=${w.search}>
      ${this.detail ? html`<button type="button" ?disabled=${this.copying} @click=${() => { this.detail = null; this.itemId = ''; }}>${w.back}</button>
        <article class="nr-catalog__detail"><h2>${this.detail.item.title}</h2><p>${this.detail.item.summary}</p><p>${this.detail.item.description}</p>
          <p>${this.detail.item.category} · ★ ${this.detail.item.starsAverage ?? '–'} (${this.detail.item.starsCount}) · ${this.detail.item.copiesCount} ${w.copyCount}</p>
          <h3>${w.versions}</h3><ul>${this.detail.versions.map(version => html`<li>${w.versions} ${version.version}</li>`)}</ul>
          <h3>${w.ratings}</h3><p>${Object.entries(this.detail.starsDistribution).map(([stars, count]) => `${stars}★: ${count}`).join(' · ')}</p>
          <h3>${w.comments}</h3>${this.detail.comments.map(comment => html`<p><strong>${comment.userName}</strong> · ${comment.text}</p>`)}
          ${this.renderCopy(this.detail)}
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
      ${this.error || this.facetsError ? html`<p role="alert">${this.error === w.notConfigured || this.facetsError === w.notConfigured ? w.notConfigured : this.error || this.facetsError}</p>` : nothing}
    </section>`;
  }
}
