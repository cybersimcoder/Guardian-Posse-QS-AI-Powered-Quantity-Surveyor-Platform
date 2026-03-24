import { useState, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Users, Wifi, WifiOff, Send, Sparkles, RefreshCw, Trash2,
  Heart, MessageSquare, Share2, Globe, ExternalLink, ChevronDown
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";
const AUTHOR_EMAIL = "racollins@gmail.com";
const AUTHOR_NAME  = "Robert Collins";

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

interface FeedPost {
  id: string;
  author: string;
  author_email: string;
  avatar: string;
  content: string;
  image: string | null;
  likes_count: number;
  comments_count: number;
  shares_count: number;
  visibility: string;
  created_at: string;
}

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1)  return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs  < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

function AvatarBubble({ initials, email }: { initials: string; email: string }) {
  const hue = email.split("").reduce((a, c) => a + c.charCodeAt(0), 0) % 360;
  return (
    <div
      className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-black shrink-0"
      style={{ background: `hsl(${hue},60%,22%)`, color: `hsl(${hue},80%,70%)`, border: `1px solid hsl(${hue},50%,35%)` }}
    >
      {initials}
    </div>
  );
}

export default function Community() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  // Composer state
  const [postText, setPostText]       = useState("");
  const [visibility, setVisibility]   = useState("public");

  // AI Tip state
  const [category, setCategory]       = useState("general");
  const [tone, setTone]               = useState("professional");
  const [generatedTip, setGeneratedTip] = useState("");
  const [postTip, setPostTip]         = useState(true);

  // ── Queries ──────────────────────────────────────────────────────────────

  const { data: connData, isLoading: connLoading } = useQuery({
    queryKey: ["/api/worldsocial/connection-test"],
    queryFn: async () => {
      const res = await fetch(`${BASE_URL}/api/worldsocial/connection-test`);
      return res.json() as Promise<{ status: string; post_count: number; app_id: string }>;
    },
    staleTime: 30000,
  });

  const { data: feedData, isLoading: feedLoading, refetch: refetchFeed } = useQuery({
    queryKey: ["/api/worldsocial/feed"],
    queryFn: async () => {
      const res = await fetch(`${BASE_URL}/api/worldsocial/feed`);
      if (!res.ok) throw new Error("Feed unavailable");
      return res.json() as Promise<{ posts: FeedPost[]; count: number }>;
    },
    staleTime: 60000,
  });

  // ── Mutations ─────────────────────────────────────────────────────────────

  const postMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`${BASE_URL}/api/worldsocial/post`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: postText,
          author_name: AUTHOR_NAME,
          author_email: AUTHOR_EMAIL,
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
      const res = await fetch(`${BASE_URL}/api/worldsocial/generate-tip`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          tone,
          author_email: AUTHOR_EMAIL,
          post_to_community: postTip,
        }),
      });
      if (!res.ok) { const e = await res.json(); throw new Error(e.error ?? "Generation failed"); }
      return res.json() as Promise<{ tip: string; posted: unknown }>;
    },
    onSuccess: (data) => {
      setGeneratedTip(data.tip);
      if (postTip) {
        queryClient.invalidateQueries({ queryKey: ["/api/worldsocial/feed"] });
        toast({ title: "Tip generated & posted ✓", description: "AI tip is live on the community feed." });
      } else {
        toast({ title: "Tip generated ✓", description: "Review it below before sharing." });
      }
    },
    onError: (e: Error) => toast({ title: "Generation failed", description: e.message, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (postId: string) => {
      const res = await fetch(`${BASE_URL}/api/worldsocial/post/${postId}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ author_email: AUTHOR_EMAIL }),
      });
      if (!res.ok) throw new Error("Delete failed");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/worldsocial/feed"] });
      toast({ title: "Post deleted" });
    },
    onError: (e: Error) => toast({ title: "Delete failed", description: e.message, variant: "destructive" }),
  });

  const connected = connData?.status === "connected";

  return (
    <div className="p-6 md:p-10 space-y-8 max-w-6xl mx-auto">

      {/* Header */}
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
          <a
            href="https://worldsocialnet.com"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground border border-border px-3 py-1.5 rounded-lg transition-colors"
          >
            <Globe className="w-3.5 h-3.5" />
            WorldSocial
            <ExternalLink className="w-3 h-3" />
          </a>
          <button
            onClick={() => refetchFeed()}
            className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground border border-border px-3 py-1.5 rounded-lg transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* Left: composer + AI generator */}
        <div className="space-y-5 lg:col-span-1">

          {/* Connection status */}
          <Card>
            <CardContent className="pt-5 pb-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {connLoading ? (
                    <div className="w-2.5 h-2.5 rounded-full bg-muted-foreground/40 animate-pulse" />
                  ) : connected ? (
                    <div className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.6)]" />
                  ) : (
                    <div className="w-2.5 h-2.5 rounded-full bg-red-400" />
                  )}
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

          {/* Post Composer */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-bold text-foreground flex items-center gap-2">
                <Send className="w-4 h-4 text-primary" />
                Post to Community
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <textarea
                value={postText}
                onChange={(e) => setPostText(e.target.value)}
                rows={4}
                maxLength={5000}
                placeholder="Share an update, insight, or announcement with the nuclear decommissioning community…"
                className="w-full px-3 py-2.5 rounded-lg bg-background border border-border text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary/60 transition-colors resize-none"
              />
              <div className="flex items-center justify-between gap-2">
                <select
                  value={visibility}
                  onChange={(e) => setVisibility(e.target.value)}
                  className="text-xs bg-background border border-border rounded-lg px-2 py-1.5 text-muted-foreground focus:outline-none"
                >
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
                {postMutation.isPending ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                Post to WorldSocial
              </button>
            </CardContent>
          </Card>

          {/* AI Tip Generator */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-bold text-foreground flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-secondary" />
                AI Tip Generator
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-2">
                <label className="text-xs text-muted-foreground font-mono uppercase tracking-wider">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full text-sm bg-background border border-border rounded-lg px-3 py-2 text-foreground focus:outline-none focus:border-primary/60"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>{c.label}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-xs text-muted-foreground font-mono uppercase tracking-wider">Tone</label>
                <select
                  value={tone}
                  onChange={(e) => setTone(e.target.value)}
                  className="w-full text-sm bg-background border border-border rounded-lg px-3 py-2 text-foreground focus:outline-none focus:border-primary/60"
                >
                  {TONES.map((t) => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={postTip}
                  onChange={(e) => setPostTip(e.target.checked)}
                  className="w-4 h-4 accent-primary"
                />
                <span className="text-xs text-muted-foreground">Post to community automatically</span>
              </label>
              <button
                onClick={() => generateMutation.mutate()}
                disabled={generateMutation.isPending}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-secondary/10 border border-secondary/30 text-secondary text-sm font-bold hover:bg-secondary/20 transition-colors disabled:opacity-40"
              >
                {generateMutation.isPending ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                Generate AI Tip
              </button>

              {generatedTip && (
                <div className="rounded-lg bg-secondary/5 border border-secondary/20 p-3 space-y-2">
                  <p className="text-xs text-muted-foreground font-mono uppercase tracking-wider">Generated tip</p>
                  <p className="text-sm text-foreground leading-relaxed">{generatedTip}</p>
                  {!postTip && (
                    <button
                      onClick={() => {
                        setPostText(generatedTip);
                        setGeneratedTip("");
                      }}
                      className="text-xs text-primary hover:underline"
                    >
                      Copy to composer →
                    </button>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right: community feed */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-mono font-bold text-muted-foreground uppercase tracking-wider">
              Live Community Feed
            </h2>
            {feedData && (
              <span className="text-xs text-muted-foreground">{feedData.count} posts</span>
            )}
          </div>

          {feedLoading && (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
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

          {feedData?.posts.map((post) => (
            <div
              key={post.id}
              className="rounded-xl border border-border bg-card p-5 space-y-3 hover:border-primary/20 transition-colors"
            >
              <div className="flex items-start gap-3">
                <AvatarBubble initials={post.avatar} email={post.author_email} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="text-sm font-semibold text-foreground">{post.author}</span>
                      {post.author_email === "kojie@kojie.works" && (
                        <span className="ml-2 text-[10px] font-mono text-primary bg-primary/10 border border-primary/20 px-1.5 py-0.5 rounded-full">official</span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs text-muted-foreground tabular-nums">{timeAgo(post.created_at)}</span>
                      {post.author_email === AUTHOR_EMAIL && (
                        <button
                          onClick={() => deleteMutation.mutate(post.id)}
                          disabled={deleteMutation.isPending}
                          className="text-muted-foreground/40 hover:text-red-400 transition-colors"
                          title="Delete post"
                        >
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
                <img
                  src={post.image}
                  alt="Post image"
                  className="rounded-lg border border-border max-h-64 object-cover w-full"
                />
              )}

              <div className="flex items-center gap-5 pt-1">
                <div className="flex items-center gap-1.5 text-muted-foreground/60">
                  <Heart className="w-3.5 h-3.5" />
                  <span className="text-xs tabular-nums">{post.likes_count}</span>
                </div>
                <div className="flex items-center gap-1.5 text-muted-foreground/60">
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span className="text-xs tabular-nums">{post.comments_count}</span>
                </div>
                <div className="flex items-center gap-1.5 text-muted-foreground/60">
                  <Share2 className="w-3.5 h-3.5" />
                  <span className="text-xs tabular-nums">{post.shares_count}</span>
                </div>
                <div className="ml-auto">
                  <span className="text-[10px] font-mono text-muted-foreground/40 uppercase">{post.visibility}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
