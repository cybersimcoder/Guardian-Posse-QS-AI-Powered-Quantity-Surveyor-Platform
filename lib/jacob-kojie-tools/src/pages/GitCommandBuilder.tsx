import { useState, useMemo } from "react";
import { GitBranch, Copy, Check, AlertTriangle, Shield, ShieldAlert, ShieldOff } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

/* ─── Safety levels ─────────────────────────────────────────────────────── */
type Safety = "safe" | "caution" | "destructive";
const SAFETY_META: Record<Safety, { label: string; color: string; Icon: typeof Shield; bg: string; border: string }> = {
  safe:        { label: "Safe — reversible",          color: "text-green-400",  Icon: Shield,      bg: "bg-green-500/10",  border: "border-green-500/30"  },
  caution:     { label: "Caution — use with care",    color: "text-yellow-400", Icon: ShieldAlert, bg: "bg-yellow-500/10", border: "border-yellow-500/30" },
  destructive: { label: "Destructive — irreversible", color: "text-red-400",    Icon: ShieldOff,   bg: "bg-red-500/10",    border: "border-red-500/30"    },
};

/* ─── Command definitions ───────────────────────────────────────────────── */
type Category = "undo" | "cherry-pick" | "rebase" | "reflog" | "archive" | "tags" | "stash" | "bisect" | "submodule" | "worktree";

interface CmdResult {
  commands: string[];
  notes: string[];
  safety: Safety;
}

const CATEGORIES: { key: Category; label: string; desc: string }[] = [
  { key: "undo",       label: "Undo / Reset",            desc: "Revert commits, unstage files, discard changes" },
  { key: "cherry-pick",label: "Cherry-pick",             desc: "Apply specific commits to another branch" },
  { key: "rebase",     label: "Interactive Rebase",       desc: "Squash, reorder, edit, and drop commits" },
  { key: "reflog",     label: "Reflog Recovery",          desc: "Recover deleted branches and lost commits" },
  { key: "archive",    label: "Archive / Bundle",         desc: "Export repo as tar/zip or portable bundle" },
  { key: "tags",       label: "Tag Management",           desc: "Create, push, delete, and sign release tags" },
  { key: "stash",      label: "Stash Operations",         desc: "Save, apply, branch from, and clean stash" },
  { key: "bisect",     label: "Bisect (Bug Hunt)",        desc: "Binary search through history to find regressions" },
  { key: "submodule",  label: "Submodules",               desc: "Add, update, and remove git submodules" },
  { key: "worktree",   label: "Worktrees",                desc: "Multiple working directories from one repo" },
];

function CopyBtn({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={() => { navigator.clipboard.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }); }}
      className="p-1 rounded hover:bg-border/60 text-muted-foreground hover:text-foreground transition-colors shrink-0"
    >
      {copied ? <Check className="w-3.5 h-3.5 text-green-400" /> : <Copy className="w-3.5 h-3.5" />}
    </button>
  );
}

function CopyAll({ cmds }: { cmds: string[] }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={() => { navigator.clipboard.writeText(cmds.join("\n")).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }); }}
      className="flex items-center gap-1.5 text-xs text-primary hover:opacity-80 transition-opacity"
    >
      {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
      {copied ? "Copied!" : "Copy all"}
    </button>
  );
}

/* ── Field helpers ─────────────────────────────────────────────────────── */
function TF({ label, value, onChange, placeholder, mono = true }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; mono?: boolean }) {
  return (
    <div>
      <label className="text-xs text-muted-foreground uppercase tracking-wide font-mono block mb-1">{label}</label>
      <input
        type="text" value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder}
        className={`w-full bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none ${mono ? "font-mono" : ""}`}
      />
    </div>
  );
}

function NF({ label, value, onChange, min = 1, max = 100 }: { label: string; value: string; onChange: (v: string) => void; min?: number; max?: number }) {
  return (
    <div>
      <label className="text-xs text-muted-foreground uppercase tracking-wide font-mono block mb-1">{label}</label>
      <input
        type="number" value={value} onChange={e => onChange(e.target.value)} min={min} max={max}
        className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono text-foreground focus:border-primary focus:outline-none"
      />
    </div>
  );
}

function SF({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  return (
    <div>
      <label className="text-xs text-muted-foreground uppercase tracking-wide font-mono block mb-1">{label}</label>
      <select value={value} onChange={e => onChange(e.target.value)}
        className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
      >
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}

/* ── Category panels ───────────────────────────────────────────────────── */
function UndoPanel(): { fields: React.ReactNode; result: CmdResult } {
  const [mode, setMode] = useState("soft");
  const [n, setN] = useState("1");
  const [file, setFile] = useState("");
  const modeInfo: Record<string, { safety: Safety; desc: string }> = {
    soft:  { safety: "safe",        desc: "Move HEAD back — keeps changes staged. Files untouched." },
    mixed: { safety: "safe",        desc: "Move HEAD back — unstages changes. Files untouched." },
    hard:  { safety: "destructive", desc: "Move HEAD back and discard all changes. CANNOT BE UNDONE without reflog." },
  };
  const nSafe = Math.max(1, parseInt(n) || 1);
  const info = modeInfo[mode];
  const fields = (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
      <SF label="Mode" value={mode} onChange={setMode} options={[{value:"soft",label:"--soft (keep staged)"},{value:"mixed",label:"--mixed (unstage)"},{value:"hard",label:"--hard (discard)"}]} />
      <NF label="Commits back" value={n} onChange={setN} />
      <TF label="Or unstage specific file (optional)" value={file} onChange={setFile} placeholder="src/file.ts" />
    </div>
  );
  let commands: string[];
  let safety = info.safety;
  if (file.trim()) {
    commands = [`git restore --staged ${file.trim()}`, `# Then if you also want to discard working-tree changes:`, `git restore ${file.trim()}`];
    safety = "safe";
  } else {
    commands = [`git reset --${mode} HEAD~${nSafe}`];
    if (mode === "hard") commands.push(`# To recover after a hard reset: git reflog → git checkout <sha>`);
  }
  return { fields, result: { commands, notes: [info.desc], safety } };
}

function CherryPickPanel(): { fields: React.ReactNode; result: CmdResult } {
  const [shas, setShas] = useState("");
  const [noCommit, setNoCommit] = useState(false);
  const [mainline, setMainline] = useState("");
  const shaList = shas.split(/[\s,]+/).map(s => s.trim()).filter(Boolean);
  const commands: string[] = [];
  if (shaList.length === 0) {
    commands.push("# Enter one or more commit SHAs above");
  } else if (shaList.length === 1) {
    let cmd = `git cherry-pick ${shaList[0]}`;
    if (noCommit) cmd += " --no-commit";
    if (mainline.trim()) cmd += ` -m ${mainline.trim()}`;
    commands.push(cmd);
  } else {
    let cmd = `git cherry-pick ${shaList.join(" ")}`;
    if (noCommit) cmd += " --no-commit";
    commands.push(cmd);
    commands.push(`# Or as a range: git cherry-pick ${shaList[0]}^..${shaList[shaList.length - 1]}`);
  }
  if (noCommit) commands.push("# Changes staged but not committed — review then: git commit");
  const fields = (
    <div className="space-y-3">
      <TF label="Commit SHA(s) — space or comma separated" value={shas} onChange={setShas} placeholder="a1b2c3d e4f5g6h" />
      <div className="grid grid-cols-2 gap-3">
        <TF label="-m parent-number (for merge commits, e.g. 1)" value={mainline} onChange={setMainline} placeholder="1" />
        <div>
          <label className="text-xs text-muted-foreground uppercase tracking-wide font-mono block mb-1">Flags</label>
          <label className="flex items-center gap-2 cursor-pointer text-sm text-foreground">
            <input type="checkbox" checked={noCommit} onChange={e => setNoCommit(e.target.checked)} className="accent-primary" />
            --no-commit (stage only, don't commit)
          </label>
        </div>
      </div>
    </div>
  );
  return { fields, result: { commands, notes: ["Cherry-pick applies the diff of each commit as a new commit on the current branch. SHA must be from any branch in the repo."], safety: "caution" } };
}

function RebasePanel(): { fields: React.ReactNode; result: CmdResult } {
  const [n, setN] = useState("3");
  const [onto, setOnto] = useState("");
  const [mode, setMode] = useState("interactive");
  const nSafe = Math.max(1, parseInt(n) || 1);
  const commands: string[] = [];
  if (mode === "interactive") {
    commands.push(`git rebase -i HEAD~${nSafe}`);
    commands.push(`# In editor: pick | squash | fixup | reword | edit | drop | exec`);
  } else if (mode === "onto" && onto.trim()) {
    commands.push(`git rebase --onto ${onto.trim()} HEAD~${nSafe} HEAD`);
  } else if (mode === "abort") {
    commands.push(`git rebase --abort`);
  } else if (mode === "continue") {
    commands.push(`git rebase --continue`);
  } else if (mode === "skip") {
    commands.push(`git rebase --skip`);
  }
  const fields = (
    <div className="space-y-3">
      <SF label="Mode" value={mode} onChange={setMode} options={[
        {value:"interactive",label:"Interactive rebase (squash/reword/edit commits)"},
        {value:"onto",label:"Rebase --onto (move commits to different base)"},
        {value:"continue",label:"Continue after resolving conflict"},
        {value:"abort",label:"Abort and return to pre-rebase state"},
        {value:"skip",label:"Skip the current conflicting commit"},
      ]} />
      <div className="grid grid-cols-2 gap-3">
        <NF label="Commits back (HEAD~N)" value={n} onChange={setN} min={1} max={100} />
        <TF label="--onto target branch (for 'onto' mode)" value={onto} onChange={setOnto} placeholder="main" />
      </div>
    </div>
  );
  return { fields, result: { commands, notes: ["Never rebase commits already pushed to a shared/public branch. Rebase rewrites history — force-push required after."], safety: mode === "abort" ? "safe" : "destructive" } };
}

function ReflogPanel(): { fields: React.ReactNode; result: CmdResult } {
  const [sha, setSha] = useState("");
  const [branchName, setBranchName] = useState("");
  const [action, setAction] = useState("view");
  const commands: string[] = [];
  if (action === "view") {
    commands.push("git reflog --oneline");
    commands.push("# Find the SHA of the lost commit/state, then:");
    commands.push(`git checkout -b recovered-branch <SHA>`);
  } else if (action === "recover" && sha.trim()) {
    const branch = branchName.trim() || "recovered-branch";
    commands.push(`git checkout -b ${branch} ${sha.trim()}`);
    commands.push(`# Or to reset current branch: git reset --hard ${sha.trim()}`);
  } else if (action === "show-branch") {
    commands.push(`git reflog show ${branchName.trim() || "main"}`);
  }
  const fields = (
    <div className="space-y-3">
      <SF label="Action" value={action} onChange={setAction} options={[
        {value:"view",label:"View full reflog + recovery guide"},
        {value:"recover",label:"Recover lost commit/branch by SHA"},
        {value:"show-branch",label:"Show reflog for specific branch"},
      ]} />
      {action === "recover" && (
        <div className="grid grid-cols-2 gap-3">
          <TF label="Lost commit SHA" value={sha} onChange={setSha} placeholder="a1b2c3d" />
          <TF label="New branch name" value={branchName} onChange={setBranchName} placeholder="recovered-branch" />
        </div>
      )}
      {action === "show-branch" && (
        <TF label="Branch name" value={branchName} onChange={setBranchName} placeholder="main" />
      )}
    </div>
  );
  return { fields, result: { commands, notes: ["Reflog records every HEAD movement for 90 days by default (gc.reflogExpire). Run immediately after an accidental reset/delete."], safety: "safe" } };
}

function ArchivePanel(): { fields: React.ReactNode; result: CmdResult } {
  const [format, setFormat] = useState("tar.gz");
  const [ref, setRef] = useState("HEAD");
  const [prefix, setPrefix] = useState("myproject-v1.0/");
  const [output, setOutput] = useState("release.tar.gz");
  const [bundle, setBundle] = useState(false);
  const commands: string[] = [];
  if (bundle) {
    commands.push(`git bundle create ${output.replace(/\.\w+$/, ".bundle")} --all`);
    commands.push(`# Verify: git bundle verify ${output.replace(/\.\w+$/, ".bundle")}`);
    commands.push(`# Clone from bundle: git clone ${output.replace(/\.\w+$/, ".bundle")} repo-dir`);
  } else {
    const fmt = format === "tar.gz" ? "tar.gz" : "zip";
    commands.push(`git archive --format=${fmt} --prefix=${prefix.trim()||"/"} ${ref.trim()||"HEAD"} | gzip > ${output.trim()||"release.tar.gz"}`);
  }
  const fields = (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <label className="text-sm text-foreground flex items-center gap-2 cursor-pointer">
          <input type="checkbox" checked={bundle} onChange={e => setBundle(e.target.checked)} className="accent-primary" />
          Create portable bundle (includes all refs, cloneable offline)
        </label>
      </div>
      {!bundle && (
        <div className="grid grid-cols-2 gap-3">
          <SF label="Format" value={format} onChange={setFormat} options={[{value:"tar.gz",label:"tar.gz"},{value:"zip",label:"zip"}]} />
          <TF label="Git ref (branch/tag/SHA)" value={ref} onChange={setRef} placeholder="v1.4.2" />
          <TF label="Archive prefix" value={prefix} onChange={setPrefix} placeholder="myproject-v1.0/" />
          <TF label="Output filename" value={output} onChange={setOutput} placeholder="release.tar.gz" />
        </div>
      )}
      {bundle && (
        <TF label="Output filename (.bundle)" value={output} onChange={setOutput} placeholder="myproject.bundle" />
      )}
    </div>
  );
  return { fields, result: { commands, notes: ["git archive does not include git history — only working-tree files at the specified ref. Use bundle to transfer entire repository history."], safety: "safe" } };
}

function TagsPanel(): { fields: React.ReactNode; result: CmdResult } {
  const [action, setAction] = useState("create-annotated");
  const [tagName, setTagName] = useState("");
  const [message, setMessage] = useState("");
  const [remote, setRemote] = useState("origin");
  const commands: string[] = [];
  const t = tagName.trim() || "<tag>";
  const r = remote.trim() || "origin";
  if (action === "create-annotated") {
    commands.push(`git tag -a ${t} -m "${message.trim() || `Release ${t}`}"`);
    commands.push(`git push ${r} ${t}`);
  } else if (action === "create-lightweight") {
    commands.push(`git tag ${t}`);
    commands.push(`git push ${r} ${t}`);
  } else if (action === "push-all") {
    commands.push(`git push ${r} --tags`);
  } else if (action === "delete-local") {
    commands.push(`git tag -d ${t}`);
  } else if (action === "delete-remote") {
    commands.push(`git push ${r} --delete ${t}`);
    commands.push(`git tag -d ${t}`);
  } else if (action === "list") {
    commands.push(`git tag --list --sort=-version:refname`);
    commands.push(`git tag -l "v1.*"  # filter pattern`);
  } else if (action === "show") {
    commands.push(`git show ${t}`);
    commands.push(`git log -1 --format="%H %ai %s" ${t}`);
  }
  const isDangerous = action.includes("delete");
  const fields = (
    <div className="space-y-3">
      <SF label="Action" value={action} onChange={setAction} options={[
        {value:"create-annotated",label:"Create annotated tag (recommended for releases)"},
        {value:"create-lightweight",label:"Create lightweight tag"},
        {value:"push-all",label:"Push all local tags to remote"},
        {value:"list",label:"List all tags sorted by version"},
        {value:"show",label:"Inspect a specific tag"},
        {value:"delete-local",label:"Delete tag locally"},
        {value:"delete-remote",label:"Delete tag on remote"},
      ]} />
      <div className="grid grid-cols-2 gap-3">
        <TF label="Tag name" value={tagName} onChange={setTagName} placeholder="v1.4.2" />
        <TF label="Remote name" value={remote} onChange={setRemote} placeholder="origin" />
      </div>
      {(action === "create-annotated") && (
        <TF label="Tag message" value={message} onChange={setMessage} placeholder="Release 1.4.2" mono={false} />
      )}
    </div>
  );
  return { fields, result: { commands, notes: ["Annotated tags store a tagger name, email, date, and message. Prefer annotated tags for releases — they appear in git describe and GitHub releases."], safety: isDangerous ? "caution" : "safe" } };
}

function StashPanel(): { fields: React.ReactNode; result: CmdResult } {
  const [action, setAction] = useState("push");
  const [message, setMessage] = useState("");
  const [index, setIndex] = useState("0");
  const [branchName, setBranchName] = useState("");
  const [includeUntracked, setIncludeUntracked] = useState(true);
  const i = parseInt(index) || 0;
  const commands: string[] = [];
  if (action === "push") {
    let cmd = `git stash push`;
    if (includeUntracked) cmd += " --include-untracked";
    if (message.trim()) cmd += ` -m "${message.trim()}"`;
    commands.push(cmd);
  } else if (action === "pop")    { commands.push(`git stash pop stash@{${i}}`); }
  else if (action === "apply")   { commands.push(`git stash apply stash@{${i}}`); commands.push("# Changes applied but stash entry is kept"); }
  else if (action === "list")    { commands.push(`git stash list --oneline`); commands.push(`git stash show -p stash@{${i}}  # diff`); }
  else if (action === "drop")    { commands.push(`git stash drop stash@{${i}}`); }
  else if (action === "clear")   { commands.push(`git stash clear`); }
  else if (action === "branch")  { commands.push(`git stash branch ${branchName.trim() || "stash-recovery"} stash@{${i}}`); }
  const fields = (
    <div className="space-y-3">
      <SF label="Action" value={action} onChange={setAction} options={[
        {value:"push",label:"Stash current changes"},
        {value:"pop",label:"Apply and remove stash entry"},
        {value:"apply",label:"Apply stash (keep entry)"},
        {value:"list",label:"List stashes + view diff"},
        {value:"drop",label:"Delete a stash entry"},
        {value:"clear",label:"Delete ALL stash entries"},
        {value:"branch",label:"Create branch from stash"},
      ]} />
      {(action === "push") && (
        <div className="space-y-2">
          <TF label="Stash message (optional)" value={message} onChange={setMessage} placeholder="WIP: refactor auth module" mono={false} />
          <label className="flex items-center gap-2 cursor-pointer text-sm text-foreground">
            <input type="checkbox" checked={includeUntracked} onChange={e => setIncludeUntracked(e.target.checked)} className="accent-primary" />
            Include untracked files
          </label>
        </div>
      )}
      {(["pop","apply","drop","list","branch"].includes(action)) && (
        <div className="grid grid-cols-2 gap-3">
          <NF label="Stash index (0 = most recent)" value={index} onChange={setIndex} min={0} />
          {action === "branch" && <TF label="New branch name" value={branchName} onChange={setBranchName} placeholder="stash-recovery" />}
        </div>
      )}
    </div>
  );
  return { fields, result: { commands, notes: ["Stash entries survive across branch switches. 'pop' = apply + drop. 'apply' is safer — review before dropping. 'clear' is permanent."], safety: action === "clear" ? "caution" : "safe" } };
}

function BisectPanel(): { fields: React.ReactNode; result: CmdResult } {
  const [phase, setPhase] = useState("start");
  const [goodSha, setGoodSha] = useState("");
  const [badSha, setBadSha] = useState("");
  const [testCmd, setTestCmd] = useState("");
  const commands: string[] = [];
  if (phase === "start") {
    commands.push(`git bisect start`);
    if (badSha.trim())  commands.push(`git bisect bad ${badSha.trim()}`);
    else                commands.push(`git bisect bad  # current HEAD has the bug`);
    if (goodSha.trim()) commands.push(`git bisect good ${goodSha.trim()}`);
    else                commands.push(`git bisect good <last-known-good-SHA>`);
    commands.push(`# Git will checkout the midpoint — test, then:`);
    commands.push(`# git bisect good  OR  git bisect bad`);
    if (testCmd.trim()) {
      commands.push(``, `# ── Fully automated with test command:`);
      commands.push(`git bisect run ${testCmd.trim()}`);
      commands.push(`# Script must exit 0 = good, 1-127 = bad, 125 = skip`);
    }
  } else if (phase === "good") {
    commands.push(`git bisect good`);
  } else if (phase === "bad") {
    commands.push(`git bisect bad`);
  } else if (phase === "skip") {
    commands.push(`git bisect skip  # this commit cannot be tested (e.g. broken build)`);
  } else if (phase === "reset") {
    commands.push(`git bisect reset  # returns to original branch/HEAD`);
    commands.push(`git bisect log    # review the bisect session log`);
  }
  const fields = (
    <div className="space-y-3">
      <SF label="Bisect Phase" value={phase} onChange={setPhase} options={[
        {value:"start",label:"Start a new bisect session"},
        {value:"good",label:"Mark current commit as GOOD"},
        {value:"bad",label:"Mark current commit as BAD"},
        {value:"skip",label:"Skip untestable commit"},
        {value:"reset",label:"End bisect and return to original branch"},
      ]} />
      {phase === "start" && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <TF label="Known-good SHA or tag" value={goodSha} onChange={setGoodSha} placeholder="v1.3.0 or abc1234" />
            <TF label="Known-bad SHA (or leave blank for HEAD)" value={badSha} onChange={setBadSha} placeholder="HEAD or def5678" />
          </div>
          <TF label="Automated test command (optional)" value={testCmd} onChange={setTestCmd} placeholder="npm test -- --grep 'login'" mono={false} />
        </div>
      )}
    </div>
  );
  return { fields, result: { commands, notes: ["Bisect performs a binary search — each step halves the remaining commits. 1024 commits = ~10 steps. Automated mode (bisect run) is fastest."], safety: "safe" } };
}

function SubmodulePanel(): { fields: React.ReactNode; result: CmdResult } {
  const [action, setAction] = useState("add");
  const [url, setUrl] = useState("");
  const [path, setPath] = useState("");
  const commands: string[] = [];
  if (action === "add") {
    commands.push(`git submodule add ${url.trim() || "<repo-url>"} ${path.trim() || "<path>"}`);
    commands.push(`git commit -m "Add submodule ${path.trim() || "<name>"}"`);
  } else if (action === "init") {
    commands.push(`git submodule update --init --recursive`);
  } else if (action === "update") {
    commands.push(`git submodule update --remote --merge`);
    commands.push(`git commit -am "Update submodule to latest"`);
  } else if (action === "remove") {
    const p = path.trim() || "<path>";
    commands.push(`git submodule deinit -f ${p}`);
    commands.push(`rm -rf .git/modules/${p}`);
    commands.push(`git rm -f ${p}`);
    commands.push(`git commit -m "Remove submodule ${p}"`);
  } else if (action === "status") {
    commands.push(`git submodule status --recursive`);
    commands.push(`git submodule foreach 'echo $path && git log -1 --oneline'`);
  }
  const fields = (
    <div className="space-y-3">
      <SF label="Action" value={action} onChange={setAction} options={[
        {value:"add",label:"Add a new submodule"},
        {value:"init",label:"Initialize submodules after clone"},
        {value:"update",label:"Update submodule to latest remote"},
        {value:"remove",label:"Remove a submodule completely"},
        {value:"status",label:"Check status of all submodules"},
      ]} />
      {(action === "add" || action === "remove") && (
        <div className="grid grid-cols-2 gap-3">
          {action === "add" && <TF label="Submodule repo URL" value={url} onChange={setUrl} placeholder="https://github.com/org/lib.git" />}
          <TF label="Local path" value={path} onChange={setPath} placeholder="libs/shared" />
        </div>
      )}
    </div>
  );
  return { fields, result: { commands, notes: ["Always run 'git submodule update --init --recursive' after a fresh clone that has submodules. Check .gitmodules to see all registered submodules."], safety: action === "remove" ? "caution" : "safe" } };
}

function WorktreePanel(): { fields: React.ReactNode; result: CmdResult } {
  const [action, setAction] = useState("add");
  const [path, setPath] = useState("../hotfix-1.4");
  const [branch, setBranch] = useState("hotfix/1.4");
  const commands: string[] = [];
  if (action === "add") {
    commands.push(`git worktree add ${path.trim() || "../worktree"} -b ${branch.trim() || "feature-branch"}`);
  } else if (action === "add-existing") {
    commands.push(`git worktree add ${path.trim() || "../worktree"} ${branch.trim() || "main"}`);
  } else if (action === "list") {
    commands.push(`git worktree list`);
  } else if (action === "remove") {
    commands.push(`git worktree remove ${path.trim() || "<path>"}`);
    commands.push(`git worktree prune  # clean up stale entries`);
  }
  const fields = (
    <div className="space-y-3">
      <SF label="Action" value={action} onChange={setAction} options={[
        {value:"add",label:"Add worktree with new branch"},
        {value:"add-existing",label:"Add worktree from existing branch"},
        {value:"list",label:"List all worktrees"},
        {value:"remove",label:"Remove a worktree"},
      ]} />
      {action !== "list" && (
        <div className="grid grid-cols-2 gap-3">
          <TF label="Directory path" value={path} onChange={setPath} placeholder="../hotfix-1.4" />
          {action !== "remove" && <TF label="Branch name" value={branch} onChange={setBranch} placeholder="hotfix/1.4" />}
        </div>
      )}
    </div>
  );
  return { fields, result: { commands, notes: ["Worktrees let you work on multiple branches simultaneously without stashing. Each worktree shares the same .git directory. Each branch can only be checked out in one worktree at a time."], safety: "safe" } };
}

const PANELS: Record<Category, () => { fields: React.ReactNode; result: CmdResult }> = {
  undo:        UndoPanel,
  "cherry-pick": CherryPickPanel,
  rebase:      RebasePanel,
  reflog:      ReflogPanel,
  archive:     ArchivePanel,
  tags:        TagsPanel,
  stash:       StashPanel,
  bisect:      BisectPanel,
  submodule:   SubmodulePanel,
  worktree:    WorktreePanel,
};

function CategoryPanel({ cat }: { cat: Category }) {
  const panel = PANELS[cat]();
  const safety = panel.result.safety;
  const sm = SAFETY_META[safety];
  const SIcon = sm.Icon;
  return (
    <div className="space-y-5">
      {panel.fields}
      {panel.result.commands.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground uppercase tracking-wide font-mono">Generated Commands</span>
            <CopyAll cmds={panel.result.commands.filter(c => !c.startsWith("#"))} />
          </div>
          <div className={`rounded-xl border p-4 space-y-1.5 ${sm.bg} ${sm.border}`}>
            {panel.result.commands.map((cmd, i) => (
              <div key={i} className="flex items-start gap-2">
                {cmd.startsWith("#") ? (
                  <span className="font-mono text-xs text-muted-foreground leading-relaxed flex-1">{cmd}</span>
                ) : (
                  <>
                    <code className="font-mono text-sm text-primary leading-relaxed flex-1 break-all">{cmd}</code>
                    <CopyBtn text={cmd} />
                  </>
                )}
              </div>
            ))}
          </div>
          <div className={`flex items-start gap-2 rounded-lg px-3 py-2 ${sm.bg} border ${sm.border}`}>
            <SIcon className={`w-4 h-4 ${sm.color} mt-0.5 shrink-0`} />
            <span className={`text-xs font-medium ${sm.color}`}>{sm.label}</span>
            <span className="text-xs text-muted-foreground ml-1">— {panel.result.notes[0]}</span>
          </div>
        </div>
      )}
    </div>
  );
}

export default function GitCommandBuilder() {
  const [active, setActive] = useState<Category>("undo");
  const activeInfo = CATEGORIES.find(c => c.key === active)!;

  return (
    <>
      <SiteMeta
        title="Git Command Builder — Undo, Cherry-pick, Rebase, Reflog, Tags | Kojie"
        description="Build complex Git commands interactively: undo and reset, cherry-pick ranges, interactive rebase, reflog recovery, git archive and bundle, tag management, stash operations, bisect bug hunting, submodules, and worktrees. Safety level rated for every command."
        keywords="git command builder, git cherry-pick, git interactive rebase, git reflog recovery, git bisect, git archive, git bundle, git stash, git tag, git worktree, git submodule, advanced git commands"
        canonical="https://kojie.works/kojie-tools/git-command-builder"
      />
      <div className="max-w-4xl mx-auto px-4 py-10 space-y-8">
        <div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground font-mono uppercase tracking-widest mb-3">
            <GitBranch className="w-3.5 h-3.5 text-primary" />
            Software Engineering &amp; DevOps
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold text-foreground">Git Command Builder</h1>
          <p className="mt-2 text-muted-foreground text-sm leading-relaxed max-w-2xl">
            Fill in the fields — get the exact Git command. Covers 10 advanced workflows with safety ratings and inline explanations. No more googling the flags.
          </p>
        </div>

        {/* Category nav */}
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map(c => (
            <button
              key={c.key}
              onClick={() => setActive(c.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${
                active === c.key
                  ? "bg-primary/15 border-primary/40 text-primary"
                  : "bg-background border-border text-muted-foreground hover:text-foreground hover:border-border/80"
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        {/* Active panel */}
        <div className="rounded-xl border border-border p-6">
          <div className="mb-5">
            <h2 className="font-display font-bold text-foreground">{activeInfo.label}</h2>
            <p className="text-xs text-muted-foreground mt-0.5">{activeInfo.desc}</p>
          </div>
          <CategoryPanel key={active} cat={active} />
        </div>

      </div>
    </>
  );
}
