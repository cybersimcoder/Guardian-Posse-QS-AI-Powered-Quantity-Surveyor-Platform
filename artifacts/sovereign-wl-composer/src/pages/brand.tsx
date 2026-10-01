import { useEffect, useMemo, useState } from 'react';
import { createCustomerApi, CustomerApiError, useCustomerSession, validateLogo, type Membership } from '@/lib/customer-api';
import { applyBfsLogo } from '@/lib/bfs-logo';
import { useWorkspaceStore } from '@/lib/use-workspace';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Palette, RefreshCw, Layers, UploadCloud, ShieldCheck } from 'lucide-react';

export default function BrandPage() {
  const session = useCustomerSession();
  return <BrandSession key={session.userId ?? 'signed-out'} />;
}

function BrandSession() {
  const session = useCustomerSession();
  const api = useMemo(() => createCustomerApi(session), [session.userId, session.getToken, session.currentUserId]);
  const { config, isLoaded, updateConfig } = useWorkspaceStore();
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [slug, setSlug] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [bfsPreview, setBfsPreview] = useState(false);
  const bfsLogoSrc = `${import.meta.env.BASE_URL}brown-federal-services-logo.png`;
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [logoError, setLogoError] = useState('');
  const [logoMessage, setLogoMessage] = useState('');
  const [version, setVersion] = useState(0);
  const [identityRevision, setIdentityRevision] = useState(0);

  useEffect(() => {
    if (!session.isSignedIn || !session.userId) { setMemberships([]); setSlug(''); setLoading(false); return; }
    let live = true;
    setLoading(true);
    api.me().then(result => {
      if (!live) return;
      setMemberships(result.memberships ?? []);
      setSlug(previous => result.memberships?.some(m => m.slug === previous) ? previous : result.memberships?.[0]?.slug ?? '');
      setLogoError('');
    }).catch(cause => { if (live) { setMemberships([]); setSlug(''); setLogoError(cause instanceof Error ? cause.message : 'Could not load membership.'); } })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [identityRevision, session.isSignedIn, session.userId, api]);
  useEffect(() => {
    let live = true;
    setLogoUrl('');
    if (!slug) return;
    api.logo(slug).then(blob => {
      if (!live) return;
      setLogoUrl(URL.createObjectURL(blob));
    }).catch(cause => {
      if (live && (!(cause instanceof CustomerApiError) || cause.status !== 404)) setLogoError(cause instanceof Error ? cause.message : 'Could not load logo.');
    });
    return () => { live = false; };
  }, [slug, version, api]);
  useEffect(() => () => { if (logoUrl) URL.revokeObjectURL(logoUrl); }, [logoUrl]);
  useEffect(() => {
    const clearOnFocus = () => { setLogoUrl(''); setSlug(''); setMemberships([]); setIdentityRevision(value => value + 1); };
    window.addEventListener('focus', clearOnFocus);
    return () => window.removeEventListener('focus', clearOnFocus);
  }, []);

  async function uploadLogo(file?: File) {
    if (!file || !slug) return;
    const invalid = validateLogo(file);
    if (invalid) { setLogoError(invalid); return; }
    setUploading(true); setLogoError(''); setLogoMessage('');
    try {
      await api.uploadLogo(slug, file);
      setVersion(value => value + 1);
      setLogoMessage('Logo saved privately for this customer workspace.');
    } catch (cause) { setLogoError(cause instanceof Error ? cause.message : 'Logo upload failed.'); }
    finally { setUploading(false); }
  }

  async function applyBfs() {
    const target = slug;
    setUploading(true); setLogoError(''); setLogoMessage('');
    try {
      await applyBfsLogo({
        slug: target, role: memberships.find(m => m.slug === target)?.role,
        baseUrl: import.meta.env.BASE_URL, upload: (s, f) => api.uploadLogo(s, f),
      });
      setVersion(value => value + 1);
      setLogoMessage(`BFS logo saved for /${target}. Other workspaces were not changed.`);
    } catch (cause) { setLogoError(cause instanceof Error ? cause.message : 'Could not apply the BFS logo.'); }
    finally { setUploading(false); }
  }

  if (!isLoaded) return null;

  return (
    <div className="p-4 md:p-8 max-w-6xl mx-auto w-full animate-in fade-in duration-500">
      <div className="mb-6 md:mb-8">
        <h1 className="text-2xl md:text-3xl font-bold font-sans tracking-tight mb-2">Brand & Identity</h1>
        <p className="text-muted-foreground max-w-3xl text-sm md:text-base">
          Guardian Posse remains the platform brand. Configure the customer-facing workspace identity—currently
          BFS AI for compliance posture—without changing the governed product boundaries underneath it.
          Text, slug, and colors on this page are local preview settings only. The customer logo below is stored securely on the server.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        
        {/* Editor Side */}
        <div className="space-y-6">
          <Card className="border-accent/30">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg"><ShieldCheck className="h-5 w-5 text-accent" /> Customer logo · server-backed</CardTitle>
              <CardDescription>Private tenant logo, available to verified members. Only workspace superusers can replace it. PNG, JPEG, or WebP up to 2 MiB.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {!session.isLoaded ? <div className="h-20 animate-pulse rounded-lg bg-muted" aria-label="Loading Clerk session" /> : !session.isSignedIn ? <div className="rounded-lg border bg-secondary/20 p-4"><p className="text-sm font-semibold">Verified Clerk sign-in required</p><p className="mt-1 text-xs text-muted-foreground">Customer logos are private to verified Clerk members. Your Pi Fleet session does not grant customer access.</p><Button className="mt-3" size="sm" onClick={session.needsVerification ? session.openUserProfile : session.openSignIn} data-testid="button-logo-clerk-sign-in">{session.needsVerification ? 'Verify email in Clerk profile' : 'Sign in with Clerk'}</Button><p className="mt-2 text-xs text-muted-foreground">If sign-in does not open, ask an administrator to configure Clerk for this deployment.</p></div> : loading ? <div className="h-20 animate-pulse rounded-lg bg-muted" aria-label="Loading logo workspace" /> : memberships.length ? <>
                <div className="space-y-2"><Label htmlFor="logo-workspace">Customer workspace</Label><select id="logo-workspace" data-testid="select-logo-workspace" value={slug} onChange={e => { setSlug(e.target.value); setLogoError(''); setLogoMessage(''); }} className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm">{memberships.map(member => <option key={member.slug} value={member.slug}>{member.name || member.slug} · /{member.slug} · {member.role}</option>)}</select></div>
                <div className="flex items-center gap-4 rounded-lg border bg-secondary/20 p-4">
                  <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-background">{logoUrl ? <img src={logoUrl} alt={`Saved logo for ${slug}`} data-testid="img-saved-logo" className="max-h-full max-w-full object-contain" /> : <UploadCloud className="h-7 w-7 text-muted-foreground" />}</div>
                  <div className="min-w-0"><p className="text-sm font-medium">{logoUrl ? 'Saved customer logo' : 'No saved logo yet'}</p><p className="mt-1 text-xs text-muted-foreground">Stored privately for /{slug}. The local monogram below is only a preview.</p></div>
                </div>
                {memberships.find(member => member.slug === slug)?.role === 'superuser' ? <div className="space-y-2"><Label htmlFor="logo-file">Upload replacement</Label><Input id="logo-file" data-testid="input-logo-file" type="file" accept="image/png,image/jpeg,image/webp" disabled={uploading} onChange={e => { void uploadLogo(e.target.files?.[0]); e.target.value = ''; }} /><p className="text-xs text-muted-foreground">{uploading ? 'Uploading securely…' : 'A new upload replaces the saved logo for this tenant.'}</p></div> : <p className="text-xs text-muted-foreground">Ask a workspace superuser to change the logo.</p>}
              </> : <p className="text-sm text-muted-foreground">No customer membership found. Sign in with a verified customer account or request access from a superuser.</p>}
              {logoError && <p role="alert" data-testid="error-logo" className="text-sm text-destructive">{logoError}</p>}
              {logoMessage && <p role="status" data-testid="status-logo" className="text-sm text-emerald-700 dark:text-emerald-400">{logoMessage}</p>}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Organization Details</CardTitle>
              <CardDescription>Local preview only. These values are not saved to the customer server.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center gap-3 rounded-lg border bg-secondary/20 p-3">
                <img src={bfsLogoSrc} alt="Brown Federal Services" data-testid="img-bfs-preset" className="h-12 w-16 rounded bg-black object-contain" />
                <div className="min-w-0 flex-1"><p className="text-sm font-medium">BFS brand preset</p><p className="text-xs text-muted-foreground">The toggle is a temporary local preview. Saving is a separate action below.</p>
                  {session.isSignedIn && slug && <Button type="button" size="sm" className="mt-2" disabled={uploading} onClick={() => void applyBfs()} data-testid="button-apply-bfs-logo">Apply BFS logo to /{slug}</Button>}</div>
                <Button type="button" size="sm" variant={bfsPreview ? 'default' : 'outline'} aria-pressed={bfsPreview} onClick={() => setBfsPreview(v => !v)} data-testid="button-bfs-preset">{bfsPreview ? 'Using BFS logo' : 'Use BFS logo'}</Button>
              </div>
              <div className="space-y-2">
                <Label htmlFor="orgName">Organization Name</Label>
                <Input 
                  id="orgName" 
                  value={config.organizationName}
                  onChange={(e) => updateConfig({ organizationName: e.target.value })}
                  data-testid="input-org-name"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="slug">Workspace Slug</Label>
                <div className="flex">
                  <span className="inline-flex items-center px-2 sm:px-3 rounded-l-md border border-r-0 border-input bg-muted text-muted-foreground text-xs sm:text-sm font-mono truncate max-w-[100px] sm:max-w-none shrink-0">
                    gp-node.net/
                  </span>
                  <Input 
                    id="slug" 
                    className="rounded-l-none font-mono text-xs sm:text-sm min-w-0"
                    value={config.workspaceSlug}
                    onChange={(e) => updateConfig({ workspaceSlug: e.target.value })}
                    data-testid="input-slug"
                  />
                </div>
                <p className="text-[11px] text-muted-foreground" data-testid="note-slug-preview">Local preview only. This slug selects a preview profile in this browser for your account. It does not activate or authenticate a real customer workspace; use Customer Access for that.</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="tagline">Tagline / Subtitle</Label>
                <Input 
                  id="tagline" 
                  value={config.tagline}
                  onChange={(e) => updateConfig({ tagline: e.target.value })}
                  data-testid="input-tagline"
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Visual Theme</CardTitle>
              <CardDescription>Local preview only. Colors and monogram are not saved to the customer server.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="primaryColor">Primary Color</Label>
                  <div className="flex gap-2">
                    <Input 
                      type="color" 
                      id="primaryColor" 
                      className="w-12 h-9 p-1 px-1 py-1"
                      value={config.primaryColor}
                      onChange={(e) => updateConfig({ primaryColor: e.target.value })}
                    />
                    <Input 
                      value={config.primaryColor}
                      onChange={(e) => updateConfig({ primaryColor: e.target.value })}
                      className="font-mono text-sm uppercase"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="accentColor">Accent Color</Label>
                  <div className="flex gap-2">
                    <Input 
                      type="color" 
                      id="accentColor" 
                      className="w-12 h-9 p-1 px-1 py-1"
                      value={config.accentColor}
                      onChange={(e) => updateConfig({ accentColor: e.target.value })}
                    />
                    <Input 
                      value={config.accentColor}
                      onChange={(e) => updateConfig({ accentColor: e.target.value })}
                      className="font-mono text-sm uppercase"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="logoText">Logo Monogram / Text</Label>
                <Input 
                  id="logoText" 
                  value={config.logoText}
                  onChange={(e) => updateConfig({ logoText: e.target.value })}
                  maxLength={10}
                  data-testid="input-logo-text"
                />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Live Preview Side */}
        <div className="lg:sticky lg:top-8 h-fit space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground font-mono">
            <Palette className="w-4 h-4" /> Local preview · not published
          </div>
          
          <div className="border rounded-xl overflow-hidden bg-background shadow-xl flex flex-col h-[500px]">
            {/* Mock App Shell Header */}
            <header 
              className="h-14 flex items-center px-4 justify-between text-white shrink-0"
              style={{ backgroundColor: config.primaryColor }}
            >
              <div className="flex items-center gap-3">
                <div 
                  className="w-8 h-8 rounded bg-white/20 flex items-center justify-center font-bold text-sm"
                  style={{ color: '#ffffff' }}
                >
                  {bfsPreview ? <img src={bfsLogoSrc} alt="Brown Federal Services" data-testid="img-bfs-preview" className="h-full w-full rounded object-contain bg-black" /> : logoUrl ? <img src={logoUrl} alt="" className="h-full w-full rounded object-contain" /> : config.logoText.substring(0, 2).toUpperCase() || 'GP'}
                </div>
                <span className="font-bold tracking-wide">{config.logoText || 'Workspace'}</span>
              </div>
              <div className="flex items-center gap-4 text-sm opacity-80">
                <span className="hidden sm:inline">Modules</span>
                <span className="hidden sm:inline">Settings</span>
                <div className="w-6 h-6 rounded-full bg-white/30" />
              </div>
            </header>

            {/* Mock App Body */}
            <div className="flex-1 bg-slate-50 dark:bg-slate-900 p-6 flex flex-col items-center justify-center text-center relative overflow-hidden">
              
              {/* Decorative background element using accent */}
              <div 
                className="absolute top-0 right-0 w-64 h-64 rounded-full blur-3xl opacity-10 -translate-y-1/2 translate-x-1/3"
                style={{ backgroundColor: config.accentColor }}
              />

              <div className="relative z-10 space-y-4 max-w-md w-full">
                <div 
                  className="mx-auto w-16 h-16 rounded-2xl flex items-center justify-center mb-6 shadow-lg"
                  style={{ backgroundColor: config.primaryColor }}
                >
                  <Layers className="w-8 h-8 text-white" />
                </div>
                <h2 className="text-2xl font-bold">{config.organizationName}</h2>
                <p className="text-muted-foreground text-sm">{config.tagline}</p>
                
                <div className="grid grid-cols-2 gap-3 mt-8">
                  <div className="h-24 rounded-lg bg-white dark:bg-slate-800 border shadow-sm p-4 text-left">
                    <div className="w-8 h-2 rounded bg-slate-200 dark:bg-slate-700 mb-4" />
                    <div className="w-full h-1.5 rounded bg-slate-100 dark:bg-slate-800 mb-2" />
                    <div className="w-2/3 h-1.5 rounded bg-slate-100 dark:bg-slate-800" />
                  </div>
                  <div className="h-24 rounded-lg bg-white dark:bg-slate-800 border shadow-sm p-4 text-left">
                    <div className="w-8 h-2 rounded bg-slate-200 dark:bg-slate-700 mb-4" />
                    <div 
                      className="w-full h-2 rounded mt-8" 
                      style={{ backgroundColor: config.accentColor }} 
                    />
                  </div>
                </div>

                <div className="mt-8 flex justify-center">
                  <div 
                    className="px-6 py-2 rounded-md text-white font-medium text-sm shadow-md"
                    style={{ backgroundColor: config.primaryColor }}
                  >
                    Primary Action
                  </div>
                </div>
              </div>
            </div>
          </div>
          
          <div className="text-xs text-center text-muted-foreground flex items-center justify-center gap-1 font-mono">
            <RefreshCw className="w-3 h-3" /> Local changes preview instantly; only uploaded logo persists server-side
          </div>
        </div>

      </div>
    </div>
  );
}
