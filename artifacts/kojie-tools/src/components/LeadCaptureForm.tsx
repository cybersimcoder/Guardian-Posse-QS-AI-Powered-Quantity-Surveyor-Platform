import { useState } from "react";
import { Mail, CheckCircle, Loader2, ChevronDown } from "lucide-react";

const API_BASE = "/api";

interface LeadCaptureFormProps {
  source: string;
  heading?: string;
  subheading?: string;
  compact?: boolean;
}

const JOB_ROLES = [
  { group: "Radiological Engineering", options: [
    "Radiological Engineer",
    "Senior Radiological Engineer",
    "Principal Radiological Engineer",
    "Radiation Protection (RP) Engineer",
    "RP / Radiological Engineer III",
  ]},
  { group: "Health Physics", options: [
    "Health Physicist (HP)",
    "Senior Health Physicist",
    "Chief Health Physicist / RSO",
    "Health Physics Technician (HP Tech)",
    "RP Supervisor / RP Manager",
  ]},
  { group: "Project / Management", options: [
    "D&D Project Manager",
    "Decommissioning Manager",
    "Site / Facility Manager",
    "Nuclear Project Engineer",
  ]},
  { group: "Other Technical", options: [
    "Nuclear Engineer",
    "Environmental Engineer / Scientist",
    "NRC / DOE Regulator",
    "Decommissioning Contractor",
    "Other",
  ]},
];

export default function LeadCaptureForm({
  source,
  heading = "Stay ahead of every NRC requirement",
  subheading = "Get expert updates on MARSSIM methodology, DCGL calculations, and NRC license termination — direct to your inbox.",
  compact = false,
}: LeadCaptureFormProps) {
  const [form, setForm] = useState({ name: "", email: "", company: "", role: "", message: "" });
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.email) return;
    setStatus("loading");
    setErrorMsg("");
    try {
      const res = await fetch(`${API_BASE}/leads`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, source }),
      });
      if (!res.ok) throw new Error("Failed");
      if (typeof (window as any).fbq === "function") {
        (window as any).fbq("track", "Lead");
      }
      setStatus("success");
    } catch {
      setStatus("error");
      setErrorMsg("Something went wrong — please try again.");
    }
  };

  if (status === "success") {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-8 text-center">
        <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
          <CheckCircle className="w-6 h-6 text-primary" />
        </div>
        <p className="font-bold text-foreground">You're on the list.</p>
        <p className="text-sm text-muted-foreground max-w-xs">
          We'll be in touch with updates on Kojie and the nuclear decommissioning space.
        </p>
      </div>
    );
  }

  if (compact) {
    return (
      <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2 w-full max-w-md">
        <input
          type="email"
          required
          placeholder="your@email.com"
          value={form.email}
          onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
          className="flex-1 px-4 py-2.5 rounded-lg bg-background border border-border text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary/60 transition-colors"
        />
        <button
          type="submit"
          disabled={status === "loading"}
          className="px-5 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-bold hover:opacity-90 transition-opacity disabled:opacity-60 flex items-center gap-2 whitespace-nowrap"
        >
          {status === "loading" ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Mail className="w-4 h-4" />
          )}
          Get Updates
        </button>
        {status === "error" && <p className="text-xs text-red-400 mt-1">{errorMsg}</p>}
      </form>
    );
  }

  return (
    <div className="bg-card border border-border rounded-2xl p-8 md:p-12 space-y-6">
      <div className="space-y-2 text-center">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-mono uppercase tracking-wider mb-2">
          <Mail className="w-3 h-3" />
          Expert Briefing
        </div>
        <h2 className="text-2xl md:text-3xl font-display font-bold text-foreground">{heading}</h2>
        <p className="text-muted-foreground max-w-xl mx-auto text-sm leading-relaxed">{subheading}</p>
      </div>

      <form onSubmit={handleSubmit} className="grid sm:grid-cols-2 gap-4 max-w-2xl mx-auto">
        <input
          type="text"
          placeholder="Your name"
          value={form.name}
          onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
          className="px-4 py-3 rounded-xl bg-background border border-border text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary/60 transition-colors"
        />
        <input
          type="email"
          required
          placeholder="Work email *"
          value={form.email}
          onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
          className="px-4 py-3 rounded-xl bg-background border border-border text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary/60 transition-colors"
        />
        <input
          type="text"
          placeholder="Organisation / Facility"
          value={form.company}
          onChange={(e) => setForm((f) => ({ ...f, company: e.target.value }))}
          className="px-4 py-3 rounded-xl bg-background border border-border text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary/60 transition-colors"
        />
        {/* Job title / role */}
        <div className="relative">
          <select
            value={form.role}
            onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
            className="w-full appearance-none px-4 py-3 pr-9 rounded-xl bg-background border border-border text-sm text-foreground focus:outline-none focus:border-primary/60 transition-colors"
          >
            <option value="">Your role / job title</option>
            {JOB_ROLES.map(group => (
              <optgroup key={group.group} label={`── ${group.group}`}>
                {group.options.map(opt => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </optgroup>
            ))}
          </select>
          <ChevronDown className="absolute right-3 top-3.5 w-4 h-4 text-muted-foreground pointer-events-none" />
        </div>

        <textarea
          placeholder="Tell us about your project (optional)"
          value={form.message}
          onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))}
          rows={3}
          className="px-4 py-3 rounded-xl bg-background border border-border text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary/60 transition-colors resize-none sm:col-span-2"
        />
        <div className="sm:col-span-2 flex flex-col items-center gap-2">
          <button
            type="submit"
            disabled={status === "loading"}
            className="w-full sm:w-auto px-8 py-3.5 rounded-xl bg-primary text-primary-foreground font-bold hover:opacity-90 transition-opacity disabled:opacity-60 flex items-center justify-center gap-2"
          >
            {status === "loading" ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Sending…
              </>
            ) : (
              <>
                <Mail className="w-4 h-4" />
                Get the Expert Briefing
              </>
            )}
          </button>
          {status === "error" && <p className="text-xs text-red-400">{errorMsg}</p>}
          <p className="text-xs text-muted-foreground">No spam. Unsubscribe anytime. Nuclear decommissioning professionals only.</p>
        </div>
      </form>
    </div>
  );
}
