import { describe, expect, it, vi } from 'vitest';
import { applyBfsLogo } from './bfs-logo';

const fetchOk = vi.fn().mockResolvedValue({ ok: true, blob: async () => new Blob([new Uint8Array([1, 2])]) }) as unknown as typeof fetch;

describe('applyBfsLogo', () => {
  it('uploads a PNG File only to the selected workspace for a superuser', async () => {
    const upload = vi.fn().mockResolvedValue(undefined);
    await applyBfsLogo({ slug: 'bfs-ai', role: 'superuser', baseUrl: '/x/', upload, fetchFn: fetchOk });
    expect(upload).toHaveBeenCalledTimes(1);
    const [slug, file] = upload.mock.calls[0];
    expect(slug).toBe('bfs-ai');
    expect(file.name).toBe('brown-federal-services-logo.png');
    expect(file.type).toBe('image/png');
    expect(fetchOk).toHaveBeenCalledWith('/x/brown-federal-services-logo.png');
  });
  it('refuses without membership or superuser role', async () => {
    const upload = vi.fn();
    await expect(applyBfsLogo({ slug: '', baseUrl: '/', upload })).rejects.toThrow(/belong/);
    await expect(applyBfsLogo({ slug: 'a', role: 'member', baseUrl: '/', upload })).rejects.toThrow(/superuser/);
    expect(upload).not.toHaveBeenCalled();
  });
});
