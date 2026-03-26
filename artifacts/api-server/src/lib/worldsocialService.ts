const BASE_URL = process.env.WORLDSOCIAL_BASE_URL ?? "https://worldsocialnet.com/api";
const APP_ID = process.env.WORLDSOCIAL_APP_ID ?? "6989e2832a115b6e8df33851";
const API_KEY = process.env.WORLDSOCIAL_API_KEY ?? "";

const ENTITY_URL = `${BASE_URL}/apps/${APP_ID}/entities`;
const TIMEOUT_MS = 15000;

async function wsGet(path: string): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${ENTITY_URL}${path}`, {
      headers: { api_key: API_KEY, "Content-Type": "application/json" },
      signal: controller.signal,
    });
    return res;
  } finally {
    clearTimeout(timer);
  }
}

async function wsPost(path: string, body: unknown): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${ENTITY_URL}${path}`, {
      method: "POST",
      headers: { api_key: API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    return res;
  } finally {
    clearTimeout(timer);
  }
}

async function wsPut(path: string, body: unknown): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${ENTITY_URL}${path}`, {
      method: "PUT",
      headers: { api_key: API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    return res;
  } finally {
    clearTimeout(timer);
  }
}

async function wsDelete(path: string): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${ENTITY_URL}${path}`, {
      method: "DELETE",
      headers: { api_key: API_KEY, "Content-Type": "application/json" },
      signal: controller.signal,
    });
    return res;
  } finally {
    clearTimeout(timer);
  }
}

export interface WsPost {
  id: string;
  content: string;
  author_name: string;
  author_email: string;
  visibility: string;
  likes: string[];
  reactions: Record<string, number>;
  comments_count: number;
  shares_count: number;
  image_url?: string;
  created_date?: string;
  [key: string]: unknown;
}

export interface FeedPost {
  id: string;
  author: string;
  author_email: string;
  avatar: string;
  content: string;
  image: string | null;
  likes_count: number;
  liked_by: string[];
  comments_count: number;
  shares_count: number;
  visibility: string;
  created_at: string;
}

function initials(name: string): string {
  return name
    .split(" ")
    .map((w) => w[0] ?? "")
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

function mapToFeed(p: WsPost): FeedPost {
  const likedBy = Array.isArray(p.likes) ? p.likes.map(String) : [];
  return {
    id: p.id,
    author: p.author_name ?? "Anonymous",
    author_email: p.author_email ?? "",
    avatar: initials(p.author_name ?? "?"),
    content: p.content ?? "",
    image: p.image_url ?? null,
    likes_count: likedBy.length,
    liked_by: likedBy,
    comments_count: p.comments_count ?? 0,
    shares_count: p.shares_count ?? 0,
    visibility: p.visibility ?? "public",
    created_at: p.created_date ?? new Date().toISOString(),
  };
}

export async function getPosts(limit = 50, visibility = "public"): Promise<WsPost[]> {
  const res = await wsGet("/Post");
  if (!res.ok) throw new Error(`WorldSocial API error: ${res.status}`);
  const data = await res.json() as WsPost[];
  return data
    .filter((p) => !visibility || p.visibility === visibility)
    .sort((a, b) => {
      const da = new Date(a.created_date ?? 0).getTime();
      const db = new Date(b.created_date ?? 0).getTime();
      return db - da;
    })
    .slice(0, limit);
}

export async function getPost(postId: string): Promise<WsPost> {
  const res = await wsGet(`/Post/${postId}`);
  if (!res.ok) throw new Error(`WorldSocial API error: ${res.status}`);
  return res.json() as Promise<WsPost>;
}

export async function createPost(
  content: string,
  author_name: string,
  author_email: string,
  visibility: string = "public",
  image_url?: string,
): Promise<WsPost> {
  const body: Record<string, unknown> = {
    content,
    author_name,
    author_email,
    visibility,
    likes: [],
    reactions: {},
    comments_count: 0,
    shares_count: 0,
  };
  if (image_url) body.image_url = image_url;
  const res = await wsPost("/Post", body);
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`WorldSocial create failed: ${res.status} — ${err}`);
  }
  return res.json() as Promise<WsPost>;
}

export async function updatePost(postId: string, updateData: Record<string, unknown>): Promise<WsPost> {
  const res = await wsPut(`/Post/${postId}`, updateData);
  if (!res.ok) throw new Error(`WorldSocial update failed: ${res.status}`);
  return res.json() as Promise<WsPost>;
}

export async function toggleLike(postId: string, email: string): Promise<{ liked: boolean; likes_count: number; liked_by: string[] }> {
  const post = await getPost(postId);
  const currentLikes: string[] = Array.isArray(post.likes) ? post.likes.map(String) : [];
  const alreadyLiked = currentLikes.includes(email);
  const newLikes = alreadyLiked
    ? currentLikes.filter(e => e !== email)
    : [...currentLikes, email];
  await updatePost(postId, { likes: newLikes });
  return { liked: !alreadyLiked, likes_count: newLikes.length, liked_by: newLikes };
}

export async function deletePost(postId: string): Promise<void> {
  const res = await wsDelete(`/Post/${postId}`);
  if (!res.ok) throw new Error(`WorldSocial delete failed: ${res.status}`);
}

export async function getCommunityFeed(limit = 50): Promise<FeedPost[]> {
  const posts = await getPosts(limit, "public");
  return posts.map(mapToFeed);
}

export async function testConnection(): Promise<{ status: string; post_count: number; app_id: string }> {
  try {
    const posts = await getPosts(1);
    return { status: "connected", post_count: posts.length, app_id: APP_ID };
  } catch (err: any) {
    return { status: "error", post_count: 0, app_id: APP_ID };
  }
}

export async function shareTip(tip_content: string, category: string): Promise<WsPost> {
  const categoryLabel: Record<string, string> = {
    general: "General",
    dcgl: "DCGL",
    marssim: "MARSSIM",
    radiation: "Radiation Survey",
    compliance: "Regulatory Compliance",
    reporting: "Reporting",
  };
  const label = categoryLabel[category] ?? category;
  const content = `☢ Kojie.works Tip — ${label}\n\n${tip_content}\n\n━━━━━━━━━━━━━━━━━\nPowered by Kojie.works · Nuclear Decommissioning Platform\nhttps://kojie.works`;
  return createPost(content, "Kojie.works", "kojie@kojie.works", "public");
}

export async function shareUpdate(title: string, summary: string): Promise<WsPost> {
  const content = `📢 Platform Update — ${title}\n\n${summary}\n\n━━━━━━━━━━━━━━━━━\nKojie.works · Nuclear Decommissioning QS Platform\nhttps://kojie.works`;
  return createPost(content, "Kojie.works", "kojie@kojie.works", "public");
}
