// ─────────────────────────────────────────────────────────────────────────────
// Layermate / src/support.ts
// In-product support: bug report, feature request, billing/help placeholder,
// contact. Tickets are persisted to clientStorage in the MVP. The same shape
// can later POST to a backend without changing the UI.
// ─────────────────────────────────────────────────────────────────────────────

import { SupportTicket } from "./models";

const KEY = "layermate.v1.tickets";
const MAX = 50;

export async function listTickets(): Promise<SupportTicket[]> {
  try {
    if (typeof figma === "undefined" || !figma.clientStorage) return [];
    return (await figma.clientStorage.getAsync(KEY)) ?? [];
  } catch { return []; }
}

export async function submitTicket(input: Omit<SupportTicket, "id" | "createdAt">): Promise<SupportTicket> {
  const ticket: SupportTicket = {
    id: "tk_" + Math.random().toString(36).slice(2, 10),
    createdAt: Date.now(),
    ...input,
  };
  try {
    const list = await listTickets();
    list.unshift(ticket);
    while (list.length > MAX) list.pop();
    if (typeof figma !== "undefined" && figma.clientStorage) {
      await figma.clientStorage.setAsync(KEY, list);
    }
  } catch { /* best-effort */ }
  return ticket;
}

export function selectionSummary(nodes: ReadonlyArray<SceneNode>): string {
  if (!nodes.length) return "(no selection)";
  return nodes.slice(0, 6).map((n) => `${n.name} [${n.type}]`).join(", ") + (nodes.length > 6 ? ` (+${nodes.length - 6} more)` : "");
}
