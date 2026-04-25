// ─────────────────────────────────────────────────────────────────────────────
// Layermate / src/state.ts
// Central state container plus thin clientStorage persistence. Holds chat
// history, settings, usage, favorites, recent templates. Designed to be safe
// when figma.clientStorage is unavailable (e.g., FigJam edge cases or tests).
// ─────────────────────────────────────────────────────────────────────────────

import { ChatMessage, PlanTier, Settings, UsageState } from "./models";
import { emptyUsage, rolloverIfNeeded } from "./plans";

const KEY_PREFIX = "layermate.v1.";
const KEYS = {
  history:   KEY_PREFIX + "history",
  settings:  KEY_PREFIX + "settings",
  usage:     KEY_PREFIX + "usage",
  favorites: KEY_PREFIX + "favTemplates",
  recents:   KEY_PREFIX + "recentTemplates",
  plan:      KEY_PREFIX + "plan",
};

const HISTORY_LIMIT = 200;

export const DEFAULT_SETTINGS: Settings = {
  enableQuota: false,
  defaultPlatform: "desktop",
  defaultDensity: "comfortable",
  preferAutoLayout: true,
  styleMatchByDefault: true,
  reduceMotion: false,
  language: "en",
  shareWithWorkspace: false,
  llmProvider: "local",
  llmApiKey: undefined,
  llmModel: undefined,
  llmTemperature: 0.4,
};

/**
 * Mask the API key when surfacing settings to the UI. We only ever send a
 * boolean ("is configured?") + a redacted preview, never the raw key. The raw
 * key stays in figma.clientStorage and is only re-read by the sandbox at call
 * time.
 */
export function redactSettings(s: Settings): Settings {
  if (!s.llmApiKey) return { ...s, llmApiKey: undefined };
  const k = s.llmApiKey;
  const tail = k.length > 6 ? k.slice(-4) : "";
  return { ...s, llmApiKey: `••••••${tail}` };
}

export interface AppState {
  history: ChatMessage[];
  settings: Settings;
  usage: UsageState;
  favorites: string[];
  recents: string[];
  plan: PlanTier;
}

export class Store {
  state: AppState = {
    history: [],
    settings: { ...DEFAULT_SETTINGS },
    usage: emptyUsage(),
    favorites: [],
    recents: [],
    plan: "free",
  };

  async load(): Promise<void> {
    try {
      const [history, settings, usage, favorites, recents, plan] = await Promise.all([
        safeGet<ChatMessage[]>(KEYS.history),
        safeGet<Settings>(KEYS.settings),
        safeGet<UsageState>(KEYS.usage),
        safeGet<string[]>(KEYS.favorites),
        safeGet<string[]>(KEYS.recents),
        safeGet<PlanTier>(KEYS.plan),
      ]);
      if (history) this.state.history = history.slice(-HISTORY_LIMIT);
      if (settings) this.state.settings = { ...DEFAULT_SETTINGS, ...settings };
      if (usage) this.state.usage = rolloverIfNeeded(usage);
      if (favorites) this.state.favorites = favorites;
      if (recents) this.state.recents = recents;
      if (plan) this.state.plan = plan;
    } catch (e) {
      // ignore — fall back to defaults
    }
  }

  async saveSettings(patch: Partial<Settings>): Promise<Settings> {
    this.state.settings = { ...this.state.settings, ...patch };
    await safeSet(KEYS.settings, this.state.settings);
    return this.state.settings;
  }

  async appendMessage(m: ChatMessage): Promise<void> {
    this.state.history.push(m);
    if (this.state.history.length > HISTORY_LIMIT) {
      this.state.history.splice(0, this.state.history.length - HISTORY_LIMIT);
    }
    await safeSet(KEYS.history, this.state.history);
  }

  async patchMessage(id: string, patch: Partial<ChatMessage>): Promise<ChatMessage | null> {
    const m = this.state.history.find((x) => x.id === id);
    if (!m) return null;
    Object.assign(m, patch);
    await safeSet(KEYS.history, this.state.history);
    return m;
  }

  async clearHistory(): Promise<void> {
    this.state.history = [];
    await safeSet(KEYS.history, this.state.history);
  }

  async bumpUsage(patch: Partial<UsageState>): Promise<UsageState> {
    this.state.usage = rolloverIfNeeded(this.state.usage);
    if (typeof patch.messagesUsed === "number") this.state.usage.messagesUsed += patch.messagesUsed;
    if (typeof patch.artifactsCreated === "number") this.state.usage.artifactsCreated += patch.artifactsCreated;
    if (typeof patch.variantsCreated === "number") this.state.usage.variantsCreated += patch.variantsCreated;
    await safeSet(KEYS.usage, this.state.usage);
    return this.state.usage;
  }

  async setFavorite(id: string, fav: boolean): Promise<string[]> {
    const set = new Set(this.state.favorites);
    if (fav) set.add(id); else set.delete(id);
    this.state.favorites = [...set];
    await safeSet(KEYS.favorites, this.state.favorites);
    return this.state.favorites;
  }

  async pushRecent(id: string): Promise<string[]> {
    const remaining = this.state.recents.filter((x) => x !== id);
    remaining.unshift(id);
    this.state.recents = remaining.slice(0, 8);
    await safeSet(KEYS.recents, this.state.recents);
    return this.state.recents;
  }

  async setPlan(tier: PlanTier): Promise<void> {
    this.state.plan = tier;
    await safeSet(KEYS.plan, tier);
  }
}

async function safeGet<T>(key: string): Promise<T | undefined> {
  try {
    if (typeof figma === "undefined" || !figma.clientStorage) return undefined;
    return (await figma.clientStorage.getAsync(key)) as T | undefined;
  } catch {
    return undefined;
  }
}

async function safeSet<T>(key: string, value: T): Promise<void> {
  try {
    if (typeof figma === "undefined" || !figma.clientStorage) return;
    await figma.clientStorage.setAsync(key, value);
  } catch {
    // best-effort
  }
}
