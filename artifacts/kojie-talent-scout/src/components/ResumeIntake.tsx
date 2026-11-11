import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle } from "lucide-react";
import { CandidateCareerWorkspace } from "@/components/CandidateCareerWorkspace";
import { ResumeBatchUpload } from "@/components/ResumeBatchUpload";
import { useSession } from "@/lib/auth";
import { ownerKey } from "@/lib/recruiting-forward-plan";
import { careerKeys, getCareerBaseline, getCareerOverview, linkCareerResumeCandidate, linkLegacyPipelineResume, importReceivedApplication, type ReceivedApplicationIntake, type CareerCandidate }
 from "@/lib/careerApi";

const msg = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");

function UnlinkedRow({ resumeKey, filename, reason, candidates }: { resumeKey: string; filename: string; reason: string; candidates: { contactId: number; name: string }[] }) {
  const qc = useQueryClient();
  const [contactId, setContactId] = useState("");
  const link = useMutation({
    mutationFn: () => linkCareerResumeCandidate(resumeKey, Number(contactId)),
    onSuccess: () => Promise.all(["career", "vault", "resume-vault", "recruiting-contacts"].map((k) => qc.invalidateQueries({ queryKey: [k] }))),
  });
  return (
    <li className="py-2 text-xs" data-testid={`unlinked-${resumeKey}`}>
      <div className="font-medium break-all">{filename}</div>
      <div className="text-muted-foreground">{reason}</div>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <select aria-label={`Candidate for ${filename}`} value={contactId} onChange={(e) => setContactId(e.target.value)} className="rounded border border-border bg-input px-2 py-1">
          <option value="">Choose a candidate</option>
          {candidates.map((c) => <option key={c.contactId} value={c.contactId}>{c.name}</option>)}
        </select>
        <button type="button" disabled={!contactId || link.isPending} onClick={() => link.mutate()} data-testid={`button-link-${resumeKey}`}
          className="rounded-md border border-border px-2 py-1 disabled:opacity-60">{link.isPending ? "Linking…" : "Link to candidate"}</button>
        {link.error && <span role="alert" className="text-destructive">{msg(link.error)}</span>}
      </div>
    </li>
  );
}

function LegacyRow({ h, candidate }: { h: { id: number; source: string; jobTitle: string; status: string; resumeKey: string | null; recordedAt: string | null }; candidate?: CareerCandidate }) {
  const qc = useQueryClient();
  const [key, setKey] = useState("");
  const [confirm, setConfirm] = useState(false);
  const link = useMutation({
    mutationFn: () => linkLegacyPipelineResume(h.id, key),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["career"] }),
  });
  const date = h.recordedAt ? ` · ${h.recordedAt.slice(0, 10)}` : " · date unknown";
  return (
    <li data-testid={`legacy-${h.id}`}>
      {h.jobTitle} · {h.status} · {h.source} · {h.resumeKey ? `resume ${h.resumeKey}` : "resume not recorded: needs review"}{date}
      {!h.resumeKey && (
        <div className="mt-1 flex flex-wrap items-center gap-2">
          {!candidate || candidate.resumes.length === 0 ? <span className="text-muted-foreground">No resume version exists for this candidate yet. Upload one first.</span> : (<>
            <select aria-label={`Resume version for ${h.jobTitle}`} value={key} onChange={(e) => { setKey(e.target.value); setConfirm(false); }} className="rounded border border-border bg-input px-2 py-1">
              <option value="">Choose a version</option>
              {candidate.resumes.map((r) => <option key={r.key} value={r.key}>{r.filename}</option>)}
            </select>
            {!confirm
              ? <button type="button" disabled={!key} onClick={() => setConfirm(true)} data-testid={`button-assoc-${h.id}`} className="rounded-md border border-border px-2 py-1 disabled:opacity-60">Associate</button>
              : <span role="alertdialog" className="flex flex-wrap items-center gap-2">
                  This is your historical association. It does not prove this file was the one originally submitted, and it cannot be changed afterward.
                  <button type="button" disabled={link.isPending} onClick={() => link.mutate()} data-testid={`button-confirm-assoc-${h.id}`} className="rounded-md bg-primary px-2 py-1 text-primary-foreground">{link.isPending ? "Saving…" : "Confirm association"}</button>
                  <button type="button" className="underline" onClick={() => setConfirm(false)}>Cancel</button>
                </span>}
            {link.error && <span role="alert" className="text-destructive">{msg(link.error)}</span>}
          </>)}
        </div>
      )}
    </li>
  );
}

function ReceivedRow({ a, candidates }: { a: ReceivedApplicationIntake; candidates: { contactId: number; name: string; email?: string | null }[] }) {
  const qc = useQueryClient();
  const [contactId, setContactId] = useState("");
  const imp = useMutation({
    mutationFn: () => importReceivedApplication(a.id, contactId ? Number(contactId) : undefined),
    onSuccess: () => Promise.all(["career", "vault", "resume-vault", "recruiting-contacts"].map((k) => qc.invalidateQueries({ queryKey: [k] }))),
  });
  return (
    <li className="py-2" data-testid={`received-${a.id}`}>
      <div className="font-medium">{a.jobTitle} · {a.candidateName ?? "Name not recorded"}{a.candidateEmail ? ` · ${a.candidateEmail}` : ""}</div>
      <div className="text-muted-foreground">{a.status} · {a.resumeFilename}{a.recordedAt ? ` · ${a.recordedAt.slice(0, 10)}` : " · date unknown"}</div>
      {a.resumeKey ? <div data-testid={`received-imported-${a.id}`}>Already imported as {a.resumeKey}.</div>
        : !a.canImport ? <p data-testid={`received-blocked-${a.id}`} className="text-amber-300">The retained resume snapshot is missing or failed verification, so it cannot be imported. Upload the correct document above and record this application manually. The account primary resume is not used.</p>
        : (
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <select aria-label={`Candidate for application ${a.id}`} value={contactId} onChange={(e) => setContactId(e.target.value)} className="rounded border border-border bg-input px-2 py-1">
              <option value="">New candidate</option>
              {candidates.map((c) => <option key={c.contactId} value={c.contactId}>{c.name}{c.email ? ` · ${c.email}` : ""}</option>)}
            </select>
            <button type="button" disabled={imp.isPending} onClick={() => imp.mutate()} data-testid={`button-import-${a.id}`} className="rounded-md border border-border px-2 py-1 disabled:opacity-60">{imp.isPending ? "Importing…" : "Import applicant"}</button>
            {imp.error && <span role="alert" className="text-destructive">{msg(imp.error)} If the email already belongs to a candidate, select that candidate and import again.</span>}
          </div>
        )}
    </li>
  );
}

export function ResumeIntake() {
  const qc = useQueryClient();
  const session = useSession();
  const acct = `${session?.email ?? "anon"}|${ownerKey()}`;
  useEffect(() => () => { qc.removeQueries({ queryKey: ["career"] }); }, [acct, qc]);
  return <ResumeIntakeInner key={acct} />;
}

function ResumeIntakeInner() {
  const overview = useQuery({ queryKey: careerKeys.overview(null), queryFn: () => getCareerOverview(null), staleTime: 30_000 });
  const baseline = useQuery({ queryKey: careerKeys.baseline(), queryFn: getCareerBaseline, staleTime: 30_000 });
  const [contactId, setContactId] = useState<string>("");
  const cands = overview.data?.candidates ?? [];
  const b = baseline.data;
  const selectable: { contactId: number; name: string; email?: string | null }[] = [...cands, ...(b?.contactsWithoutResume ?? [])]
    .filter((c, i, a) => a.findIndex((x) => x.contactId === c.contactId) === i);
  const unresolvedLegacy = b?.legacyHistory.filter((h) => !h.resumeKey).length ?? 0;
  const unresolved = b ? (b.receivedApplications?.filter((a) => !a.resumeKey).length ?? 0) + b.unlinkedResumes.length + b.contactsWithoutResume.length + unresolvedLegacy : 0;
  return (
    <section data-testid="resume-intake" aria-label="Bulk resume intake" className="mb-6 rounded-xl border border-border bg-card/60 p-4 space-y-3">
      <h2 className="text-lg font-semibold">Bulk resume intake</h2>
      <p className="text-xs text-muted-foreground">Uploads are stored as separate resume versions. No scout is created, nothing is scored against a scout, and no outreach is drafted.</p>
      <label className="block text-xs">Add as a new version for
        <select data-testid="select-intake-candidate" value={contactId} onChange={(e) => setContactId(e.target.value)} className="mt-1 w-full rounded-md border border-border bg-input px-2 py-1.5 text-sm">
          <option value="">New candidate (created from the resume)</option>
          {selectable.map((c) => <option key={c.contactId} value={c.contactId}>{c.name}{c.email ? ` · ${c.email}` : ""}</option>)}
        </select>
      </label>
      <p className="text-[11px] text-muted-foreground">Resumes are never linked to a candidate by name. The default creates a new candidate. If the resume email already belongs to an existing candidate the upload is refused; select that candidate here and upload again.</p>
      <ResumeBatchUpload scoutId={null} contactId={contactId ? Number(contactId) : undefined} />
      {baseline.error && <div role="alert" className="flex items-center gap-2 text-sm text-destructive"><AlertCircle className="w-4 h-4" />{msg(baseline.error)}
        <button type="button" className="underline" onClick={() => baseline.refetch()}>Retry</button></div>}
      {b && (
        <div className="space-y-3" data-testid="career-baseline">
          <p data-testid="text-unresolved" className="text-xs font-medium">{unresolved > 0 ? `Alignment incomplete: ${unresolved} unresolved (${b.unlinkedResumes.length} unlinked resumes, ${b.contactsWithoutResume.length} contacts without a resume, ${unresolvedLegacy} history rows without a resume, ${b.receivedApplications?.filter((a) => !a.resumeKey).length ?? 0} received applications not imported).` : "No unresolved items in this view. This is a read of current records, not a migration report."}</p>
          <p className="text-xs text-muted-foreground">{b.resumeCount} resumes, {b.candidateCount} candidates. {b.note}</p>
          {b.unlinkedResumes.length > 0 && (
            <div><h3 className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Unlinked resumes ({b.unlinkedResumes.length})</h3>
              <ul className="divide-y divide-border">{b.unlinkedResumes.map((u) => <UnlinkedRow key={u.resumeKey} {...u} candidates={selectable} />)}</ul></div>
          )}
          {b.contactsWithoutResume.length > 0 && (
            <div className="text-xs"><h3 className="font-mono uppercase tracking-widest text-muted-foreground">Contacts with no resume</h3>
              <p>{b.contactsWithoutResume.map((c) => c.name).join(", ")}</p></div>
          )}
          {(b.receivedApplications?.length ?? 0) > 0 && (
            <div className="text-xs" data-testid="received-applicants">
              <h3 className="font-mono uppercase tracking-widest text-muted-foreground">Received applicants (your posted jobs)</h3>
              <p className="text-muted-foreground">Applications candidates sent to postings you own. Importing creates a resume version and a tracker marked Received platform submission, not employer confirmation. A text snapshot is not an original file. No outreach is sent. These are separate from your own portal submissions.</p>
              <ul className="divide-y divide-border">{b.receivedApplications!.map((a) => <ReceivedRow key={a.id} a={a} candidates={selectable} />)}</ul>
            </div>
          )}
          <div className="text-xs" data-testid="baseline-history">
            <h3 className="font-mono uppercase tracking-widest text-muted-foreground">Historical evidence (review only)</h3>
            <p className="text-muted-foreground">Outreach and pipeline activity is not treated as an application. Entries below show what was recorded, and which resume if any.</p>
            {b.legacyHistory.length === 0 && b.portalApplications.length === 0 && <p>No historical records.</p>}
            <ul className="space-y-1 mt-1">
              {b.legacyHistory.map((h) => <LegacyRow key={`l${h.id}`} h={h} candidate={cands.find((c) => c.candidateKey === h.candidateKey)} />)}
              {b.portalApplications.map((p) => (
                <li key={`p${p.id}`}>{p.jobTitle} · {p.status} · portal · {p.resumeFilename}{p.recordedAt ? ` · ${p.recordedAt.slice(0, 10)}` : " · date unknown"}</li>))}
            </ul>
          </div>
        </div>
      )}
      <CandidateCareerWorkspace scoutId={null} />
    </section>
  );
}
