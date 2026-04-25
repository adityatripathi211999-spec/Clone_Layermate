// ─────────────────────────────────────────────────────────────────────────────
// Layermate / src/models.ts
// Strongly-typed data models shared between the sandbox and the UI layer.
// These types are deliberately platform-agnostic so the same shapes can travel
// over postMessage boundaries without leaking Figma-specific node references.
// ─────────────────────────────────────────────────────────────────────────────

export type PlanTier = "free" | "pro" | "team" | "enterprise";

export type PromptMode =
  | "create"
  | "modify"
  | "extend"
  | "analyze"
  | "structure"
  | "convert";

export type ArtifactKind =
  | "screen"
  | "component"
  | "variant-set"
  | "flow"
  | "persona"
  | "journey-map"
  | "kpi-tree"
  | "insight-board"
  | "prd-mockups"
  | "state-set"
  | "free-form";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "system";
  text: string;
  mode?: PromptMode;
  createdAt: number;
  contextRefs?: ContextRef[];
  artifactRefs?: ArtifactRef[];
  templateId?: string;
  status?: "ok" | "warn" | "error" | "pending";
}

export interface ContextRef {
  nodeId: string;
  name: string;
  type: string;
  width?: number;
  height?: number;
  pageId?: string;
}

export interface ArtifactRef {
  nodeId: string;
  name: string;
  kind: ArtifactKind;
  pageId: string;
  createdAt: number;
}

export interface DesignContext {
  // High-level summary of the user's selection / page styling, derived locally.
  source: "selection" | "page" | "document";
  collectedAt: number;
  palette: ColorToken[];
  typography: TypeToken[];
  spacing: number[];
  cornerRadius: number[];
  shadows: ShadowToken[];
  layoutPatterns: string[];
  componentNames: string[];
  namingStyle: "kebab" | "snake" | "camel" | "pascal" | "sentence" | "mixed";
  density: "compact" | "comfortable" | "spacious";
  isDark: boolean;
}

export interface ColorToken {
  hex: string;
  count: number;
  role?: "primary" | "accent" | "surface" | "text" | "muted" | "border" | "danger" | "success" | "warning";
}

export interface TypeToken {
  family: string;
  weight: string;
  size: number;
  lineHeight?: number;
  count: number;
  role?: "display" | "title" | "body" | "label" | "caption" | "code";
}

export interface ShadowToken {
  blur: number;
  offsetY: number;
  spread: number;
  alpha: number;
  count: number;
}

export interface TemplateDefinition {
  id: string;
  title: string;
  category:
    | "UI/UX Design"
    | "Components"
    | "Visuals"
    | "Style"
    | "Research"
    | "Presentation";
  tags: string[];
  prompt: string;
  artifactKind: ArtifactKind;
  expectedStructure: string[];
  states?: string[];
  styleConstraints?: {
    palette?: string[];
    radius?: number;
    spacing?: number;
    density?: DesignContext["density"];
  };
  description: string;
  variantCount?: number;
  screenSize?: { w: number; h: number };
  seedSelectionRequired?: boolean;
}

export interface PlanDefinition {
  tier: PlanTier;
  label: string;
  monthlyMessageQuota: number; // -1 means unlimited
  variantCap: number;          // max items in a single variant set
  flowScreenCap: number;       // max screens per flow
  templateAccess: "all" | "core";
  sharing: boolean;
  workspaceHistory: boolean;
  memberInsights: boolean;
}

export interface UsageState {
  monthKey: string;            // YYYY-MM
  messagesUsed: number;
  artifactsCreated: number;
  variantsCreated: number;
  lastResetAt: number;
}

export interface SupportTicket {
  id: string;
  kind: "bug" | "feature" | "billing" | "contact";
  subject: string;
  body: string;
  email?: string;
  createdAt: number;
  fileKey?: string;
  selectionSummary?: string;
}

export interface AccountMeta {
  userName?: string;
  userEmail?: string;
  workspaceName?: string;
  fileKey?: string;
  pageName?: string;
  plan: PlanTier;
  joinedAt: number;
}

// ─── postMessage envelopes ─────────────────────────────────────────────────
export type UiToCodeMessage =
  | { type: "ready" }
  | { type: "chat:send"; text: string; mode?: PromptMode; templateId?: string; useSelection: boolean }
  | { type: "chat:cancel" }
  | { type: "chat:clear" }
  | { type: "selection:request" }
  | { type: "template:list" }
  | { type: "template:favorite"; id: string; favorite: boolean }
  | { type: "settings:get" }
  | { type: "settings:set"; patch: Partial<Settings> }
  | { type: "support:submit"; ticket: Omit<SupportTicket, "id" | "createdAt"> }
  | { type: "artifact:focus"; nodeId: string }
  | { type: "history:get" }
  | { type: "edit:apply"; instruction: string }
  | { type: "states:generate"; nodeId?: string; states: string[] }
  | { type: "variants:generate"; count: number; seedNodeId?: string; descriptor?: string }
  | { type: "flow:generate"; brief: string; screens: number; platform: "mobile" | "desktop" }
  | { type: "research:persona"; brief: string }
  | { type: "research:journey"; brief: string }
  | { type: "research:kpi"; brief: string }
  | { type: "research:insights"; rawNotes: string }
  | { type: "prd:convert"; prd: string }
  | { type: "command:run"; command: string };

export type CodeToUiMessage =
  | { type: "boot"; account: AccountMeta; plan: PlanDefinition; usage: UsageState; settings: Settings }
  | { type: "selection:update"; refs: ContextRef[]; context?: DesignContext }
  | { type: "chat:append"; message: ChatMessage }
  | { type: "chat:replace"; messages: ChatMessage[] }
  | { type: "chat:status"; id: string; status: ChatMessage["status"]; text?: string }
  | { type: "template:list"; templates: TemplateDefinition[]; favorites: string[]; recents: string[] }
  | { type: "settings:state"; settings: Settings; account: AccountMeta; usage: UsageState; plan: PlanDefinition }
  | { type: "toast"; level: "info" | "success" | "warn" | "error"; text: string }
  | { type: "artifact:created"; ref: ArtifactRef }
  | { type: "history:list"; messages: ChatMessage[] };

export interface Settings {
  enableQuota: boolean;        // toggle the soft quota system
  defaultPlatform: "mobile" | "desktop";
  defaultDensity: DesignContext["density"];
  preferAutoLayout: boolean;
  styleMatchByDefault: boolean;
  reduceMotion: boolean;
  language: string;
  shareWithWorkspace: boolean;
  // ── LLM provider settings ──
  llmProvider: "local" | "claude" | "openai";
  llmApiKey?: string;          // stored in figma.clientStorage; never sent to UI in plaintext after save
  llmModel?: string;           // optional model override (e.g. "claude-sonnet-4-5", "gpt-4o-mini")
  llmTemperature?: number;     // 0–1
}
