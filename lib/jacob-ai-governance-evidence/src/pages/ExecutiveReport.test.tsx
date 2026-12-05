import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import ExecutiveReport from './ExecutiveReport';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const statuses = [
  ['AUTHORIZED', 'AUTHORIZED'],
  ['AT_RISK', 'AT RISK'],
  ['NON_COMPLIANT', 'NON-COMPLIANT'],
  ['NO_DATA', 'NO DATA'],
  ['NO_EVIDENCE', 'NO EVIDENCE'],
  ['EVIDENCE_ONLY', 'EVIDENCE ONLY'],
  ['FUTURE_STATUS', 'UNKNOWN · FUTURE_STATUS'],
  [null, 'UNKNOWN STATUS'],
] as const;

describe('CEXR framework status rendering', () => {
  it('renders every known evidence posture and explicitly labels unknown values', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        generatedAt: '2025-01-01T00:00:00.000Z',
        summary: {
          avgScore: null, totalControls: 0, totalMet: 0, totalPoam: 0,
          totalOverdue: 0, authorized: 0, atRisk: 0, nonCompliant: 0, ecclCount: 0,
        },
        frameworks: statuses.map(([status], index) => ({
          hubId: `framework-${index}`,
          frameworkName: `Framework ${index}`,
          short: `FW${index}`,
          threshold: 80,
          hexColor: '#334155',
          score: null,
          met: 0,
          partial: 0,
          notMet: 0,
          na: 0,
          total: 0,
          overdue: 0,
          trend30d: null,
          status,
        })),
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<ExecutiveReport />);
    expect(screen.getByRole('link', { name: 'Open CMMC evidence dashboard' }).getAttribute('href')).toBe('/dashboard');
    for (const [, label] of statuses) {
      expect(await screen.findByText(label)).toBeTruthy();
    }
  });
});