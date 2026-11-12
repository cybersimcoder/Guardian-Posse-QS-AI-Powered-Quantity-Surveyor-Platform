/** Minimal pg protocol used by publication-only stores and disposable tests. */
export interface PublicationSql {
  query<T extends Record<string, any> = Record<string, any>>(
    query: string | { text: string; values?: unknown[]; query_timeout?: number },
    values?: unknown[],
  ): Promise<{ rows: T[]; rowCount: number | null }>;
}
export interface PublicationPool {
  connect(): Promise<PublicationSql & { release(): void }>;
}
