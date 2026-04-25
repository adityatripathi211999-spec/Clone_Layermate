// ─────────────────────────────────────────────────────────────────────────────
// Layermate / code.ts
// Plugin sandbox entry point. Bridges the UI to the generators, owns the
// selection/context lifecycle, and routes commands and menu actions.
// ─────────────────────────────────────────────────────────────────────────────

import {
  AccountMeta, ArtifactRef, ChatMessage, CodeToUiMessage, DesignContext, PromptMode,
  Settings, UiToCodeMessage,
} from "./src/models";
import { Store, redactSettings } from "./src/state";
import { PLANS, canConsume, emptyUsage, rolloverIfNeeded } from "./src/plans";
import { TEMPLATES, templateById } from "./src/templates";
import { analyzeNodes, defaultLightContext } from "./src/analysis";
import { deriveContext, generate } from "./src/generation";
import { applyNaturalLanguageEdit } from "./src/edits";
import { generateStateSet } from "./src/states";
import { generateVariants } from "./src/variants";
import { buildPersona, buildJourneyMap, buildKpiTree, buildInsightBoard, buildPrdMockups, buildFlow } from "./src/artifacts";
import { selectionRoots, bbox } from "./src/traversal";
import { selectionSummary, submitTicket } from "./src/support";
import { parseIntent } from "./src/prompts";

const store = new Store();
let booted = false;
let inFlight: { id: string; cancelled: boolean } | null = null;

// ─── Boot ────────────────────────────────────────────────────────────────

(async function main() {
  await store.load();

  if (figma.editorType === "figjam") {
    figma.notify("Layermate is currently designed for Figma design files. Open a design file for the full experience.", { timeout: 4500 });
  }

  const cmd = (figma.command || "open").toLowerCase();
  // For one-shot menu commands without UI, run and close.
  if (cmd === "from-selection") return runFromSelection();
  if (cmd === "all-states")     return runAllStates();
  if (cmd === "variants")       return runQuickVariants();
  if (cmd === "persona")        return runQuickArtifact("persona");
  if (cmd === "journey")        return runQuickArtifact("journey");
  if (cmd === "kpi")            return runQuickArtifact("kpi");
  if (cmd === "prd")            return runQuickArtifact("prd");
  if (cmd === "settings")       return openUi("settings");
  if (cmd === "support")        return openUi("support");
  return openUi("chat");
})();

function openUi(initialTab: string) {
  figma.showUI(__html__, {
    title: "Layermate",
    width: 420,
    height: 720,
    themeColors: true,
  });
  figma.ui.onmessage = (raw: unknown) => onMessage(raw as UiToCodeMessage).catch((e) => {
    console.error("Layermate error", e);
    post({ type: "toast", level: "error", text: errMsg(e) });
  });
  figma.on("selectionchange", broadcastSelection);
  figma.on("currentpagechange", broadcastSelection);
  // Push the boot payload (UI signals when ready).
  setTimeout(() => post({ type: "settings:state", settings: redactSettings(store.state.settings), account: account(), usage: store.state.usage, plan: PLANS[store.state.plan] }), 0);
  // Suggest initial tab through the boot envelope; UI selects accordingly.
  (initialTab); // tab handling lives in UI defaults; reserved for future routing
}

// ─── Message router ──────────────────────────────────────────────────────

async function onMessage(msg: UiToCodeMessage): Promise<void> {
  if (!msg || typeof (msg as any).type !== "string") return;
  switch (msg.type) {
    case "ready": {
      booted = true;
      post({ type: "boot", account: account(), plan: PLANS[store.state.plan], usage: rolloverIfNeeded(store.state.usage), settings: redactSettings(store.state.settings) });
      post({ type: "template:list", templates: TEMPLATES, favorites: store.state.favorites, recents: store.state.recents });
      post({ type: "chat:replace", messages: store.state.history });
      broadcastSelection();
      return;
    }
    case "chat:cancel": {
      if (inFlight) inFlight.cancelled = true;
      return;
    }
    case "chat:clear": {
      await store.clearHistory();
      post({ type: "chat:replace", messages: [] });
      return;
    }
    case "chat:send":           return runChat(msg.text, msg.mode, msg.templateId, msg.useSelection);
    case "selection:request":   return broadcastSelection();
    case "template:list":       { post({ type: "template:list", templates: TEMPLATES, favorites: store.state.favorites, recents: store.state.recents }); return; }
    case "template:favorite":   { await store.setFavorite(msg.id, msg.favorite); post({ type: "template:list", templates: TEMPLATES, favorites: store.state.favorites, recents: store.state.recents }); return; }
    case "settings:get":        { post({ type: "settings:state", settings: redactSettings(store.state.settings), account: account(), usage: store.state.usage, plan: PLANS[store.state.plan] }); return; }
    case "settings:set":        {
      // Treat a redacted/empty key value from the UI as "no change" so the
      // user can re-save unrelated settings without re-typing their API key.
      const patch = { ...msg.patch };
      if (typeof patch.llmApiKey === "string" && /^•+/.test(patch.llmApiKey)) {
        delete patch.llmApiKey;
      }
      const settings = await store.saveSettings(patch);
      post({ type: "settings:state", settings: redactSettings(settings), account: account(), usage: store.state.usage, plan: PLANS[store.state.plan] });
      post({ type: "toast", level: "success", text: "Settings saved." });
      return;
    }
    case "support:submit":      {
      const t = await submitTicket({ ...msg.ticket, fileKey: figma.fileKey ?? undefined, selectionSummary: selectionSummary(selectionRoots()) });
      post({ type: "toast", level: "success", text: `Thanks — ticket ${t.id} captured.` });
      return;
    }
    case "artifact:focus":      return focusArtifact(msg.nodeId);
    case "history:get":         { post({ type: "history:list", messages: store.state.history }); return; }
    case "edit:apply":          return runEditOnly(msg.instruction);
    case "states:generate":     return runStatesCommand(msg.states, msg.nodeId);
    case "variants:generate":   return runVariantsCommand(msg.count, msg.descriptor, msg.seedNodeId);
    case "flow:generate":       return runFlowCommand(msg.brief, msg.screens, msg.platform);
    case "research:persona":    return runResearchCommand("persona", msg.brief);
    case "research:journey":    return runResearchCommand("journey", msg.brief);
    case "research:kpi":        return runResearchCommand("kpi", msg.brief);
    case "research:insights":   return runResearchCommand("insights", msg.rawNotes);
    case "prd:convert":         return runPrdCommand(msg.prd);
    case "command:run":         return runNamedCommand(msg.command);
    default:                    return;
  }
}

// ─── Selection broadcast ─────────────────────────────────────────────────

function broadcastSelection() {
  const sel = selectionRoots();
  const refs = sel.map((n) => ({ nodeId: n.id, name: n.name, type: n.type, width: (n as any).width, height: (n as any).height, pageId: figma.currentPage.id }));
  let context: DesignContext | undefined;
  try {
    context = sel.length ? analyzeNodes(sel, "selection") : undefined;
  } catch { context = undefined; }
  post({ type: "selection:update", refs, context });
}

// ─── Chat pipeline ───────────────────────────────────────────────────────

async function runChat(text: string, mode: PromptMode | undefined, templateId: string | undefined, useSelection: boolean) {
  const trimmed = (text ?? "").trim();
  if (!trimmed && !templateId) {
    post({ type: "toast", level: "warn", text: "Type a prompt or pick a template." });
    return;
  }

  const usable = canConsume(PLANS[store.state.plan], store.state.usage, store.state.settings.enableQuota);
  if (!usable.ok) { post({ type: "toast", level: "warn", text: usable.reason ?? "Quota reached." }); return; }

  const userMsg: ChatMessage = {
    id: id(), role: "user", text: trimmed || (templateById(templateId!)?.title ?? "Run template"),
    mode, templateId, createdAt: Date.now(),
    contextRefs: useSelection ? selectionRoots().map((n) => ({ nodeId: n.id, name: n.name, type: n.type })) : [],
    status: "ok",
  };
  await store.appendMessage(userMsg);
  post({ type: "chat:append", message: userMsg });

  const pending: ChatMessage = {
    id: id(), role: "assistant", text: "Working on it…", createdAt: Date.now(), status: "pending",
  };
  await store.appendMessage(pending);
  post({ type: "chat:append", message: pending });

  inFlight = { id: pending.id, cancelled: false };
  try {
    const selection = useSelection ? selectionRoots() : [];
    const ctx = selection.length ? deriveContext(selection, defaultLightContext()) : defaultLightContext();
    const out = await generate({
      prompt: trimmed,
      mode,
      templateId,
      selection,
      ctx,
      plan: PLANS[store.state.plan],
      defaultPlatform: store.state.settings.defaultPlatform,
      styleMatch: store.state.settings.styleMatchByDefault,
      rawPayload: trimmed,
      llm: {
        providerId: store.state.settings.llmProvider,
        apiKey: store.state.settings.llmApiKey,
        model: store.state.settings.llmModel,
        temperature: store.state.settings.llmTemperature,
      },
    });
    if (inFlight?.cancelled) {
      await store.patchMessage(pending.id, { text: "Cancelled.", status: "warn" });
      post({ type: "chat:status", id: pending.id, status: "warn", text: "Cancelled." });
      return;
    }
    if (templateId) await store.pushRecent(templateId);

    const replyText = composeAssistantText(out.summary, out.notes);
    await store.patchMessage(pending.id, { text: replyText, status: out.status, artifactRefs: out.artifacts });
    post({ type: "chat:status", id: pending.id, status: out.status, text: replyText });

    for (const ref of out.artifacts) post({ type: "artifact:created", ref });

    await store.bumpUsage({
      messagesUsed: 1,
      artifactsCreated: out.artifacts.length,
      variantsCreated: out.intent.variantCount ?? 0,
    });
    post({ type: "settings:state", settings: store.state.settings, account: account(), usage: store.state.usage, plan: PLANS[store.state.plan] });
  } catch (e) {
    const message = errMsg(e);
    await store.patchMessage(pending.id, { text: "Sorry — that didn't work. " + message, status: "error" });
    post({ type: "chat:status", id: pending.id, status: "error", text: "Sorry — that didn't work. " + message });
  } finally {
    inFlight = null;
  }
}

function composeAssistantText(summary: string, notes: string[]): string {
  if (!notes.length) return summary;
  return summary + "\n• " + notes.join("\n• ");
}

// ─── Direct (non-chat) commands ──────────────────────────────────────────

async function runEditOnly(instruction: string) {
  const sel = selectionRoots();
  const res = await applyNaturalLanguageEdit(instruction, sel);
  post({ type: "toast", level: res.ok ? "success" : "warn", text: res.message });
}

async function runStatesCommand(states: string[], nodeId?: string) {
  const ctx = currentCtxOrFallback();
  const seed = nodeId ? (await figma.getNodeByIdAsync(nodeId).catch(() => null)) as SceneNode | null : selectionRoots()[0];
  const node = await generateStateSet({ ctx, states: states ?? [], seed: seed ?? undefined });
  placeAtSelection(node);
  post({ type: "toast", level: "success", text: "Generated state set." });
  post({ type: "artifact:created", ref: refOf(node, "state-set") });
}

async function runVariantsCommand(count: number, descriptor?: string, seedNodeId?: string) {
  const ctx = currentCtxOrFallback();
  const seed = seedNodeId ? (await figma.getNodeByIdAsync(seedNodeId).catch(() => null)) as SceneNode | null : selectionRoots()[0];
  const node = await generateVariants({ ctx, count, descriptor, seed: seed ?? undefined });
  placeAtSelection(node);
  post({ type: "toast", level: "success", text: `Generated ${count} variants.` });
  post({ type: "artifact:created", ref: refOf(node, "variant-set") });
}

async function runFlowCommand(brief: string, screens: number, platform: "mobile" | "desktop") {
  const ctx = currentCtxOrFallback();
  const node = await buildFlow(brief, ctx, platform, screens);
  placeAtSelection(node);
  post({ type: "toast", level: "success", text: `Flow generated (${screens} screens).` });
  post({ type: "artifact:created", ref: refOf(node, "flow") });
}

async function runResearchCommand(kind: "persona" | "journey" | "kpi" | "insights", payload: string) {
  const ctx = currentCtxOrFallback();
  let node: SceneNode;
  let kindRef: ArtifactRef["kind"] = "persona";
  if (kind === "persona")  { node = await buildPersona(payload, ctx);     kindRef = "persona"; }
  else if (kind === "journey") { node = await buildJourneyMap(payload, ctx); kindRef = "journey-map"; }
  else if (kind === "kpi")     { node = await buildKpiTree(payload, ctx);    kindRef = "kpi-tree"; }
  else                          { node = await buildInsightBoard(payload, ctx); kindRef = "insight-board"; }
  placeAtSelection(node);
  post({ type: "toast", level: "success", text: "Created research artifact." });
  post({ type: "artifact:created", ref: refOf(node, kindRef) });
}

async function runPrdCommand(prd: string) {
  const ctx = currentCtxOrFallback();
  const node = await buildPrdMockups(prd, ctx, store.state.settings.defaultPlatform);
  placeAtSelection(node);
  post({ type: "toast", level: "success", text: "Converted PRD to mockups." });
  post({ type: "artifact:created", ref: refOf(node, "prd-mockups") });
}

async function runNamedCommand(name: string) {
  switch (name) {
    case "open":           return; // already open
    case "from-selection": return runFromSelection(true);
    case "all-states":     return runAllStates(true);
    case "variants":       return runQuickVariants(true);
    case "persona":        return runResearchCommand("persona", "Generic user");
    case "journey":        return runResearchCommand("journey", "Generic flow");
    case "kpi":            return runResearchCommand("kpi", "Generic product");
    case "prd":            return openPrdPrompt();
    default: post({ type: "toast", level: "warn", text: "Unknown command: " + name });
  }
}

function openPrdPrompt() {
  post({ type: "toast", level: "info", text: "Paste your PRD into the chat to convert it." });
}

// ─── One-shot menu actions (no UI required) ──────────────────────────────

async function runFromSelection(keepOpen = false) {
  const sel = selectionRoots();
  if (!sel.length) {
    figma.notify("Select a layer first to refine with Layermate.");
    if (!keepOpen) figma.closePlugin();
    return;
  }
  // Default refinement: align to existing style
  const res = await applyNaturalLanguageEdit("align this to the existing style", sel);
  figma.notify(res.message);
  if (!keepOpen) figma.closePlugin();
}

async function runAllStates(keepOpen = false) {
  const ctx = currentCtxOrFallback();
  const seed = selectionRoots()[0];
  const node = await generateStateSet({ ctx, states: [], seed });
  placeAtSelection(node);
  figma.viewport.scrollAndZoomIntoView([node]);
  figma.notify("Generated all interaction states.");
  if (!keepOpen) figma.closePlugin();
}

async function runQuickVariants(keepOpen = false) {
  const ctx = currentCtxOrFallback();
  const seed = selectionRoots()[0];
  const node = await generateVariants({ ctx, count: 6, seed });
  placeAtSelection(node);
  figma.viewport.scrollAndZoomIntoView([node]);
  figma.notify("Generated 6 variants.");
  if (!keepOpen) figma.closePlugin();
}

async function runQuickArtifact(kind: "persona" | "journey" | "kpi" | "prd") {
  await store.load();
  const ctx = currentCtxOrFallback();
  let node: SceneNode;
  if (kind === "persona") node = await buildPersona("a generic user", ctx);
  else if (kind === "journey") node = await buildJourneyMap("a generic flow", ctx);
  else if (kind === "kpi") node = await buildKpiTree("a generic product", ctx);
  else node = await buildPrdMockups("# Screen 1\n- Hero\n- Feature\n- CTA", ctx, store.state.settings.defaultPlatform);
  placeAtSelection(node);
  figma.viewport.scrollAndZoomIntoView([node]);
  figma.notify("Layermate inserted a " + kind + ".");
  figma.closePlugin();
}

// ─── Helpers ─────────────────────────────────────────────────────────────

function placeAtSelection(node: SceneNode) {
  const sel = selectionRoots();
  let x = 0, y = 0;
  if (sel.length) { const b = bbox(sel); x = b.x + b.w + 80; y = b.y; }
  else { const c = figma.viewport.center; x = Math.round(c.x); y = Math.round(c.y); }
  figma.currentPage.appendChild(node);
  node.x = x; node.y = y;
  figma.currentPage.selection = [node];
  try { (node as any).setRelaunchData({ "from-selection": "Refine with Layermate" }); } catch { /* ignore */ }
}

async function focusArtifact(nodeId: string) {
  try {
    const node = await figma.getNodeByIdAsync(nodeId);
    if (node && "type" in node && node.type !== "PAGE") {
      figma.currentPage.selection = [node as SceneNode];
      figma.viewport.scrollAndZoomIntoView([node as SceneNode]);
    } else {
      post({ type: "toast", level: "warn", text: "Couldn't find that artifact." });
    }
  } catch {
    post({ type: "toast", level: "warn", text: "Couldn't find that artifact." });
  }
}

function refOf(node: SceneNode, kind: ArtifactRef["kind"]): ArtifactRef {
  return { nodeId: node.id, name: node.name, kind, pageId: figma.currentPage.id, createdAt: Date.now() };
}

function currentCtxOrFallback(): DesignContext {
  const sel = selectionRoots();
  return sel.length ? analyzeNodes(sel, "selection") : defaultLightContext();
}

function account(): AccountMeta {
  return {
    userName: figma.currentUser?.name,
    workspaceName: figma.root?.name,
    fileKey: figma.fileKey ?? undefined,
    pageName: figma.currentPage?.name,
    plan: store.state.plan,
    joinedAt: Date.now(),
  };
}

function id(): string { return Math.random().toString(36).slice(2, 10) + Date.now().toString(36); }

function post(message: CodeToUiMessage) { figma.ui.postMessage(message); }

function errMsg(e: unknown): string {
  if (!e) return "Unknown error.";
  if (e instanceof Error) return e.message;
  return String(e);
}
