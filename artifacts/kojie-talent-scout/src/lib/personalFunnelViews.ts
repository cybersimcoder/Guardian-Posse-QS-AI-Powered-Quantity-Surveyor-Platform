import type { RecruitingPersonalFunnelView } from "@workspace/api-client-react";

export const personalFunnelViews: Record<RecruitingPersonalFunnelView, { label: string; definition: string }> = {
  pendingModeration: { label: "My pending jobs", definition: "Your job rows awaiting moderation, regardless of job status." },
  approvedJobs: { label: "My live jobs", definition: "Your approved job rows that are open or published." },
  activeScouts: { label: "My active scouts", definition: "Your active scout rows; paused and archived scouts are excluded." },
  inboxPending: { label: "My drafts", definition: "Message rows in draft status. Approved rows are not drafts or sends." },
  inboxSent: { label: "My sent messages", definition: "Outbound rows in sent or replied status with a recorded send time. Not unique people." },
  inboxReplies: { label: "My inbound replies", definition: "Inbound message rows, not outbound rows marked replied and not unique people." },
};

export function isPersonalFunnelView(value: string): value is RecruitingPersonalFunnelView {
  return Object.hasOwn(personalFunnelViews, value);
}

export const personalFunnelPath = (view: RecruitingPersonalFunnelView) => `/app/my-funnel/${view}`;
