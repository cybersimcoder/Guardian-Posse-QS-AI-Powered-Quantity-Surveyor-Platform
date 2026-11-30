import { afterEach, describe, it, expect } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import FrameworkOperations from './FrameworkOperations';

afterEach(cleanup);

describe('FrameworkOperations', () => {
  it('renders without crashing', () => {
    render(<FrameworkOperations />);
    expect(screen.getByText('Governance Playbooks')).toBeTruthy();
    expect(screen.getByText(/Frameworks & Profiles/i)).toBeTruthy();
  });

  it('renders framework titles', () => {
    render(<FrameworkOperations />);
    expect(screen.getAllByText('CMMC Level 2').length).toBeGreaterThan(0);
    expect(screen.getAllByText('SOC 2 Type II').length).toBeGreaterThan(0);
  });
});
