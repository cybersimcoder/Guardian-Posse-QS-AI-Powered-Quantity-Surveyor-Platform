import { useId, useMemo, useState } from "react";
import { useListCrmTags, getListCrmTagsQueryKey } from "@workspace/api-client-react";
import { Plus, X, Tag } from "lucide-react";
import { useGpAuthState } from "@/lib/gp-auth";
import { authScope } from "@/components/ContactJourney";

export const MAX_TAGS = 50;
export const MAX_TAG_LENGTH = 200;

/** Validate adding `raw` to `current`. Returns error text or the normalized tag. */
export function validateTag(raw: string, current: string[]): { tag?: string; error?: string } {
  const tag = raw.trim();
  if (!tag) return { error: "Enter a tag name before adding." };
  if (tag.length > MAX_TAG_LENGTH) return { error: `Tags can be at most ${MAX_TAG_LENGTH} characters.` };
  if (current.some(t => t.toLowerCase() === tag.toLowerCase())) return { error: `"${tag}" is already on this record.` };
  if (current.length >= MAX_TAGS) return { error: `A record can have at most ${MAX_TAGS} tags. Remove one first.` };
  return { tag };
}

/** Case-insensitive dedup preserving the first casing seen. */
export function dedupeTags(tags: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of tags) {
    const t = raw.trim();
    if (!t || seen.has(t.toLowerCase())) continue;
    seen.add(t.toLowerCase());
    out.push(t);
  }
  return out;
}

export function useCrmTagCatalog() {
  const auth = useGpAuthState();
  return useListCrmTags({
    query: {
      queryKey: [...getListCrmTagsQueryKey(), authScope(auth)],
      enabled: auth.status === "ready",
      staleTime: 30_000,
    },
  });
}

export default function CrmTagInput({ value, onChange, disabled, id, label = "Tags", hint }: {
  value: string[]; onChange: (next: string[]) => void; disabled?: boolean; id?: string; label?: string; hint?: string;
}) {
  const auto = useId();
  const inputId = id ?? `crm-tags-${auto}`;
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const catalog = useCrmTagCatalog();

  const suggestions = useMemo(() => {
    const selected = new Set(value.map(t => t.toLowerCase()));
    const q = text.trim().toLowerCase();
    return dedupeTags(catalog.data ?? [])
      .filter(t => !selected.has(t.toLowerCase()) && (!q || t.toLowerCase().includes(q)))
      .slice(0, 12);
  }, [catalog.data, value, text]);

  const add = (raw: string) => {
    const r = validateTag(raw, value);
    if (r.error) { setError(r.error); return; }
    // Reuse the existing catalog casing if this matches a known tag.
    const known = (catalog.data ?? []).find(t => t.toLowerCase() === r.tag!.toLowerCase());
    onChange([...value, known ?? r.tag!]);
    setText("");
    setError("");
  };
  const remove = (tag: string) => { onChange(value.filter(t => t !== tag)); setError(""); };

  return (
    <div className="space-y-1.5" data-testid="crm-tag-input">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={inputId} className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
          <Tag className="w-3 h-3 text-primary" aria-hidden="true" />{label}
        </label>
        <span className="text-[10px] font-mono text-muted-foreground/60" data-testid="text-tag-count">{value.length}/{MAX_TAGS}</span>
      </div>
      {hint && <p className="text-[10px] text-muted-foreground/70">{hint}</p>}
      <ul className="flex flex-wrap gap-1.5 min-h-[1.5rem]" aria-label={`${label} selected`}>
        {value.length === 0 && <li className="text-[11px] font-mono text-muted-foreground/50 italic">No tags</li>}
        {value.map(tag => (
          <li key={tag} className="inline-flex items-center gap-1 max-w-full border border-primary/40 bg-primary/10 pl-2 pr-0.5 py-0.5 text-[11px] font-mono text-primary">
            <span className="truncate" title={tag}>{tag}</span>
            <button type="button" disabled={disabled} onClick={() => remove(tag)} aria-label={`Remove tag ${tag}`}
              data-testid={`button-remove-tag-${tag}`}
              className="p-0.5 text-primary/70 hover:text-foreground hover:bg-primary/20 disabled:opacity-40">
              <X className="w-3 h-3" />
            </button>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap sm:flex-nowrap gap-1.5">
        <input id={inputId} value={text} disabled={disabled} maxLength={MAX_TAG_LENGTH + 50}
          data-testid="input-tag" placeholder="Type a tag, press Enter"
          aria-invalid={!!error} aria-describedby={error ? `${inputId}-error` : undefined}
          onChange={e => { setText(e.target.value); if (error) setError(""); }}
          onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); add(text); } }}
          className="flex-1 min-w-0 bg-background border border-border/60 px-2.5 py-1.5 text-sm font-mono focus:outline-none focus:border-primary rounded-none" />
        <button type="button" disabled={disabled} onClick={() => add(text)} data-testid="button-add-tag"
          className="inline-flex items-center gap-1 border border-primary/50 px-2.5 py-1.5 text-xs font-mono uppercase text-primary hover:bg-primary/10 disabled:opacity-40">
          <Plus className="w-3 h-3" />Add
        </button>
        {value.length > 0 && (
          <button type="button" disabled={disabled} onClick={() => { onChange([]); setError(""); }} data-testid="button-clear-tags"
            className="border border-border/60 px-2.5 py-1.5 text-xs font-mono uppercase text-muted-foreground hover:text-foreground disabled:opacity-40">
            Clear
          </button>
        )}
      </div>
      {error && <p id={`${inputId}-error`} role="alert" className="text-[11px] font-mono text-red-400" data-testid="text-tag-error">{error}</p>}
      {catalog.isError && <p className="text-[10px] font-mono text-amber-300" data-testid="text-tag-catalog-error">Existing tags could not be loaded; you can still type tags.</p>}
      {suggestions.length > 0 && (
        <div className="flex flex-wrap gap-1" aria-label="Existing tags">
          <span className="text-[10px] font-mono uppercase text-muted-foreground/60 mr-1 self-center">Reuse:</span>
          {suggestions.map(t => (
            <button key={t} type="button" disabled={disabled} onClick={() => add(t)} aria-label={`Add existing tag ${t}`}
              data-testid={`button-suggest-tag-${t}`}
              className="border border-dashed border-border/70 px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground hover:border-primary hover:text-primary disabled:opacity-40">
              + {t}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
