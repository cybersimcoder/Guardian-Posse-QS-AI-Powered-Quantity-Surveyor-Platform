import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('AI Governance Evidence CUI Enclave — module integrity', () => {
  it('exports the protected CUI workspace without an import-time crash', async () => {
    const mod = await import('../CuiEnclave');
    expect(typeof mod.default).toBe('function');
  });

  it('registers the workspace behind the protected route', () => {
    const appSource = readFileSync(
      resolve(process.cwd(), 'src/App.tsx'),
      'utf8',
    );

    expect(appSource).toContain('path="/cui-enclave"');
    expect(appSource).toContain('<ProtectedRoute component={CuiEnclave} />');
  });
});