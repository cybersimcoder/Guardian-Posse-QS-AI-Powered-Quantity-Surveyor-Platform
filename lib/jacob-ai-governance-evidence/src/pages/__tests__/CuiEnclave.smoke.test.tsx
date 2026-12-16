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
    expect(appSource).toContain('<AuthRoute clerk={clerkMode} component={CuiEnclave} />');
  });

  it('keeps the guided setup checks visible in the enclave workspace', () => {
    const pageSource = readFileSync(
      resolve(process.cwd(), 'src/pages/CuiEnclave.tsx'),
      'utf8',
    );

    expect(pageSource).toContain('Setup readiness');
    expect(pageSource).toContain('Dedicated enclave connection');
    expect(pageSource).toContain('Offline egress guard');
    expect(pageSource).toContain('Encryption and crypto policy');
    expect(pageSource).toContain('Direct mutual TLS');
    expect(pageSource).toContain('Authorized recipient');
    expect(pageSource).toContain('The general API is not used as a fallback.');
  });
});