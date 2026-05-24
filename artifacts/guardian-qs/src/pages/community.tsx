import { useState, useRef, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Users, Wifi, WifiOff, Send, Sparkles, RefreshCw, Trash2,
  Heart, MessageSquare, Share2, Globe, ExternalLink,
  ChevronDown, ChevronUp, UserCircle2, Check, Pencil, CornerDownRight, Loader2
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";

import { getApiBase } from "@/lib/api";
const API_BASE = getApiBase();
const ADMIN_EMAILS = ["racollins@nls.solutions", "kojie@kojie.works", "cpweaeo@gmail.com", "stephens.christopher@gmail.com", "jason.brown@brownfederalservices.com", "casey.williams@brownfederalservices.com"];

const CATEGORIES = [
  { value: "general",    label: "General" },
  { value: "dcgl",       label: "DCGL" },
  { value: "marssim",    label: "MARSSIM" },
  { value: "radiation",  label: "Radiation Survey" },
  { value: "compliance", label: "Regulatory Compliance" },
  { value: "reporting",  label: "Reporting" },
];

const TONES = [
  { value: "professional", label: "Professional" },
  { value: "casual",       label: "Casual" },
  { value: "technical",    label: "Technical" },
];

const IDENTITY_KEY = "kojie_community_identity";

interface Identity { name: string; email: string }
interface FeedPost {
  id: string; author: string; author_email: string; avatar: string;
  content: string; image: string | null; likes_count: number; liked_by: string[];
  comments_count: number; shares_count: number; visibility: string; created_at: string;
}
interface Reply {
  id: number; postId: string; authorName: string; authorEmail: string;
  content: string; createdAt: string;
}

function loadIdentity(): Identity | null {
  try {
    const raw = localStorage.getItem(IDENTITY_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Identity;
    if (parsed.name && parsed.email) return parsed;
    return null;
  } catch { return null; }
}

function saveIdentity(id: Identity) {
  localStorage.setItem(IDENTITY_KEY, JSON.stringify(id));
}

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1)  return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs  < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function AvatarBubble({ initials, email }: { initials: string; email: string }) {
  const hue = email.split("").reduce((a, c) => a + c.charCodeAt(0), 0) % 360;
  return (
    <div
      className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-black shrink-0"
      style={{ background: `hsl(${hue},60%,22%)`, color: `hsl(${hue},80%,70%)`, border: `1px solid hsl(${hue},50%,35%)` }}
    >
      {initials?.slice(0, 2).toUpperCase() || "?"}
    </div>
  );
}

function IdentityCard({ identity, onEdit }: { identity: Identity; onEdit: () => void }) {
  const initials = identity.name.split(" ").map(w => w[0]).join("").toUpperCase().slice(0, 2);
  return (
    <div className="flex items-center gap-3 p-3 rounded-xl bg-primary/5 border border-primary/20">
      <AvatarBubble initials={initials} email={identity.email} />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-foreground leading-none truncate">{identity.name}</p>
        <p className="text-xs text-muted-foreground mt-0.5 truncate">{identity.email}</p>
      </div>
      <button onClick={onEdit} className="text-muted-foreground hover:text-primary transition-colors" title="Edit identity">
        <Pencil className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

function IdentitySetup({ onSave }: { onSave: (id: Identity) => void }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const valid = name.trim().length >= 2 && email.includes("@");
  return (
    <div className="space-y-3 p-4 rounded-xl border border-border bg-card/60">
      <div className="flex items-center gap-2">
        <UserCircle2 className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold text-foreground">Who are you?</p>
      </div>
      <p className="text-xs text-muted-foreground">Set your name and email to post and reply in the community.</p>
      <input
        type="text"
        placeholder="Your full name"
        value={name}
        onChange={e => setName(e.target.value)}
        maxLength={100}
        className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary/60 transition-colors"
      />
      <input
        type="email"
        placeholder="Work email"
        value={email}
        onChange={e => setEmail(e.target.value)}
        maxLength={200}
        className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary/60 transition-colors"
      />
      <button
        onClick={() => { if (valid) onSave({ name: name.trim(), email: email.trim() }); }}
        disabled={!valid}
        className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-bold hover:opacity-90 disabled:opacity-40 transition-opacity"
      >
        <Check className="w-4 h-4" />
        Save &amp; start posting
      </button>
    </div>
  );
}

function PostReplies({ postId }: { postId: string }) {
  const { data, isLoading } = useQuery({
    queryKey: [`/api/worldsocial/post/${postId}/replies`],
    queryFn: async () => {
      const res = await fetch(`${API_BASE}/api/worldsocial/post/${postId}/replies`);
      if (!res.ok) throw new Error("Failed to load replies");
      return res.json() as Promise<{ replies: Reply[]; count: number }>;
    },
    staleTime: 30000,
  });

  if (isLoading) return <div className="flex items-center gap-2 px-2 py-1"><Loader2 className="w-3 h-3 animate-spin text-muted-foreground" /><span className="text-xs text-muted-foreground">Loading replies…</span></div>;
  if (!data?.replies.length) return <p className="text-xs text-muted-foreground/60 px-2 py-1">No replies yet — be the first.</p>;

  return (
    <div className="space-y-2">
      {data.replies.map(r => {
        const initials = r.authorName.split(" ").map(w => w[0]).join("").toUpperCase().slice(0, 2);
        return (
          <div key={r.id} className="flex gap-2 items-start">
            <AvatarBubble initials={initials} email={r.authorEmail} />
            <div className="flex-1 min-w-0 bg-muted/30 rounded-xl rounded-tl-sm px-3 py-2">
              <div className="flex items-center gap-2 mb-0.5">
                <span className="text-xs font-semibold text-foreground">{r.authorName}</span>
                <span className="text-[10px] text-muted-foreground tabular-nums">{timeAgo(r.createdAt)}</span>
              </div>
              <p className="text-xs text-foreground leading-relaxed whitespace-pre-wrap">{r.content}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ReplyComposer({ postId, identity, onPosted }: { postId: string; identity: Identity; onPosted: () => void }) {
  const [text, setText] = useState("");
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const replyMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`${API_BASE}/api/worldsocial/post/${postId}/reply`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: text.trim(), author_name: identity.name, author_email: identity.email }),
      });
      if (!res.ok) { const e = await res.json(); throw new Error(e.error ?? "Failed"); }
      return res.json();
    },
    onSuccess: () => {
      setText("");
      queryClient.invalidateQueries({ queryKey: [`/api/worldsocial/post/${postId}/replies`] });
      queryClient.invalidateQueries({ queryKey: ["/api/worldsocial/feed"] });
      toast({ title: "Reply posted ✓" });
      onPosted();
    },
    onError: (e: Error) => toast({ title: "Reply failed", description: e.message, variant: "destructive" }),
  });

  const initials = identity.name.split(" ").map(w => w[0]).join("").toUpperCase().slice(0, 2);

  return (
    <div className="flex gap-2 items-start pt-1">
      <AvatarBubble initials={initials} email={identity.email} />
      <div className="flex-1 flex gap-2">
        <input
          type="text"
          value={text}
          onChange={e => setText(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey && text.trim()) { e.preventDefault(); replyMutation.mutate(); } }}
          placeholder="Write a reply…"
          maxLength={2000}
          className="flex-1 px-3 py-2 rounded-xl bg-background border border-border text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary/60 transition-colors"
        />
        <button
          onClick={() => replyMutation.mutate()}
          disabled={!text.trim() || replyMutation.isPending}
          className="shrink-0 w-8 h-8 rounded-xl bg-primary text-primary-foreground flex items-center justify-center hover:opacity-90 disabled:opacity-30 transition-opacity mt-0.5"
        >
          {replyMutation.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
        </button>
      </div>
    </div>
  );
}

export default function Community() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [identity, setIdentity] = useState<Identity | null>(loadIdentity);
  const [editingIdentity, setEditingIdentity] = useState(false);

  const [postText, setPostText] = useState("");
  const [visibility, setVisibility] = useState("public");
  const [expandedReplies, setExpandedReplies] = useState<Set<string>>(new Set());

  // Optimistic like state: postId -> { likes_count, liked_by }
  const [likeOverrides, setLikeOverrides] = useState<Map<string, { likes_count: number; liked_by: string[] }>>(new Map());

  const [category, setCategory] = useState("general");
  const [tone, setTone]         = useState("professional");
  const [generatedTip, setGeneratedTip] = useState("");
  const [postTip, setPostTip]   = useState(true);

  const isAdmin = identity ? ADMIN_EMAILS.includes(identity.email.toLowerCase()) : false;

  const handleSaveIdentity = (id: Identity) => {
    saveIdentity(id);
    setIdentity(id);
    setEditingIdentity(false);
  };

  const { data: connData, isLoading: connLoading } = useQuery({
    queryKey: ["/api/worldsocial/connection-test"],
    queryFn: async () => {
      const res = await fetch(`${API_BASE}/api/worldsocial/connection-test`);
      return res.json() as Promise<{ status: string; post_count: number; app_id: string }>;
    },
    staleTime: 30000,
  });

  const { data: feedData, isLoading: feedLoading, refetch: refetchFeed } = useQuery({
    queryKey: ["/api/worldsocial/feed"],
    queryFn: async () => {
      const res = await fetch(`${API_BASE}/api/worldsocial/feed`);
      if (!res.ok) throw new Error("Feed unavailable");
      return res.json() as Promise<{ posts: FeedPost[]; count: number }>;
    },
    staleTime: 60000,
  });

  const postMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`${API_BASE}/api/worldsocial/post`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: postText,
          author_name: identity?.name ?? "Community Member",
          author_email: identity?.email ?? "",
          visibility,
        }),
      });
      if (!res.ok) { const e = await res.json(); throw new Error(e.error ?? "Failed to post"); }
      return res.json();
    },
    onSuccess: () => {
      setPostText("");
      queryClient.invalidateQueries({ queryKey: ["/api/worldsocial/feed"] });
      toast({ title: "Posted to WorldSocial ✓", description: "Your message is live on the community feed." });
    },
    onError: (e: Error) => toast({ title: "Post failed", description: e.message, variant: "destructive" }),
  });

  const generateMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`${API_BASE}/api/worldsocial/generate-tip`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ category, tone, author_email: identity?.email ?? "", post_to_community: postTip }),
      });
      if (!res.ok) { const e = await res.json(); throw new Error(e.error ?? "Generation failed"); }
      return res.json() as Promise<{ tip: string; posted: unknown }>;
    },
    onSuccess: (data) => {
      setGeneratedTip(data.tip);
      if (postTip) {
        queryClient.invalidateQueries({ queryKey: ["/api/worldsocial/feed"] });
        toast({ title: "Tip generated & posted ✓" });
      } else {
        toast({ title: "Tip generated ✓", description: "Review below before sharing." });
      }
    },
    onError: (e: Error) => toast({ title: "Generation failed", description: e.message, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (postId: string) => {
      const res = await fetch(`${API_BASE}/api/worldsocial/post/${postId}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ author_email: identity?.email ?? "" }),
      });
      if (!res.ok) throw new Error("Delete failed");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/worldsocial/feed"] });
      toast({ title: "Post deleted" });
    },
    onError: (e: Error) => toast({ title: "Delete failed", description: e.message, variant: "destructive" }),
  });

  const likeMutation = useMutation({
    mutationFn: async ({ postId, email }: { postId: string; email: string }) => {
      const res = await fetch(`${API_BASE}/api/worldsocial/post/${postId}/like`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ author_email: email }),
      });
      if (!res.ok) { const e = await res.json(); throw new Error(e.error ?? "Failed to like"); }
      return res.json() as Promise<{ liked: boolean; likes_count: number; liked_by: string[] }>;
    },
    onMutate: ({ postId, email }) => {
      // Optimistic update
      setLikeOverrides(prev => {
        const next = new Map(prev);
        const post = feedData?.posts.find(p => p.id === postId);
        const current = next.get(postId) ?? { likes_count: post?.likes_count ?? 0, liked_by: post?.liked_by ?? [] };
        const alreadyLiked = current.liked_by.includes(email);
        const newLikedBy = alreadyLiked ? current.liked_by.filter(e => e !== email) : [...current.liked_by, email];
        next.set(postId, { likes_count: newLikedBy.length, liked_by: newLikedBy });
        return next;
      });
    },
    onSuccess: (data, { postId }) => {
      setLikeOverrides(prev => {
        const next = new Map(prev);
        next.set(postId, { likes_count: data.likes_count, liked_by: data.liked_by });
        return next;
      });
    },
    onError: (_err, { postId }) => {
      setLikeOverrides(prev => { const next = new Map(prev); next.delete(postId); return next; });
      toast({ title: "Couldn't update like", variant: "destructive" });
    },
  });

  const toggleReplies = (postId: string) => {
    setExpandedReplies(prev => {
      const next = new Set(prev);
      if (next.has(postId)) next.delete(postId);
      else next.add(postId);
      return next;
    });
  };

  const connected = connData?.status === "connected";

  return (
    <div className="p-6 md:p-10 space-y-8 max-w-6xl mx-auto">

      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-3xl font-display font-black text-foreground tracking-wide">
            Community <span className="text-primary">Hub</span>
          </h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Share updates, tips, and connect with nuclear decommissioning professionals via WorldSocial.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <a href="https://worldsocialnet.com" target="_blank" rel="noopener noreferrer"
            className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground border border-border px-3 py-1.5 rounded-lg transition-colors">
            <Globe className="w-3.5 h-3.5" />WorldSocial<ExternalLink className="w-3 h-3" />
          </a>
          <button onClick={() => refetchFeed()}
            className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground border border-border px-3 py-1.5 rounded-lg transition-colors">
            <RefreshCw className="w-3.5 h-3.5" />Refresh
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* Left: identity + composer + AI */}
        <div className="space-y-5 lg:col-span-1">

          {/* Connection status */}
          <Card>
            <CardContent className="pt-5 pb-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {connLoading
                    ? <div className="w-2.5 h-2.5 rounded-full bg-muted-foreground/40 animate-pulse" />
                    : connected
                    ? <div className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.6)]" />
                    : <div className="w-2.5 h-2.5 rounded-full bg-red-400" />}
                  <span className="text-sm font-medium text-foreground">
                    {connLoading ? "Checking…" : connected ? "Connected" : "Disconnected"}
                  </span>
                </div>
                {connected ? <Wifi className="w-4 h-4 text-emerald-400" /> : <WifiOff className="w-4 h-4 text-red-400" />}
              </div>
              {connected && (
                <p className="text-xs text-muted-foreground mt-2 font-mono">
                  {feedData?.count ?? "—"} posts · App {connData?.app_id?.slice(-6)}
                </p>
              )}
            </CardContent>
          </Card>

          {/* Identity */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-bold text-foreground flex items-center gap-2">
                <UserCircle2 className="w-4 h-4 text-primary" />
                Your Profile
              </CardTitle>
            </CardHeader>
            <CardContent>
              {(!identity || editingIdentity) ? (
                <IdentitySetup onSave={handleSaveIdentity} />
              ) : (
                <IdentityCard identity={identity} onEdit={() => setEditingIdentity(true)} />
              )}
            </CardContent>
          </Card>

          {/* Post Composer */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-bold text-foreground flex items-center gap-2">
                <Send className="w-4 h-4 text-primary" />Post to Community
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {!identity ? (
                <p className="text-xs text-muted-foreground">Set up your profile above to start posting.</p>
              ) : (
                <>
                  <textarea
                    value={postText}
                    onChange={e => setPostText(e.target.value)}
                    rows={4}
                    maxLength={5000}
                    placeholder="Share an update, insight, or announcement with the nuclear decommissioning community…"
                    className="w-full px-3 py-2.5 rounded-lg bg-background border border-border text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary/60 transition-colors resize-none"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <select value={visibility} onChange={e => setVisibility(e.target.value)}
                      className="text-xs bg-background border border-border rounded-lg px-2 py-1.5 text-muted-foreground focus:outline-none">
                      <option value="public">Public</option>
                      <option value="private">Private</option>
                    </select>
                    <span className="text-xs text-muted-foreground tabular-nums">{postText.length}/5000</span>
                  </div>
                  <button
                    onClick={() => postMutation.mutate()}
                    disabled={!postText.trim() || postMutation.isPending}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-bold hover:opacity-90 transition-opacity disabled:opacity-40"
                  >
                    {postMutation.isPending ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    Post to WorldSocial
                  </button>
                </>
              )}
            </CardContent>
          </Card>

          {/* AI Tip Generator — admin only */}
          {isAdmin && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-bold text-foreground flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-secondary" />AI Tip Generator
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="space-y-2">
                  <label className="text-xs text-muted-foreground font-mono uppercase tracking-wider">Category</label>
                  <select value={category} onChange={e => setCategory(e.target.value)}
                    className="w-full text-sm bg-background border border-border rounded-lg px-3 py-2 text-foreground focus:outline-none focus:border-primary/60">
                    {CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="text-xs text-muted-foreground font-mono uppercase tracking-wider">Tone</label>
                  <select value={tone} onChange={e => setTone(e.target.value)}
                    className="w-full text-sm bg-background border border-border rounded-lg px-3 py-2 text-foreground focus:outline-none focus:border-primary/60">
                    {TONES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </select>
                </div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={postTip} onChange={e => setPostTip(e.target.checked)} className="w-4 h-4 accent-primary" />
                  <span className="text-xs text-muted-foreground">Post to community automatically</span>
                </label>
                <button
                  onClick={() => generateMutation.mutate()}
                  disabled={generateMutation.isPending}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-secondary/10 border border-secondary/30 text-secondary text-sm font-bold hover:bg-secondary/20 transition-colors disabled:opacity-40"
                >
                  {generateMutation.isPending ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                  Generate AI Tip
                </button>
                {generatedTip && (
                  <div className="rounded-lg bg-secondary/5 border border-secondary/20 p-3 space-y-2">
                    <p className="text-xs text-muted-foreground font-mono uppercase tracking-wider">Generated tip</p>
                    <p className="text-sm text-foreground leading-relaxed">{generatedTip}</p>
                    {!postTip && (
                      <button onClick={() => { setPostText(generatedTip); setGeneratedTip(""); }} className="text-xs text-primary hover:underline">
                        Copy to composer →
                      </button>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>

        {/* Right: community feed */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-mono font-bold text-muted-foreground uppercase tracking-wider">Live Community Feed</h2>
            {feedData && <span className="text-xs text-muted-foreground">{feedData.count} posts</span>}
          </div>

          {feedLoading && (
            <div className="space-y-3">
              {[1, 2, 3].map(i => (
                <div key={i} className="rounded-xl border border-border bg-card p-5 animate-pulse">
                  <div className="flex gap-3">
                    <div className="w-9 h-9 rounded-full bg-muted" />
                    <div className="flex-1 space-y-2">
                      <div className="h-3 bg-muted rounded w-1/3" />
                      <div className="h-3 bg-muted rounded w-full" />
                      <div className="h-3 bg-muted rounded w-2/3" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {!feedLoading && (!feedData?.posts || feedData.posts.length === 0) && (
            <div className="rounded-xl border border-border bg-card p-10 text-center space-y-2">
              <Users className="w-8 h-8 text-muted-foreground mx-auto" />
              <p className="text-muted-foreground text-sm">No community posts yet.</p>
              <p className="text-muted-foreground/60 text-xs">Be the first to share something!</p>
            </div>
          )}

          {feedData?.posts.map(post => {
            const likeState = likeOverrides.get(post.id) ?? { likes_count: post.likes_count, liked_by: post.liked_by ?? [] };
            const hasLiked = identity ? likeState.liked_by.includes(identity.email) : false;
            const repliesOpen = expandedReplies.has(post.id);
            const canDelete = isAdmin || (identity?.email && post.author_email === identity.email);
            return (
              <div key={post.id} className="rounded-xl border border-border bg-card p-5 space-y-3 hover:border-primary/20 transition-colors">
                <div className="flex items-start gap-3">
                  <AvatarBubble initials={post.avatar} email={post.author_email} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-foreground">{post.author}</span>
                        {post.author_email === "kojie@kojie.works" && (
                          <span className="text-[10px] font-mono text-primary bg-primary/10 border border-primary/20 px-1.5 py-0.5 rounded-full">official</span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs text-muted-foreground tabular-nums">{timeAgo(post.created_at)}</span>
                        {canDelete && (
                          <button onClick={() => deleteMutation.mutate(post.id)} disabled={deleteMutation.isPending}
                            className="text-muted-foreground/40 hover:text-red-400 transition-colors" title="Delete post">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground/60 mt-0.5">{post.author_email}</p>
                  </div>
                </div>

                <p className="text-sm text-foreground leading-relaxed whitespace-pre-wrap">{post.content}</p>

                {post.image && (
                  <img src={post.image} alt="Post image" className="rounded-lg border border-border max-h-64 object-cover w-full" />
                )}

                <div className="flex items-center gap-4 pt-1">
                  <button
                    onClick={() => identity && likeMutation.mutate({ postId: post.id, email: identity.email })}
                    disabled={!identity || likeMutation.isPending}
                    title={identity ? (hasLiked ? "Unlike" : "Like this post") : "Set up your profile to like posts"}
                    className={`flex items-center gap-1.5 text-xs transition-colors group ${
                      hasLiked ? "text-red-400" : "text-muted-foreground/60 hover:text-red-400"
                    } disabled:opacity-40 disabled:cursor-not-allowed`}
                  >
                    <Heart className={`w-3.5 h-3.5 transition-transform group-hover:scale-110 ${hasLiked ? "fill-red-400" : ""}`} />
                    <span className="tabular-nums">{likeState.likes_count}</span>
                  </button>
                  <button
                    onClick={() => toggleReplies(post.id)}
                    className={`flex items-center gap-1.5 text-xs transition-colors ${repliesOpen ? "text-primary" : "text-muted-foreground/60 hover:text-primary"}`}
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span className="tabular-nums">{post.comments_count}</span>
                    {repliesOpen ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                  </button>
                  <div className="flex items-center gap-1.5 text-muted-foreground/60">
                    <Share2 className="w-3.5 h-3.5" />
                    <span className="text-xs tabular-nums">{post.shares_count}</span>
                  </div>
                  <div className="ml-auto">
                    <span className="text-[10px] font-mono text-muted-foreground/40 uppercase">{post.visibility}</span>
                  </div>
                </div>

                {repliesOpen && (
                  <div className="border-t border-border/50 pt-3 space-y-3">
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground/60 font-mono">
                      <CornerDownRight className="w-3 h-3" />
                      Replies
                    </div>
                    <PostReplies postId={post.id} />
                    {identity ? (
                      <ReplyComposer postId={post.id} identity={identity} onPosted={() => {}} />
                    ) : (
                      <p className="text-xs text-muted-foreground/60 pl-2">Set up your profile to reply.</p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
