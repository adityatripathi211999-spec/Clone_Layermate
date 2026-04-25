// ─────────────────────────────────────────────────────────────────────────────
// Layermate / src/plans.ts
// Plan + usage abstraction. The MVP ships with everyone on the Free plan and
// the quota system disabled by default (see Settings.enableQuota), but the
// shape is ready for Pro / Team / Enterprise without code surgery.
// ─────────────────────────────────────────────────────────────────────────────

import { PlanDefinition, PlanTier, UsageState } from "./models";

export const PLANS: Record<PlanTier, PlanDefinition> = {
  free: {
    tier: "free",
    label: "Free",
    monthlyMessageQuota: 200,
    variantCap: 8,
    flowScreenCap: 6,
    templateAccess: "all",
    sharing: false,
    workspaceHistory: false,
    memberInsights: false,
  },
  pro: {
    tier: "pro",
    label: "Pro",
    monthlyMessageQuota: -1,
    variantCap: 24,
    flowScreenCap: 16,
    templateAccess: "all",
    sharing: true,
    workspaceHistory: true,
    memberInsights: false,
  },
  team: {
    tier: "team",
    label: "Team",
    monthlyMessageQuota: -1,
    variantCap: 48,
    flowScreenCap: 24,
    templateAccess: "all",
    sharing: true,
    workspaceHistory: true,
    memberInsights: true,
  },
  enterprise: {
    tier: "enterprise",
    label: "Enterprise",
    monthlyMessageQuota: -1,
    variantCap: 96,
    flowScreenCap: 48,
    templateAccess: "all",
    sharing: true,
    workspaceHistory: true,
    memberInsights: true,
  },
};

export function currentMonthKey(now = Date.now()): string {
  const d = new Date(now);
  const y = d.getUTCFullYear();
  const m = (d.getUTCMonth() + 1).toString().padStart(2, "0");
  return `${y}-${m}`;
}

export function rolloverIfNeeded(usage: UsageState, now = Date.now()): UsageState {
  const key = currentMonthKey(now);
  if (usage.monthKey === key) return usage;
  return {
    monthKey: key,
    messagesUsed: 0,
    artifactsCreated: 0,
    variantsCreated: 0,
    lastResetAt: now,
  };
}

export function quotaRemaining(plan: PlanDefinition, usage: UsageState): number {
  if (plan.monthlyMessageQuota < 0) return Infinity;
  return Math.max(0, plan.monthlyMessageQuota - usage.messagesUsed);
}

export function canConsume(
  plan: PlanDefinition,
  usage: UsageState,
  enabled: boolean
): { ok: boolean; reason?: string; remaining: number } {
  if (!enabled) return { ok: true, remaining: Infinity };
  const remaining = quotaRemaining(plan, usage);
  if (remaining <= 0) {
    return {
      ok: false,
      reason: "Monthly message quota reached. Disable quota in Settings to keep going.",
      remaining: 0,
    };
  }
  return { ok: true, remaining };
}

export function clampVariantCount(plan: PlanDefinition, requested: number): number {
  return Math.max(1, Math.min(plan.variantCap, Math.floor(requested)));
}

export function clampFlowScreens(plan: PlanDefinition, requested: number): number {
  return Math.max(1, Math.min(plan.flowScreenCap, Math.floor(requested)));
}

export function emptyUsage(): UsageState {
  return {
    monthKey: currentMonthKey(),
    messagesUsed: 0,
    artifactsCreated: 0,
    variantsCreated: 0,
    lastResetAt: Date.now(),
  };
}
