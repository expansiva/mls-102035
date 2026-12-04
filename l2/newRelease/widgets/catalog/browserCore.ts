export interface CatalogCard {
  id: string;
  title: string;
  summary: string;
  category: string;
  starsAverage: number | null;
  starsCount: number;
  copiesCount: number;
}

export interface CatalogFilters {
  q: string;
  country: string;
  includeOtherCountries: boolean;
  category: string;
  language: string;
  sort: 'relevance' | 'copies' | 'stars' | 'recent';
}

export const emptyCatalogFilters: CatalogFilters = {
  q: '', country: '', includeOtherCountries: false, category: '', language: '', sort: 'relevance',
};

export interface CatalogPage {
  items: CatalogCard[];
  semantic: boolean;
  nextCursor: string | null;
  sort: CatalogFilters['sort'];
}

export interface CatalogDetail {
  item: CatalogCard & { description: string };
  versions: Array<{ version: number; createdAt: string }>;
  comments: Array<{ id: string; userName: string; text: string; createdAt: string }>;
  starsDistribution: Record<string, number>;
}

export interface CatalogFacets {
  countries: Array<{ code: string; count: number }>;
  categories: Array<{ code: string; count: number }>;
  languages: Array<{ code: string; count: number }>;
}

export type CatalogPost = (body: Record<string, unknown>) => Promise<{ ok: boolean; status: number; body: unknown }>;

export class CatalogRequestError extends Error {
  constructor(readonly code: string | undefined) { super(code ?? 'catalog.unknown'); }
}

export async function catalogRequest<T>(post: CatalogPost, body: Record<string, unknown>): Promise<T> {
  const response = await post(body);
  const data = response.body as Record<string, unknown> | null;
  if (!response.ok || response.status < 200 || response.status >= 300 || (typeof data?.statusCode === 'number' && data.statusCode >= 400)) {
    throw new CatalogRequestError(typeof data?.code === 'string' ? data.code : undefined);
  }
  if (!data || typeof data !== 'object') throw new Error('Invalid catalog response');
  return data as T;
}

export function searchBody(project: number, filters: CatalogFilters, lang: string, cursor: string | null): Record<string, unknown> {
  return { action: 'catalogSearch', project, ...filters, lang, ...(cursor ? { cursor } : {}) };
}

export function appendPage(current: CatalogCard[], page: CatalogPage): CatalogCard[] {
  const seen = new Set(current.map(item => item.id));
  return [...current, ...page.items.filter(item => { if (seen.has(item.id)) return false; seen.add(item.id); return true; })];
}
