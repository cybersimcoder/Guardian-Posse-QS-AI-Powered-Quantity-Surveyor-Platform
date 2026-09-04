import { afterEach, describe, it, expect } from 'vitest';
import { cleanup, render, screen, fireEvent } from '@testing-library/react';
import ReportStudio from './ReportStudio';

afterEach(cleanup);

describe('ReportStudio', () => {
  it('renders without crashing', () => {
    render(<ReportStudio />);
    expect(screen.getByText('Report Studio')).toBeTruthy();
    expect(screen.getByText('Generate static, self-contained HTML evidence packages for review', { exact: false })).toBeTruthy();
  });

  it('can add a finding', () => {
    render(<ReportStudio />);
    expect(screen.queryByDisplayValue('New finding')).toBeNull();
    
    const addFindingBtn = screen.getByRole('button', { name: /Add Finding/i });
    fireEvent.click(addFindingBtn);
    
    expect(screen.getByDisplayValue('New finding')).toBeTruthy();
  });
});
