import React, { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { WorkspacePackageManifest } from '@workspace/api-client-react';
import { useManifest } from './use-setup-data';

type Model = ReturnType<typeof useManifest>;
const btn = 'min-h-11 rounded-md border border-border px-4 py-2 text-sm hover:bg-muted disabled:opacity-40';

export default function WorkspacePackage({ model }: { model: Model }) {
  return <section id="workspace-package" className="rounded-xl border border-border bg-card p-5 space-y-4" aria-labelledby="workspace-package-title">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><p className="text-xs font-mono uppercase tracking-widest text-amber-800">Workspace-bound control plane</p>
        <h2 id="workspace-package-title" className="text-xl font-semibold mt-1">Full package manifest &amp; SpiderClaw roles</h2></div>
      <button type="button" className={btn} disabled={!model.session.isSignedIn} onClick={() => { void model.directory.refetch(); if (model.workspaceSlug) void model.query.refetch(); }}>Refresh package</button>
    </div>
    {model.workspaces.length > 0 && <label className="block text-sm">Authorized workspace
      <select className="block mt-1 min-h-11 w-full rounded-md border bg-background px-3" value={model.workspaceSlug} onChange={e => model.setWorkspaceSlug(e.target.value)}>
        {!model.workspaceSlug && <option value="" disabled>Select an authorized workspace</option>}
        {model.workspaces.map(member => <option key={member.slug} value={member.slug}>{member.name ?? member.slug}</option>)}
      </select></label>}
    {!model.data ? <div role={model.status === 'loading' ? 'status' : 'alert'} className="text-sm text-muted-foreground">
      {model.reason}
      {!model.session.isSignedIn && <button type="button" className={`${btn} block mt-3`} onClick={model.session.needsVerification ? model.session.openUserProfile : model.session.openSignIn}>Verify workspace sign-in</button>}
    </div> : <PackageProfile key={`${model.session.userId}:${model.workspaceSlug}`} model={model} data={model.data} />}
  </section>;
}

function PackageProfile({ model, data }: { model: Model; data: WorkspacePackageManifest }) {
  const queryClient = useQueryClient();
  const [roleIds, setRoles] = useState(data.spiderclaw.roleIds);
  const [skillPackIds, setSkills] = useState(data.spiderclaw.skillPackIds);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => {
    setRoles(data.spiderclaw.roleIds); setSkills(data.spiderclaw.skillPackIds); setConfirmed(false);
  }, [data.spiderclaw.configuredAt]);
  const editable = data.workspace.role === 'superuser';
  const components = Array.isArray(data.manifest.components) ? data.manifest.components as Array<Record<string, unknown>> : [];
  function toggle(value: string, list: string[], set: (next: string[]) => void) {
    set(list.includes(value) ? list.filter(id => id !== value) : [...list, value]);
    setConfirmed(false);
  }
  async function save() {
    if (!confirmed || !editable) return;
    setBusy(true); setMessage('');
    try {
      const next = await model.api.configureSpiderclaw(model.workspaceSlug, {
        enabled: true, roleIds, skillPackIds, manifestDigest: data.manifestDigest, confirm: true,
      });
      queryClient.setQueryData(['workspace-package-manifest', model.session.userId, model.workspaceSlug], next);
      setMessage('SpiderClaw required desired state and role settings recorded for this workspace. Native execution is still awaiting target handoff and evidence.');
      setConfirmed(false);
      void queryClient.invalidateQueries({ queryKey: ['customer-audit'] });
    } catch (error) { setMessage(error instanceof Error ? error.message : 'The configuration could not be saved.'); }
    finally { setBusy(false); }
  }
  function download() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = `${data.workspace.slug}-package-manifest.json`; anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1_000);
  }
  return <div className="space-y-5">
    <p className="text-sm"><strong>{data.workspace.name}</strong> · package {String(data.manifest.manifestVersion ?? 'version unavailable')} · {components.length} declared components</p>
    <p className="text-xs font-mono break-all">Manifest SHA-256: {data.manifestDigest}</p>
    <details className="rounded-lg border p-3"><summary className="cursor-pointer text-sm font-semibold">Inspect all package components and the complete manifest</summary>
      <ul className="my-3 grid sm:grid-cols-2 gap-2 text-sm">{components.map(component => <li key={String(component.id)} className="rounded border p-2">{String(component.name ?? component.id)} <span className="text-muted-foreground">· {String(component.deliveryMode ?? 'delivery unspecified')}</span></li>)}</ul>
      <pre className="max-h-96 overflow-auto whitespace-pre text-xs bg-muted p-3" tabIndex={0}>{JSON.stringify(data.manifest, null, 2)}</pre>
    </details>
    <button type="button" className={btn} onClick={download}>Download workspace manifest JSON</button>
    <div className="rounded-lg border border-amber-600/40 p-4 space-y-3">
      <h3 className="font-semibold">SpiderClaw · required baseline</h3>
      <p className="text-sm">Workspace desired state: <strong>{data.spiderclaw.desiredState.replaceAll('_', ' ')}</strong>. Native runtime: <strong>NOT OBSERVED</strong>.</p>
      <p className="text-xs text-muted-foreground">These role bindings carry existing skills into the operator handoff. They do not ingest a shared corpus, create scheduled jobs, or start remote services.</p>
      <fieldset disabled={!editable || busy} className="space-y-3">
        <legend className="text-sm font-medium mb-2">Roles for this workspace</legend>
        {data.roleCatalog.map(role => <label key={role.id} className="flex items-start gap-3 text-sm"><input type="checkbox" className="mt-1" checked={roleIds.includes(role.id)} onChange={() => toggle(role.id, roleIds, setRoles)} /><span><strong>{role.name}</strong><span className="block text-xs text-muted-foreground">{role.description}</span></span></label>)}
      </fieldset>
      <fieldset disabled={!editable || busy} className="space-y-2">
        <legend className="text-sm font-medium mb-2">Existing skill-pack catalogue</legend>
        {data.skillCatalog.map(skill => <label key={skill.id} className="flex items-start gap-3 text-sm"><input type="checkbox" className="mt-1" checked={skillPackIds.includes(skill.id)} onChange={() => toggle(skill.id, skillPackIds, setSkills)} /><span>{skill.name}<span className="block text-xs text-muted-foreground">{skill.description}</span></span></label>)}
      </fieldset>
      {editable ? <>
        <label className="flex items-start gap-3 text-sm"><input type="checkbox" checked={confirmed} disabled={busy} onChange={e => setConfirmed(e.target.checked)} className="mt-1" /><span>I approve these required-baseline role settings. Native activation remains a separate target-local operation.</span></label>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btn} disabled={busy || !confirmed || !roleIds.length} onClick={() => void save()}>{busy ? 'Saving…' : 'Save required SpiderClaw roles'}</button>
        </div>
      </> : <p className="text-sm text-muted-foreground">Only an active workspace superuser can change these settings.</p>}
      {message && <p role="status" className="text-sm">{message}</p>}
    </div>
    <div className="space-y-2 text-sm">
      <h3 className="font-semibold">Operator handoff: activate on the intended host</h3>
      <ol className="list-decimal pl-5 space-y-2">
        <li>Export this workspace manifest and preserve the current Mac Hub, Sovereign Pi 1 and pentesting Pi 2. A standalone collector needs its own ARM64 Pi and identity.</li>
        <li>Verify the selected release signature against the operator-pinned key and confirm architecture and dependencies. A checksum alone does not authorize installation.</li>
        <li>On the installed Hub, open SpiderClaw Agent Hub to check local-model availability and host status; ingest only approved skill packs, then create and explicitly enable each job.</li>
        <li>For an existing Mac Hub, use its integrated SpiderClaw API and existing Hub supervisor; do not install a competing standalone daemon. A separately qualified standalone target uses its delivered native controller. Retain supervisor status and a fresh owner-bound device receipt; cloud-host commands are not Mac/Pi evidence.</li>
        <li>Review Installation &amp; receipts below. Missing release qualification, enrollment or target-local health remains a blocker, even with enabled workspace settings.</li>
      </ol>
      <nav className="flex flex-wrap gap-3 pt-2" aria-label="SpiderClaw operational pages">
        <a className="underline" href="/spiderclaw-agent-hub">Agent Hub instructions</a>
        <a className="underline" href="/spiderclaw-skill-packs">Existing skill packs</a>
        <a className="underline" href="/spiderclaw-jobs">Scheduled jobs</a>
      </nav>
    </div>
    <ul className="text-xs text-muted-foreground list-disc pl-5 space-y-1">{data.limitations.map(line => <li key={line}>{line}</li>)}</ul>
  </div>;
}
