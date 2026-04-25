/* ─────────────────────────────────────────────────────────────────────────
   Layermate / ui.js
   Plain-JS sidebar logic. Communicates with code.ts via parent.postMessage.
   No build step required for this file.
   ───────────────────────────────────────────────────────────────────────── */

(function () {
  "use strict";

  // Parent (Figma sandbox) bridge
  const SEND = (msg) => parent.postMessage({ pluginMessage: msg }, "*");

  // ── State held by the UI ───────────────────────────────────────────────
  const state = {
    mode: "create",
    useSelection: true,
    selection: [],
    contextSummary: null,
    templates: [],
    favorites: [],
    recents: [],
    activeTab: "chat",
    activeCategory: "All",
    drawerTemplate: null,
    plan: null,
    settings: null,
    account: null,
    usage: null,
    history: [],
    sending: false,
    supportKind: "bug",
  };

  // ── Cached DOM references ─────────────────────────────────────────────
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  const els = {
    tabs: $$(".tab"),
    panes: $$(".tabpane"),
    composer: $("#composer"),
    sendBtn: $("#sendBtn"),
    cancelBtn: $("#cancelBtn"),
    clearBtn: $("#clearBtn"),
    messages: $("#messages"),
    emptyState: $("#emptyState"),
    promptChips: $("#promptChips"),
    composerModes: $("#composerModes"),
    contextStrip: $("#contextStrip"),
    contextChips: $("#contextChips"),
    useSelection: $("#useSelection"),
    planBadge: $("#planBadge"),
    usage: $("#usage"),

    tplSearch: $("#tplSearch"),
    tplFilters: $("#tplFilters"),
    tplGrid: $("#tplGrid"),
    tplDrawer: $("#tplDrawer"),
    drawerBack: $("#drawerBack"),
    drawerFav: $("#drawerFav"),
    drawerBody: $("#drawerBody"),
    drawerCancel: $("#drawerCancel"),
    drawerLaunch: $("#drawerLaunch"),

    histList: $("#histList"),
    histClear: $("#histClear"),

    setName: $("#setName"),
    setWorkspace: $("#setWorkspace"),
    setFile: $("#setFile"),
    setPlan: $("#setPlan"),
    setPlatform: $("#setPlatform"),
    setDensity: $("#setDensity"),
    setAutoLayout: $("#setAutoLayout"),
    setStyleMatch: $("#setStyleMatch"),
    setReduceMotion: $("#setReduceMotion"),
    setShare: $("#setShare"),
    setQuota: $("#setQuota"),
    setLlmProvider: $("#setLlmProvider"),
    setLlmKey: $("#setLlmKey"),
    setLlmModel: $("#setLlmModel"),
    setLlmTemp: $("#setLlmTemp"),
    setLlmSave: $("#setLlmSave"),
    setLlmClearKey: $("#setLlmClearKey"),
    rowLlmKey: $("#rowLlmKey"),
    rowLlmModel: $("#rowLlmModel"),
    rowLlmTemp: $("#rowLlmTemp"),
    llmHint: $("#llmHint"),
    useMessages: $("#useMessages"),
    useArtifacts: $("#useArtifacts"),
    useVariants: $("#useVariants"),

    supportTabs: $("#supportTabs"),
    ticketSubject: $("#ticketSubject"),
    ticketBody: $("#ticketBody"),
    ticketEmail: $("#ticketEmail"),
    ticketSubmit: $("#ticketSubmit"),

    toasts: $("#toasts"),
  };

  // Reusable starter chips. Mirrored on the sandbox side; duplicated here so
  // the empty state renders before the "boot" reply lands.
  const PROMPT_CHIPS = [
    { label: "Pricing page",       prompt: "Create a 3-tier pricing page with monthly toggle and a recommended plan." },
    { label: "Mobile onboarding",  prompt: "Create a mobile onboarding flow with 5 screens for a habit tracker." },
    { label: "Dashboard",          prompt: "Create a desktop analytics dashboard with KPI cards, a chart, and a recent activity feed." },
    { label: "Button states",      prompt: "Create all interaction states for a primary button." },
    { label: "Card variants",      prompt: "Create 6 product card variants for an e-commerce app." },
    { label: "Persona",            prompt: "Create a persona for a busy parent who plans family trips." },
    { label: "Journey map",        prompt: "Create a customer journey map for booking a hotel on mobile." },
    { label: "KPI tree",           prompt: "Create a KPI tree for a B2B SaaS with NSM = weekly active workspaces." },
    { label: "Make it premium",    prompt: "Make the selection feel more premium." },
    { label: "Match style",        prompt: "Generate a settings screen that matches the selected design style." },
  ];

  // ── Initialization ────────────────────────────────────────────────────
  function init() {
    bindTabs();
    bindComposer();
    bindModes();
    bindContextToggle();
    bindTemplates();
    bindHistory();
    bindSettings();
    bindSupport();
    renderPromptChips();
    bindQuickActions();
    SEND({ type: "ready" });
  }

  document.addEventListener("DOMContentLoaded", init);

  // ── Tabs ──────────────────────────────────────────────────────────────
  function bindTabs() {
    els.tabs.forEach((t) => t.addEventListener("click", () => switchTab(t.dataset.tab)));
  }
  function switchTab(name) {
    state.activeTab = name;
    els.tabs.forEach((t) => t.classList.toggle("is-active", t.dataset.tab === name));
    els.panes.forEach((p) => p.classList.toggle("is-active", p.dataset.tab === name));
    if (name === "templates") renderTemplates();
    if (name === "history")   renderHistory();
  }

  // ── Composer ──────────────────────────────────────────────────────────
  function bindComposer() {
    els.composer.addEventListener("input", autosize);
    els.composer.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && (e.metaKey || e.ctrlKey || !e.shiftKey)) {
        e.preventDefault();
        send();
      }
    });
    els.sendBtn.addEventListener("click", send);
    els.cancelBtn.addEventListener("click", () => SEND({ type: "chat:cancel" }));
    els.clearBtn.addEventListener("click", () => {
      if (confirm("Clear chat history?")) SEND({ type: "chat:clear" });
    });
  }
  function bindModes() {
    els.composerModes.addEventListener("click", (e) => {
      const btn = e.target.closest(".mode");
      if (!btn) return;
      state.mode = btn.dataset.mode;
      $$(".mode").forEach((m) => m.classList.toggle("is-active", m.dataset.mode === state.mode));
    });
  }
  function bindContextToggle() {
    els.useSelection.addEventListener("change", () => {
      state.useSelection = els.useSelection.checked;
    });
  }
  function autosize() {
    const t = els.composer;
    t.style.height = "auto";
    t.style.height = Math.min(200, t.scrollHeight) + "px";
  }
  function send(extra) {
    const text = (els.composer.value || "").trim();
    if (!text && !(extra && extra.templateId)) return;
    SEND({
      type: "chat:send",
      text,
      mode: state.mode,
      templateId: extra && extra.templateId,
      useSelection: state.useSelection,
    });
    els.composer.value = "";
    autosize();
  }

  // ── Empty-state chips ─────────────────────────────────────────────────
  function renderPromptChips() {
    els.promptChips.innerHTML = "";
    for (const c of PROMPT_CHIPS) {
      const b = document.createElement("button");
      b.className = "chip";
      b.type = "button";
      b.textContent = c.label;
      b.title = c.prompt;
      b.addEventListener("click", () => {
        els.composer.value = c.prompt;
        autosize();
        els.composer.focus();
      });
      els.promptChips.appendChild(b);
    }
  }

  function bindQuickActions() {
    $$('.quick-btn').forEach((btn) => {
      btn.addEventListener("click", () => {
        const cmd = btn.dataset.quick;
        if (cmd === "all-states") SEND({ type: "states:generate", states: [] });
        else if (cmd === "variants") SEND({ type: "variants:generate", count: 6 });
        else if (cmd === "persona") SEND({ type: "research:persona", brief: "a generic user" });
        else if (cmd === "journey") SEND({ type: "research:journey", brief: "a generic flow" });
        else if (cmd === "kpi")     SEND({ type: "research:kpi", brief: "a generic product" });
        else if (cmd === "prd")     SEND({ type: "command:run", command: "prd" });
      });
    });
  }

  // ── Messages render ───────────────────────────────────────────────────
  function renderMessages() {
    if (!state.history.length) {
      els.emptyState.hidden = false;
      // Remove any existing message bubbles — keep empty state at top
      $$('.msg').forEach((n) => n.remove());
      return;
    }
    els.emptyState.hidden = true;
    $$('.msg').forEach((n) => n.remove());
    for (const m of state.history) appendBubble(m);
    scrollToBottom();
  }

  function appendBubble(m) {
    const wrap = document.createElement("div");
    wrap.className = "msg " + m.role + (m.status ? " " + m.status : "");
    wrap.dataset.id = m.id;
    const avatar = document.createElement("div");
    avatar.className = "avatar";
    avatar.textContent = m.role === "user" ? initials(state.account?.userName || "You") : "L";
    const body = document.createElement("div");
    body.className = "body";
    body.textContent = m.text;
    if (m.artifactRefs && m.artifactRefs.length) {
      const meta = document.createElement("div");
      meta.className = "meta";
      for (const a of m.artifactRefs) {
        const link = document.createElement("span");
        link.className = "artifact-link";
        link.textContent = "↗ " + a.name;
        link.title = a.kind;
        link.addEventListener("click", () => SEND({ type: "artifact:focus", nodeId: a.nodeId }));
        meta.appendChild(link);
      }
      body.appendChild(meta);
    }
    if (m.contextRefs && m.contextRefs.length) {
      const meta = document.createElement("div");
      meta.className = "meta";
      meta.textContent = "Context: " + m.contextRefs.slice(0, 4).map((r) => r.name).join(", ") + (m.contextRefs.length > 4 ? ` (+${m.contextRefs.length - 4} more)` : "");
      body.appendChild(meta);
    }
    wrap.appendChild(avatar);
    wrap.appendChild(body);
    els.messages.appendChild(wrap);
  }

  function scrollToBottom() {
    requestAnimationFrame(() => { els.messages.scrollTop = els.messages.scrollHeight; });
  }

  function patchBubble(id, status, text) {
    const node = els.messages.querySelector('.msg[data-id="' + id + '"]');
    if (!node) return;
    node.classList.remove("pending", "ok", "warn", "error");
    if (status) node.classList.add(status);
    if (text != null) {
      const body = node.querySelector('.body');
      if (body) body.textContent = text;
    }
  }

  // ── Selection / context strip ─────────────────────────────────────────
  function renderContext() {
    const refs = state.selection;
    if (!refs.length) {
      els.contextStrip.hidden = true;
      return;
    }
    els.contextStrip.hidden = false;
    els.contextChips.innerHTML = "";
    for (const r of refs.slice(0, 6)) {
      const c = document.createElement("span");
      c.className = "context-chip";
      c.innerHTML =
        '<span class="name">' + escapeHtml(r.name) + '</span>' +
        '<span class="type">' + escapeHtml(r.type.toLowerCase()) + '</span>';
      els.contextChips.appendChild(c);
    }
    if (refs.length > 6) {
      const c = document.createElement("span");
      c.className = "context-chip";
      c.innerHTML = '<span class="name">+' + (refs.length - 6) + ' more</span>';
      els.contextChips.appendChild(c);
    }
  }

  // ── Templates ─────────────────────────────────────────────────────────
  function bindTemplates() {
    els.tplSearch.addEventListener("input", () => renderTemplates());
    els.tplFilters.addEventListener("click", (e) => {
      const pill = e.target.closest(".filter-pill");
      if (!pill) return;
      state.activeCategory = pill.dataset.cat;
      renderTemplates();
    });
    els.drawerBack.addEventListener("click", closeDrawer);
    els.drawerCancel.addEventListener("click", closeDrawer);
    els.drawerLaunch.addEventListener("click", () => {
      if (!state.drawerTemplate) return;
      send({ templateId: state.drawerTemplate.id });
      closeDrawer();
      switchTab("chat");
    });
    els.drawerFav.addEventListener("click", () => {
      if (!state.drawerTemplate) return;
      const id = state.drawerTemplate.id;
      const isFav = state.favorites.includes(id);
      SEND({ type: "template:favorite", id, favorite: !isFav });
    });
  }

  function renderTemplates() {
    const q = (els.tplSearch.value || "").toLowerCase().trim();
    const cats = ["All", ...uniq(state.templates.map((t) => t.category))];
    els.tplFilters.innerHTML = "";
    for (const cat of cats) {
      const pill = document.createElement("button");
      pill.className = "filter-pill" + (cat === state.activeCategory ? " is-active" : "");
      pill.dataset.cat = cat;
      pill.textContent = cat;
      els.tplFilters.appendChild(pill);
    }
    const filtered = state.templates.filter((t) => {
      if (state.activeCategory !== "All" && t.category !== state.activeCategory) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.tags.some((tag) => tag.toLowerCase().includes(q))
      );
    });
    els.tplGrid.innerHTML = "";
    if (state.recents.length && !q && state.activeCategory === "All") {
      const recents = state.recents
        .map((id) => state.templates.find((t) => t.id === id))
        .filter(Boolean);
      if (recents.length) {
        const head = document.createElement("div");
        head.style.gridColumn = "1 / -1";
        head.style.font = "600 11px var(--font)";
        head.style.color = "var(--text-secondary)";
        head.textContent = "Recent";
        els.tplGrid.appendChild(head);
        recents.forEach((t) => els.tplGrid.appendChild(makeCard(t)));
        const sep = document.createElement("div");
        sep.style.gridColumn = "1 / -1";
        sep.style.font = "600 11px var(--font)";
        sep.style.color = "var(--text-secondary)";
        sep.style.marginTop = "var(--space-2)";
        sep.textContent = "All";
        els.tplGrid.appendChild(sep);
      }
    }
    for (const t of filtered) els.tplGrid.appendChild(makeCard(t));
    if (!filtered.length) {
      const empty = document.createElement("div");
      empty.style.gridColumn = "1 / -1";
      empty.style.color = "var(--text-secondary)";
      empty.textContent = "No templates match.";
      els.tplGrid.appendChild(empty);
    }
  }

  function makeCard(t) {
    const card = document.createElement("button");
    card.className = "tpl-card" + (state.favorites.includes(t.id) ? " is-fav" : "");
    card.type = "button";
    card.innerHTML =
      '<div class="tpl-cat">' + escapeHtml(t.category) + (state.favorites.includes(t.id) ? ' · ★' : '') + '</div>' +
      '<div class="tpl-title">' + escapeHtml(t.title) + '</div>' +
      '<div class="tpl-desc">' + escapeHtml(t.description) + '</div>';
    card.addEventListener("click", () => openDrawer(t));
    return card;
  }

  function openDrawer(t) {
    state.drawerTemplate = t;
    els.tplDrawer.hidden = false;
    els.drawerFav.textContent = state.favorites.includes(t.id) ? "★ Favorited" : "☆ Favorite";
    els.drawerBody.innerHTML = "";
    appendDrawerSection("Title", t.title);
    appendDrawerSection("Category", t.category);
    appendDrawerSection("Description", t.description);
    appendDrawerSection("Prompt", t.prompt);
    if (t.expectedStructure && t.expectedStructure.length) {
      const section = document.createElement("div");
      section.innerHTML = '<div class="hint" style="margin-bottom:4px;">Expected structure</div>';
      const list = document.createElement("div");
      list.className = "struct-list";
      for (const s of t.expectedStructure) {
        const item = document.createElement("div");
        item.className = "struct-item";
        item.textContent = s;
        list.appendChild(item);
      }
      section.appendChild(list);
      els.drawerBody.appendChild(section);
    }
    if (t.states && t.states.length) appendDrawerSection("States", t.states.join(", "));
    if (t.styleConstraints) {
      const sc = [];
      if (t.styleConstraints.density) sc.push("density: " + t.styleConstraints.density);
      if (t.styleConstraints.radius != null) sc.push("radius: " + t.styleConstraints.radius);
      if (t.styleConstraints.spacing != null) sc.push("spacing: " + t.styleConstraints.spacing);
      if (sc.length) appendDrawerSection("Style constraints", sc.join(" · "));
    }
    if (t.seedSelectionRequired) {
      const banner = document.createElement("div");
      banner.className = "hint";
      banner.style.background = "var(--bg-selected)";
      banner.style.padding = "8px";
      banner.style.borderRadius = "6px";
      banner.textContent = "This template uses your selection as a seed. Select a layer first.";
      els.drawerBody.appendChild(banner);
    }
  }

  function appendDrawerSection(title, body) {
    const wrap = document.createElement("div");
    wrap.innerHTML =
      '<div class="hint" style="margin-bottom:4px;">' + escapeHtml(title) + '</div>' +
      '<div>' + escapeHtml(body) + '</div>';
    els.drawerBody.appendChild(wrap);
  }

  function closeDrawer() {
    state.drawerTemplate = null;
    els.tplDrawer.hidden = true;
  }

  // ── History ───────────────────────────────────────────────────────────
  function bindHistory() {
    els.histClear.addEventListener("click", () => SEND({ type: "chat:clear" }));
  }
  function renderHistory() {
    els.histList.innerHTML = "";
    const userMsgs = state.history.filter((m) => m.role === "user").reverse();
    if (!userMsgs.length) {
      const empty = document.createElement("div");
      empty.className = "hint";
      empty.textContent = "No history yet — your prompts will appear here.";
      els.histList.appendChild(empty);
      return;
    }
    for (const m of userMsgs) {
      const item = document.createElement("button");
      item.type = "button";
      item.className = "hist-item";
      const text = document.createElement("div");
      text.className = "hi-text";
      text.textContent = m.text;
      const meta = document.createElement("div");
      meta.className = "hi-meta";
      meta.textContent = (m.mode || "create").toUpperCase() + " · " + new Date(m.createdAt).toLocaleString();
      item.appendChild(text);
      item.appendChild(meta);
      item.addEventListener("click", () => {
        els.composer.value = m.text;
        switchTab("chat");
        autosize();
        els.composer.focus();
      });
      els.histList.appendChild(item);
    }
  }

  // ── Settings ──────────────────────────────────────────────────────────
  function bindSettings() {
    const persist = (patch) => SEND({ type: "settings:set", patch });
    els.setPlatform.addEventListener("change", () => persist({ defaultPlatform: els.setPlatform.value }));
    els.setDensity.addEventListener("change", () => persist({ defaultDensity: els.setDensity.value }));
    els.setAutoLayout.addEventListener("change", () => persist({ preferAutoLayout: els.setAutoLayout.checked }));
    els.setStyleMatch.addEventListener("change", () => persist({ styleMatchByDefault: els.setStyleMatch.checked }));
    els.setReduceMotion.addEventListener("change", () => persist({ reduceMotion: els.setReduceMotion.checked }));
    els.setShare.addEventListener("change", () => persist({ shareWithWorkspace: els.setShare.checked }));
    els.setQuota.addEventListener("change", () => persist({ enableQuota: els.setQuota.checked }));

    // ── LLM provider settings: explicit Save so we don't fire a roundtrip
    // on every keystroke of the API key field.
    els.setLlmProvider.addEventListener("change", () => {
      reflectLlmRows();
      persist({ llmProvider: els.setLlmProvider.value });
    });
    els.setLlmSave.addEventListener("click", () => {
      const patch = {
        llmProvider: els.setLlmProvider.value,
        llmModel: (els.setLlmModel.value || "").trim() || undefined,
        llmTemperature: clamp01(parseFloat(els.setLlmTemp.value)),
      };
      // Only send the key if the user actually typed a new one (the displayed
      // value is masked by the sandbox after first save).
      const typed = (els.setLlmKey.value || "").trim();
      if (typed && !/^•+/.test(typed)) patch.llmApiKey = typed;
      persist(patch);
    });
    els.setLlmClearKey.addEventListener("click", () => {
      els.setLlmKey.value = "";
      persist({ llmApiKey: "" });
    });
  }
  function reflectLlmRows() {
    const isLocal = els.setLlmProvider.value === "local";
    [els.rowLlmKey, els.rowLlmModel, els.rowLlmTemp].forEach((row) => {
      if (!row) return;
      row.style.opacity = isLocal ? "0.5" : "1";
      row.style.pointerEvents = isLocal ? "none" : "auto";
    });
    if (els.setLlmSave) els.setLlmSave.disabled = isLocal;
    if (els.setLlmClearKey) els.setLlmClearKey.disabled = isLocal;
  }
  function clamp01(n) {
    if (Number.isNaN(n) || n == null) return 0.4;
    return Math.max(0, Math.min(1, n));
  }
  function renderSettings() {
    if (!state.settings || !state.account || !state.plan) return;
    els.setName.textContent      = state.account.userName || "—";
    els.setWorkspace.textContent = state.account.workspaceName || "—";
    els.setFile.textContent      = state.account.fileKey || state.account.pageName || "—";
    els.setPlan.textContent      = state.plan.label;
    els.setPlan.dataset.tier     = state.plan.tier;
    els.planBadge.textContent    = state.plan.label;
    els.planBadge.dataset.tier   = state.plan.tier;

    els.setPlatform.value     = state.settings.defaultPlatform;
    els.setDensity.value      = state.settings.defaultDensity;
    els.setAutoLayout.checked = state.settings.preferAutoLayout;
    els.setStyleMatch.checked = state.settings.styleMatchByDefault;
    els.setReduceMotion.checked = state.settings.reduceMotion;
    els.setShare.checked      = state.settings.shareWithWorkspace;
    els.setQuota.checked      = state.settings.enableQuota;

    // LLM provider section
    if (els.setLlmProvider) {
      els.setLlmProvider.value = state.settings.llmProvider || "local";
      els.setLlmKey.value      = state.settings.llmApiKey || "";
      els.setLlmKey.placeholder = state.settings.llmApiKey
        ? "Saved — leave blank to keep current"
        : (els.setLlmProvider.value === "claude" ? "sk-ant-…" : els.setLlmProvider.value === "openai" ? "sk-…" : "your key");
      els.setLlmModel.value    = state.settings.llmModel || "";
      els.setLlmTemp.value     = state.settings.llmTemperature != null ? state.settings.llmTemperature : 0.4;
      reflectLlmRows();
    }

    els.useMessages.textContent  = String(state.usage.messagesUsed || 0);
    els.useArtifacts.textContent = String(state.usage.artifactsCreated || 0);
    els.useVariants.textContent  = String(state.usage.variantsCreated || 0);

    const cap = state.plan.monthlyMessageQuota;
    if (state.settings.enableQuota && cap > 0) {
      els.usage.textContent = `${state.usage.messagesUsed} / ${cap} used this month`;
    } else {
      els.usage.textContent = `${state.usage.messagesUsed} used this month`;
    }
  }

  // ── Support ───────────────────────────────────────────────────────────
  function bindSupport() {
    els.supportTabs.addEventListener("click", (e) => {
      const t = e.target.closest(".support-tab");
      if (!t) return;
      state.supportKind = t.dataset.kind;
      $$('.support-tab').forEach((b) => b.classList.toggle("is-active", b.dataset.kind === state.supportKind));
    });
    els.ticketSubmit.addEventListener("click", () => {
      const subject = (els.ticketSubject.value || "").trim();
      const body = (els.ticketBody.value || "").trim();
      const email = (els.ticketEmail.value || "").trim();
      if (!subject || !body) {
        toast({ level: "warn", text: "Please fill in subject and details." });
        return;
      }
      SEND({ type: "support:submit", ticket: { kind: state.supportKind, subject, body, email: email || undefined } });
      els.ticketSubject.value = "";
      els.ticketBody.value = "";
      els.ticketEmail.value = "";
    });
  }

  // ── Toasts ────────────────────────────────────────────────────────────
  function toast({ level, text }) {
    const el = document.createElement("div");
    el.className = "toast";
    el.dataset.level = level || "info";
    el.textContent = text;
    els.toasts.appendChild(el);
    setTimeout(() => { el.style.opacity = "0"; el.style.transition = "opacity .25s"; }, 2400);
    setTimeout(() => { el.remove(); }, 2700);
  }

  // ── Inbound message handling ──────────────────────────────────────────
  window.onmessage = (e) => {
    const m = e.data && e.data.pluginMessage;
    if (!m || !m.type) return;
    switch (m.type) {
      case "boot":
        state.account = m.account;
        state.plan = m.plan;
        state.usage = m.usage;
        state.settings = m.settings;
        renderSettings();
        break;
      case "selection:update":
        state.selection = m.refs || [];
        renderContext();
        break;
      case "chat:append":
        // Avoid duplicates if replace lands first
        if (!state.history.find((x) => x.id === m.message.id)) {
          state.history.push(m.message);
          appendBubble(m.message);
          els.emptyState.hidden = true;
          scrollToBottom();
        }
        break;
      case "chat:replace":
        state.history = m.messages || [];
        renderMessages();
        break;
      case "chat:status":
        patchBubble(m.id, m.status, m.text);
        const msg = state.history.find((x) => x.id === m.id);
        if (msg) {
          msg.status = m.status;
          if (m.text != null) msg.text = m.text;
        }
        break;
      case "template:list":
        state.templates = m.templates;
        state.favorites = m.favorites || [];
        state.recents = m.recents || [];
        if (state.activeTab === "templates") renderTemplates();
        break;
      case "settings:state":
        state.settings = m.settings;
        state.account = m.account;
        state.plan = m.plan;
        state.usage = m.usage;
        renderSettings();
        break;
      case "toast":
        toast({ level: m.level, text: m.text });
        break;
      case "artifact:created":
        // Already reflected in chat status; kept as a hook for future analytics.
        break;
      case "history:list":
        state.history = m.messages || [];
        renderHistory();
        break;
    }
  };

  // ── Utilities ─────────────────────────────────────────────────────────
  function uniq(arr) { return Array.from(new Set(arr)); }
  function initials(s) {
    return (s || "").split(/\s+/).map((x) => x.charAt(0).toUpperCase()).slice(0, 2).join("") || "U";
  }
  function escapeHtml(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[c]));
  }
})();
