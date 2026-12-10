export const BFS_LOGO_FILENAME = 'brown-federal-services-logo.png';

export async function loadBfsLogoFile(baseUrl: string, fetchFn: typeof fetch = fetch): Promise<File> {
  const res = await fetchFn(`${baseUrl}${BFS_LOGO_FILENAME}`);
  if (!res.ok) throw new Error('Could not load the BFS logo asset.');
  const blob = await res.blob();
  return new File([blob], BFS_LOGO_FILENAME, { type: 'image/png' });
}

type Uploader = (slug: string, file: File) => Promise<unknown>;

/** Explicit, scoped apply: only superusers of the selected workspace may replace its logo. */
export async function applyBfsLogo(opts: {
  slug: string; role?: string; baseUrl: string; upload: Uploader; fetchFn?: typeof fetch;
}): Promise<void> {
  if (!opts.slug || !opts.role) throw new Error('Select a workspace you belong to before applying the BFS logo.');
  if (opts.role !== 'superuser') throw new Error('Only a workspace superuser can replace the logo.');
  const file = await loadBfsLogoFile(opts.baseUrl, opts.fetchFn);
  await opts.upload(opts.slug, file);
}
