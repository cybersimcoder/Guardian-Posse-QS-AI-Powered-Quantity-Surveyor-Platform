import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useEvidenceProjectScope } from '@/lib/evidenceProjectScope';

let actor = 'operator-a';
vi.mock('@/lib/projectGovernanceApi', () => ({ sessionScope: () => actor }));
const projects = [{ id: 7 }, { id: 8 }];

function Selector({ name, allowed = projects }: { name: string; allowed?: { id: number }[] }) {
  const selection = useEvidenceProjectScope(allowed);
  return <select aria-label={name} value={selection.projectId ?? ''} onChange={e => selection.select(Number(e.target.value) || null)}>
    <option value="">Choose project</option>
    {allowed.map(p => <option key={p.id} value={p.id}>{p.id}</option>)}
  </select>;
}
beforeEach(() => { actor = 'operator-a'; localStorage.clear(); });
afterEach(() => { cleanup(); localStorage.clear(); });

describe('shared evidence project selection', () => {
  it('shares explicit selection across mounted tabs and restores it after navigation', () => {
    const view = render(<><Selector name="Collection" /><Selector name="Pilots" /></>);
    expect((screen.getByLabelText('Collection') as HTMLSelectElement).value).toBe('');
    fireEvent.change(screen.getByLabelText('Collection'), { target: { value: '8' } });
    expect((screen.getByLabelText('Pilots') as HTMLSelectElement).value).toBe('8');
    view.unmount();
    render(<Selector name="Reports" />);
    expect((screen.getByLabelText('Reports') as HTMLSelectElement).value).toBe('8');
  });

  it('does not transfer a selection between users, even with the same authorized projects', () => {
    render(<Selector name="Collection" />);
    fireEvent.change(screen.getByLabelText('Collection'), { target: { value: '7' } });
    actor = 'operator-b';
    act(() => { window.dispatchEvent(new Event('gp-auth-changed')); });
    expect((screen.getByLabelText('Collection') as HTMLSelectElement).value).toBe('');
    actor = 'operator-a';
    act(() => { window.dispatchEvent(new Event('gp-auth-changed')); });
    expect((screen.getByLabelText('Collection') as HTMLSelectElement).value).toBe('7');
  });

  it('revalidates stored and externally changed selections against the current authorized list', () => {
    const view = render(<Selector name="Collection" />);
    fireEvent.change(screen.getByLabelText('Collection'), { target: { value: '7' } });
    view.rerender(<Selector name="Collection" allowed={[{ id: 8 }]} />);
    expect((screen.getByLabelText('Collection') as HTMLSelectElement).value).toBe('');
    localStorage.setItem('gp-evidence-project:operator-a', '999');
    act(() => { window.dispatchEvent(new Event('storage')); });
    expect((screen.getByLabelText('Collection') as HTMLSelectElement).value).toBe('');
  });

  it('never restores a signed-out project selection', () => {
    actor = 'anonymous';
    localStorage.setItem('gp-evidence-project:anonymous', '7');
    render(<Selector name="Collection" />);
    fireEvent.change(screen.getByLabelText('Collection'), { target: { value: '8' } });
    expect((screen.getByLabelText('Collection') as HTMLSelectElement).value).toBe('');
  });
});
