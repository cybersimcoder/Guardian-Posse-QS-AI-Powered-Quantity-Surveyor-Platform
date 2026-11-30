import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { GovernorPayloadEditor } from './GovernorPayloadEditor';

vi.mock('@/lib/api', () => ({ getApiBase: () => '', apiHeaders: () => ({ Authorization: 'Bearer fixture' }) }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const project = { id: 42, name: 'Project input' };
function Harness({ locked = false, toolId = 'echo.record', initial = '' }) {
  const [value, setValue] = useState(initial);
  return <GovernorPayloadEditor project={project} scope="actor-a" agentId="agent" toolId={toolId}
    policy={null} value={value} locked={locked} onChange={setValue} />;
}
function setup(props: Parameters<typeof Harness>[0] = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={queryClient}><Harness {...props} /></QueryClientProvider>);
}
const value = () => (screen.getByLabelText('Payload Data') as HTMLTextAreaElement).value;
describe('project-derived Governor payload editor', () => {
  it('loads scoped real project inputs and generates the complete editable starter', async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: 42, name: 'Project input', clientName: 'Real client', address: 'Real address', ownerEmail: 'do-not-copy@example.test' })));
    vi.stubGlobal('fetch', fetcher);
    setup();
    await waitFor(() => expect(JSON.parse(value()).project.clientName).toBe('Real client'));
    expect(value()).not.toContain('do-not-copy');
    expect(fetcher).toHaveBeenCalledWith('/api/projects/42', expect.objectContaining({ headers: { Authorization: 'Bearer fixture' }, credentials: 'omit' }));
    expect(JSON.parse(value()).reviewStatus).toBe('draft_not_approved');
  });
  it('preserves edits when tool changes and requires explicit replacement confirmation', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify(project))));
    const queryClient = new QueryClient();
    const view = (toolId: string) => <QueryClientProvider client={queryClient}><Harness toolId={toolId} /></QueryClientProvider>;
    const { rerender } = render(view('echo.record'));
    await waitFor(() => expect(value()).toContain('projectInputs'));
    fireEvent.change(screen.getByLabelText('Payload Data'), { target: { value: '{"my":"manual input"}' } });
    rerender(view('hash.sha256'));
    expect(value()).toBe('{"my":"manual input"}');
    fireEvent.click(screen.getByRole('button', { name: 'Rebuild from project inputs' }));
    expect(value()).toBe('{"my":"manual input"}');
    fireEvent.click(screen.getByRole('button', { name: 'Replace my draft' }));
    await waitFor(() => expect(typeof JSON.parse(value())).toBe('string'));
  });
  it('never overwrites a locked proposal with fetched details', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify(project))));
    setup({ locked: true, initial: '{"exact":"approved bytes"}' });
    await waitFor(() => expect(screen.queryByText('Loading recorded project inputs…')).toBeNull());
    expect(value()).toBe('{"exact":"approved bytes"}');
    expect((screen.getByLabelText('Payload Data') as HTMLTextAreaElement).disabled).toBe(true);
    expect(screen.queryByRole('button', { name: 'Rebuild from project inputs' })).toBeNull();
  });
  it('rejects foreign project details and leaves unknown fields unprovided', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: 99, name: 'Foreign project', clientName: 'Foreign client' }))));
    setup();
    await screen.findByRole('button', { name: 'Retry project inputs' });
    expect(value()).not.toContain('Foreign');
    expect(JSON.parse(value()).project.id).toBe(42);
    expect(JSON.parse(value()).project.clientName).toBeNull();
  });
});
