(() => {
  const PROMPT_ATTR = "data-prompt-nav-id";
  let storageKey = `prompt-nav-ui-${location.pathname}`;

  let prompts = [];
  let promptMeta = {};
  let collapsed = new Set();
  let panelVisible = true;
  let panelPos = { top: 100, right: 20, left: null };
  let panelSize = { width: 300, height: null };
  let theme = "auto";
  let dockSide = "right";
  let groupMode = "topic";
  let hideOnEmpty = false;
  let searchQuery = "";
  let globalQuery = "";
  let notes = [];
  let todos = [];
  let activeTab = "prompts";
  let editingNoteId = null;
  let compactMode = false;
  let fontScale = 1;
  let themePreset = "indigo";
  let accentColor = "";
  let showJump = false;
  let showSettings = false;
  let chats = [];
  let storageArea = "local";
  const settingsKey = "prompt-nav-settings";
  let shadowRoot, host, panel;
  let observer;
  let resizeObserver;
  let lastPath = location.pathname;

  /* ---------- utils ---------- */
  const throttle = (fn, delay) => {
    let t;
    return (...args) => {
      clearTimeout(t);
      t = setTimeout(() => fn(...args), delay);
    };
  };

  const waitForChat = () =>
    new Promise((res) => {
      const i = setInterval(() => {
        const m = document.querySelector('[data-message-author-role="user"]');
        if (m) {
          clearInterval(i);
          res(m.parentElement);
        }
      }, 500);
    });

  const semanticSection = (t) => {
    t = t.toLowerCase();
    if (/code|cpp|js|react|algorithm/.test(t)) return "Coding";
    if (/ui|ux|design|layout/.test(t)) return "Design";
    if (/bug|error|fix|issue/.test(t)) return "Debug";
    if (/explain|what|how/.test(t)) return "Explain";
    return "General";
  };

  const formatTime = (ts) =>
    new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  const formatDate = (ts) => new Date(ts).toLocaleDateString();

  const sanitizeFileName = (name) => name.replace(/[\\/:*?"<>|]/g, "-");

  const escapeHTML = (str) =>
    str.replace(/[&<>"']/g, (ch) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch])
    );

  const highlightText = (text, query) => {
    if (!query) return escapeHTML(text);
    const safe = escapeHTML(text);
    const escapedQuery = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(escapedQuery, "gi");
    return safe.replace(regex, (m) => `<span class="hl">${m}</span>`);
  };

  const presetAccent = (preset) =>
    ({
      indigo: "#6366f1",
      emerald: "#10b981",
      rose: "#f43f5e",
      amber: "#f59e0b",
      slate: "#64748b"
    }[preset] || "#6366f1");

  const getStore = () => chrome.storage[storageArea];

  const saveSettings = () => {
    chrome.storage.local.set({
      [settingsKey]: {
        storageArea,
        themePreset,
        accentColor,
        compactMode,
        fontScale
      }
    });
  };

  const restoreSettings = () =>
    new Promise((resolve) => {
      chrome.storage.local.get(settingsKey, (r) => {
        const s = r[settingsKey] || {};
        storageArea = s.storageArea || storageArea;
        themePreset = s.themePreset || themePreset;
        accentColor = s.accentColor || accentColor;
        compactMode = s.compactMode ?? compactMode;
        fontScale = s.fontScale || fontScale;
        resolve();
      });
    });

  const saveChats = () => {
    getStore().set({ "prompt-nav-chats": chats });
  };

  const restoreChats = () =>
    new Promise((resolve) => {
      getStore().get("prompt-nav-chats", (r) => {
        chats = r["prompt-nav-chats"] || chats;
        resolve();
      });
    });

  const recordChat = () => {
    const path = location.pathname;
    const existing = chats.find((c) => c.path === path);
    const title = document.title || "Chat";
    if (existing) {
      existing.ts = Date.now();
      existing.title = title;
    } else {
      chats.unshift({ path, title, ts: Date.now() });
    }
    chats = chats
      .sort((a, b) => (b.ts || 0) - (a.ts || 0))
      .slice(0, 20);
    saveChats();
  };

  /* ---------- UI ---------- */
  function createUI() {
    if (host) return;
    host = document.createElement("div");
    host.style.position = "fixed";
    host.style.top = panelPos.top + "px";
    host.style.right = panelPos.right + "px";
    host.style.zIndex = "999999";

    shadowRoot = host.attachShadow({ mode: "open" });

    shadowRoot.innerHTML = `
      <style>
        :root {
          --radius: 16px;
          --blur: blur(18px);
          --accent: #6366f1;
          --font-scale: 1;
        }

        .panel {
          width: 300px;
          min-width: 240px;
          min-height: 220px;
          max-height: 70vh;
          backdrop-filter: var(--blur);
          background: var(--bg);
          border: 1px solid var(--border);
          border-radius: 14px;
          box-shadow: 0 12px 30px rgba(0,0,0,.18);
          color: var(--text);
          font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI";
          font-size: calc(12px * var(--font-scale));
          overflow: hidden;
          display: flex;
          flex-direction: column;
          position: relative;
          transition: all .25s ease;
        }

        .panel.compact header,
        .panel.compact .actions,
        .panel.compact .tabs,
        .panel.compact .editor {
          padding-left: 8px;
          padding-right: 8px;
        }

        .panel.compact .item,
        .panel.compact .note-item,
        .panel.compact .todo-item {
          padding: 6px 8px;
        }

        header {
          padding: 10px 12px;
          font-weight: 600;
          display: flex;
          justify-content: space-between;
          align-items: center;
          cursor: move;
          border-bottom: 1px solid var(--border);
        }

        header span {
          font-size: 0.85em;
          letter-spacing: .3px;
          text-transform: uppercase;
          color: var(--muted);
        }

        header button {
          background: none;
          border: none;
          color: var(--muted);
          cursor: pointer;
          font-size: 1em;
        }

        .actions {
          display: flex;
          gap: 6px;
          padding: 8px 10px 6px;
          border-bottom: 1px solid var(--border);
          flex-wrap: wrap;
        }

        .actions button {
          background: rgba(255,255,255,.04);
          border: 1px solid var(--border);
          color: var(--muted);
          cursor: pointer;
          font-size: 0.8em;
          padding: 4px 6px;
          border-radius: 8px;
        }

        .actions button.active {
          border-color: var(--accent);
          color: var(--accent);
        }

        .tabs {
          display: flex;
          gap: 6px;
          padding: 6px 10px 4px;
          border-bottom: 1px solid var(--border);
          flex-wrap: wrap;
        }

        .tab {
          background: rgba(255,255,255,.04);
          border: 1px solid var(--border);
          color: var(--muted);
          cursor: pointer;
          font-size: 0.8em;
          padding: 4px 8px;
          border-radius: 8px;
          text-transform: uppercase;
          letter-spacing: .3px;
        }

        .tab.active {
          border-color: var(--accent);
          color: var(--accent);
        }

        .search {
          margin: 8px 10px 2px;
          padding: 6px 8px;
          border-radius: 8px;
          border: 1px solid var(--border);
          background: rgba(0,0,0,.12);
          color: var(--text);
          font-size: 0.9em;
        }

        .view {
          display: flex;
          flex-direction: column;
          min-height: 0;
          flex: 1;
        }

        .view.hidden {
          display: none;
        }

        .editor {
          padding: 8px 10px 0;
          display: flex;
          flex-direction: column;
          gap: 6px;
        }

        .editor textarea {
          min-height: 70px;
          max-height: 140px;
          resize: vertical;
          padding: 8px;
          border-radius: 8px;
          border: 1px solid var(--border);
          background: rgba(0,0,0,.12);
          color: var(--text);
          font-size: 0.9em;
          font-family: inherit;
        }

        .row {
          display: flex;
          gap: 6px;
          align-items: center;
        }

        .row input {
          flex: 1;w
          padding: 6px 8px;
          border-radius: 8px;
          border: 1px solid var(--border);
          background: rgba(0,0,0,.12);
          color: var(--text);
          font-size: 0.9em;
        }

        .row button {
          background: rgba(255,255,255,.04);
          border: 1px solid var(--border);
          color: var(--muted);
          cursor: pointer;
          font-size: 0.8em;
          padding: 6px 10px;
          border-radius: 8px;
          white-space: nowrap;
        }

        .progress {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 0.8em;
          color: var(--muted);
        }

        .progress-track {
          position: relative;
          flex: 1;
          height: 6px;
          border-radius: 999px;
          background: rgba(255,255,255,.06);
          overflow: hidden;
        }

        .progress-bar {
          height: 100%;
          background: var(--accent);
          width: 0%;
        }

        ul {
          list-style: none;
          padding: 8px;
          margin: 0;
          overflow-y: auto;
          flex: 1;
        }

        ul::-webkit-scrollbar {
          width: 8px;
        }

        ul::-webkit-scrollbar-thumb {
          background: rgba(255,255,255,.12);
          border-radius: 8px;
        }

        .section {
          font-size: 0.75em;
          text-transform: uppercase;
          letter-spacing: .6px;
          color: var(--muted);
          padding: 8px 10px 4px;
        }

        .item {
          padding: 8px 10px;
          margin-bottom: 6px;
          border-radius: 10px;
          background: rgba(255,255,255,.03);
          font-size: 0.9em;
          cursor: pointer;
          transition: transform .15s ease, background .15s ease;
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .item:hover {
          background: rgba(255,255,255,.08);
          transform: translateY(-1px);
        }

        .item.pinned {
          border: 1px solid var(--accent);
        }

        .text {
          flex: 1;
          line-height: 1.3;
        }

        .time {
          font-size: 0.75em;
          color: var(--muted);
          white-space: nowrap;
        }

        .pin {
          background: none;
          border: none;
          color: var(--muted);
          cursor: pointer;
          font-size: 0.85em;
        }

        .pin.active {
          color: var(--accent);
        }

        .note-item,
        .todo-item {
          padding: 8px 10px;
          margin-bottom: 6px;
          border-radius: 10px;
          background: rgba(255,255,255,.03);
          font-size: 0.9em;
          display: flex;
          gap: 8px;
          align-items: flex-start;
        }

        .note-body {
          flex: 1;
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .note-title {
          font-weight: 600;
        }

        .note-meta {
          font-size: 0.75em;
          color: var(--muted);
        }

        .note-actions,
        .todo-actions {
          display: flex;
          gap: 4px;
        }

        .note-actions button,
        .todo-actions button {
          background: none;
          border: none;
          color: var(--muted);
          cursor: pointer;
          font-size: 0.8em;
        }

        .settings {
          display: none;
          padding: 8px 10px 6px;
          border-bottom: 1px solid var(--border);
          gap: 6px;
          flex-wrap: wrap;
        }

        .settings.visible {
          display: flex;
        }

        .settings select,
        .settings input[type="color"] {
          background: rgba(255,255,255,.04);
          border: 1px solid var(--border);
          color: var(--text);
          font-size: 0.8em;
          padding: 4px 6px;
          border-radius: 8px;
        }

        .analytics {
          padding: 6px 10px 0;
          font-size: 0.8em;
          color: var(--muted);
          display: flex;
          gap: 8px;
          flex-wrap: wrap;
        }

        .jump-list {
          padding: 4px 10px 0;
          display: flex;
          flex-direction: column;
          gap: 6px;
        }

        .jump-item {
          padding: 6px 8px;
          border-radius: 8px;
          background: rgba(255,255,255,.03);
          cursor: pointer;
          font-size: 0.85em;
        }

        .jump-item:hover {
          background: rgba(255,255,255,.08);
        }

        .hl {
          background: rgba(99,102,241,.35);
          color: inherit;
          border-radius: 4px;
          padding: 0 2px;
        }

        .todo-text {
          flex: 1;
          line-height: 1.3;
        }

        .todo-done .todo-text {
          text-decoration: line-through;
          color: var(--muted);
        }

        .resize-handle {
          position: absolute;
          width: 14px;
          height: 14px;
          background: transparent;
          border: 2px solid rgba(255,255,255,.12);
          border-radius: 6px;
          z-index: 2;
        }

        .resize-handle.tl {
          left: -6px;
          top: -6px;
          cursor: nwse-resize;
        }

        .resize-handle.tr {
          right: -6px;
          top: -6px;
          cursor: nesw-resize;
        }

        .resize-handle.bl {
          left: -6px;
          bottom: -6px;
          cursor: nesw-resize;
        }

        .resize-handle.br {
          right: -6px;
          bottom: -6px;
          cursor: nwse-resize;
        }

        .hidden {
          display: none;
        }
      </style>

      <div class="panel">
        <header>
          <span>Prompt Navigator</span>
          <button id="hide">—</button>
        </header>
        <div class="actions">
          <button id="theme">Theme</button>
          <button id="dock">Dock</button>
          <button id="group">Group</button>
          <button id="collapse">Collapse</button>
          <button id="expand">Expand</button>
          <button id="export-json">JSON</button>
          <button id="export-csv">CSV</button>
          <button id="export-md">MD</button>
          <button id="export-pdf">PDF</button>
          <button id="jump">Jump</button>
          <button id="settings">Settings</button>
          <button id="hide-empty">Hide Empty</button>
        </div>
        <div class="settings" id="settings-panel">
          <button id="compact">Compact</button>
          <button id="font-down">A-</button>
          <button id="font-up">A+</button>
          <select id="preset">
            <option value="indigo">Indigo</option>
            <option value="emerald">Emerald</option>
            <option value="rose">Rose</option>
            <option value="amber">Amber</option>
            <option value="slate">Slate</option>
          </select>
          <input id="accent" type="color" />
          <button id="sync">Sync</button>
          <button id="backup">Backup</button>
          <button id="restore">Restore</button>
        </div>
        <div class="tabs">
          <button id="tab-prompts" class="tab active">Prompts</button>
          <button id="tab-notes" class="tab">Notes</button>
          <button id="tab-todos" class="tab">Todo</button>
          <button id="tab-pinned" class="tab">Pinned</button>
          <button id="tab-all" class="tab">All</button>
          <button id="tab-chats" class="tab">Chats</button>
        </div>
        <div class="view prompts-view">
          <input class="search" id="search" placeholder="Search prompts..." />
          <div class="analytics" id="prompt-analytics"></div>
          <div class="jump-list" id="jump-list"></div>
          <ul id="prompt-list"></ul>
        </div>
        <div class="view notes-view hidden">
          <div class="editor">
            <textarea id="note-input" placeholder="Write a note..."></textarea>
            <div class="row">
              <input id="note-title" placeholder="Title (optional)" />
              <button id="add-note">Add Note</button>
            </div>
          </div>
          <ul id="notes-list"></ul>
        </div>
        <div class="view todos-view hidden">
          <div class="editor">
            <div class="row">
              <input id="todo-input" placeholder="New task..." />
              <button id="add-todo">Add</button>
            </div>
            <div class="progress">
              <div class="progress-track">
                <div class="progress-bar" id="todo-progress"></div>
              </div>
              <span id="todo-stats"></span>
            </div>
          </div>
          <ul id="todo-list"></ul>
        </div>
        <div class="view pinned-view hidden">
          <ul id="pinned-list"></ul>
        </div>
        <div class="view all-view hidden">
          <input class="search" id="global-search" placeholder="Search everything..." />
          <ul id="all-list"></ul>
        </div>
        <div class="view chats-view hidden">
          <ul id="chats-list"></ul>
        </div>
        <div class="resize-handle tl" data-x="left" data-y="top"></div>
        <div class="resize-handle tr" data-x="right" data-y="top"></div>
        <div class="resize-handle bl" data-x="left" data-y="bottom"></div>
        <div class="resize-handle br" data-x="right" data-y="bottom"></div>
      </div>
    `;

    panel = shadowRoot.querySelector(".panel");
    applyPanelSize();
    document.body.appendChild(host);

    const header = shadowRoot.querySelector("header");
    makeDraggable(host, header);
    applyTheme();
    applyDock();
    setupResizeObserver();
    setupResizeHandles();

    const groupBtn = shadowRoot.getElementById("group");
    if (groupBtn) groupBtn.textContent = `Group: ${groupMode}`;
    const themeBtn = shadowRoot.getElementById("theme");
    if (themeBtn) themeBtn.textContent = `Theme: ${theme}`;
    const hideBtn = shadowRoot.getElementById("hide-empty");
    if (hideBtn) hideBtn.classList.toggle("active", hideOnEmpty);
    const compactBtn = shadowRoot.getElementById("compact");
    if (compactBtn) compactBtn.classList.toggle("active", compactMode);
    panel.classList.toggle("compact", compactMode);
    panel.style.setProperty("--font-scale", fontScale);
    const presetSelect = shadowRoot.getElementById("preset");
    if (presetSelect) presetSelect.value = themePreset;
    const accentInput = shadowRoot.getElementById("accent");
    if (accentInput) accentInput.value = accentColor || presetAccent(themePreset);
    const settingsPanel = shadowRoot.getElementById("settings-panel");
    if (settingsPanel) settingsPanel.classList.toggle("visible", showSettings);
    const jumpBtn = shadowRoot.getElementById("jump");
    if (jumpBtn) jumpBtn.classList.toggle("active", showJump);
    const syncBtn = shadowRoot.getElementById("sync");
    if (syncBtn) syncBtn.classList.toggle("active", storageArea === "sync");

    shadowRoot.getElementById("hide").onclick = () => togglePanelVisibility();
    shadowRoot.getElementById("theme").onclick = () => cycleTheme();
    shadowRoot.getElementById("dock").onclick = () => toggleDock();
    shadowRoot.getElementById("group").onclick = () => toggleGroupMode();
    shadowRoot.getElementById("collapse").onclick = () => collapseAll();
    shadowRoot.getElementById("expand").onclick = () => expandAll();
    shadowRoot.getElementById("export-json").onclick = () => exportPrompts("json");
    shadowRoot.getElementById("export-csv").onclick = () => exportPrompts("csv");
    shadowRoot.getElementById("export-md").onclick = () => exportSummary("md");
    shadowRoot.getElementById("export-pdf").onclick = () => exportSummary("pdf");
    shadowRoot.getElementById("jump").onclick = () => toggleJump();
    shadowRoot.getElementById("settings").onclick = () => toggleSettings();
    shadowRoot.getElementById("hide-empty").onclick = () => toggleHideEmpty();

    shadowRoot.getElementById("tab-prompts").onclick = () =>
      setActiveTab("prompts");
    shadowRoot.getElementById("tab-notes").onclick = () =>
      setActiveTab("notes");
    shadowRoot.getElementById("tab-todos").onclick = () =>
      setActiveTab("todos");
    shadowRoot.getElementById("tab-pinned").onclick = () =>
      setActiveTab("pinned");
    shadowRoot.getElementById("tab-all").onclick = () => setActiveTab("all");
    shadowRoot.getElementById("tab-chats").onclick = () =>
      setActiveTab("chats");

    shadowRoot.getElementById("add-note").onclick = () => upsertNote();
    shadowRoot.getElementById("add-todo").onclick = () => addTodo();

    shadowRoot.getElementById("compact").onclick = () => toggleCompact();
    shadowRoot.getElementById("font-down").onclick = () => adjustFont(-0.1);
    shadowRoot.getElementById("font-up").onclick = () => adjustFont(0.1);
    shadowRoot.getElementById("preset").onchange = (e) =>
      setThemePreset(e.target.value);
    shadowRoot.getElementById("accent").oninput = (e) =>
      setAccentColor(e.target.value);
    shadowRoot.getElementById("sync").onclick = () => toggleSync();
    shadowRoot.getElementById("backup").onclick = () => exportBackup();
    shadowRoot.getElementById("restore").onclick = () => importBackup();

    const searchInput = shadowRoot.getElementById("search");
    searchInput.value = searchQuery;
    searchInput.oninput = (e) => {
      searchQuery = e.target.value;
      renderPrompts();
    };

    const globalSearch = shadowRoot.getElementById("global-search");
    globalSearch.value = globalQuery;
    globalSearch.oninput = (e) => {
      globalQuery = e.target.value;
      renderAll();
    };

    render();
  }

  function togglePanelVisibility() {
    if (!panel) return;
    panelVisible = !panelVisible;
    updateVisibility();
    save();
  }

  function bindShortcuts() {
    document.addEventListener("keydown", (e) => {
      if (!e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.repeat) return;

      const target = e.target;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.code === "Quote" || e.key === "'") {
        e.preventDefault();
        togglePanelVisibility();
        return;
      }

      if (e.key === "/") {
        e.preventDefault();
        setActiveTab("prompts");
        shadowRoot.getElementById("search")?.focus();
        return;
      }

      if (e.key.toLowerCase() === "n") {
        e.preventDefault();
        setActiveTab("notes");
        shadowRoot.getElementById("note-input")?.focus();
        return;
      }

      if (e.key.toLowerCase() === "t") {
        e.preventDefault();
        setActiveTab("todos");
        shadowRoot.getElementById("todo-input")?.focus();
      }
    });
  }

  function makeDraggable(el, handle) {
    if (!handle) return;
    let x = 0, y = 0, mx = 0, my = 0;
    handle.onmousedown = (e) => {
      if (e.target && e.target.tagName === "BUTTON") return;
      mx = e.clientX;
      my = e.clientY;
      document.onmousemove = (ev) => {
        x = mx - ev.clientX;
        y = my - ev.clientY;
        mx = ev.clientX;
        my = ev.clientY;
        el.style.top = el.offsetTop - y + "px";
        el.style.left = el.offsetLeft - x + "px";
        el.style.right = "auto";
      };
      document.onmouseup = () => {
        panelPos = { top: el.offsetTop, left: el.offsetLeft, right: null };
        dockSide = "left";
        save();
        document.onmousemove = null;
      };
    };
  }

  function applyPanelSize() {
    if (!panel || !panelSize) return;
    if (panelSize.width) panel.style.width = panelSize.width + "px";
    if (panelSize.height) panel.style.height = panelSize.height + "px";
  }

  function setupResizeObserver() {
    if (!panel || resizeObserver) return;
    resizeObserver = new ResizeObserver(
      throttle(() => {
        panelSize = {
          width: panel.offsetWidth,
          height: panel.offsetHeight
        };
        save();
      }, 500)
    );
    resizeObserver.observe(panel);
  }

  function setupResizeHandles() {
    if (!panel) return;
    const handles = shadowRoot.querySelectorAll(".resize-handle");
    handles.forEach((h) =>
      h.addEventListener("mousedown", (e) => startResize(e, h))
    );
  }

  function startResize(e, handle) {
    e.preventDefault();
    e.stopPropagation();

    const rect = panel.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const startWidth = rect.width;
    const startHeight = rect.height;
    const startLeft = rect.left;
    const startTop = rect.top;
    const startRight = window.innerWidth - (rect.left + rect.width);
    const xDir = handle.dataset.x;
    const yDir = handle.dataset.y;

    const onMove = (ev) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;

      let width = startWidth;
      let height = startHeight;
      let top = startTop;
      let left = startLeft;

      if (xDir === "right") {
        width = Math.max(240, startWidth + dx);
      } else if (xDir === "left") {
        width = Math.max(240, startWidth - dx);
        left = startLeft + dx;
      }

      if (yDir === "bottom") {
        height = Math.max(220, startHeight + dy);
      } else if (yDir === "top") {
        height = Math.max(220, startHeight - dy);
        top = startTop + dy;
      }

      panel.style.width = width + "px";
      panel.style.height = height + "px";
      host.style.top = top + "px";
      panelPos.top = top;

      if (xDir === "left") {
        host.style.left = left + "px";
        host.style.right = "auto";
        dockSide = "left";
        panelPos.left = left;
        panelPos.right = null;
      } else if (xDir === "right") {
        host.style.right = startRight + "px";
        host.style.left = "auto";
        dockSide = "right";
        panelPos.right = startRight;
        panelPos.left = null;
      }

      panelSize = { width, height };
    };

    const onUp = () => {
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
      save();
    };

    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
  }

  /* ---------- prompts ---------- */
  const collect = throttle(() => {
    document.querySelectorAll('[data-message-author-role="user"]').forEach((m) => {
      if (m.hasAttribute(PROMPT_ATTR)) return;
      const id = crypto.randomUUID();
      m.setAttribute(PROMPT_ATTR, id);
      if (!promptMeta[id]) {
        promptMeta[id] = { ts: Date.now(), pinned: false };
      }
      prompts.push({
        text: m.textContent.trim(),
        section: semanticSection(m.textContent),
        el: m,
        id
      });
    });
    render();
    save();
  }, 600);

  function render() {
    setActiveTab(activeTab, true);
    renderPrompts();
    renderNotes();
    renderTodos();
    renderPinned();
    renderAll();
    renderChats();
    updateVisibility();
  }

  function renderPrompts() {
    const ul = shadowRoot.getElementById("prompt-list");
    if (!ul) return;
    ul.innerHTML = "";
    const filtered = prompts.filter((p) =>
      p.text.toLowerCase().includes(searchQuery.toLowerCase())
    );

    updatePromptAnalytics();
    updateJumpList();

    const groups = buildGroups(filtered);

    groups.forEach((group) => {
      const s = document.createElement("li");
      s.className = "section";
      s.textContent = group.label;
      s.onclick = () => toggle(group.key);
      ul.appendChild(s);

      if (collapsed.has(group.key)) return;

      group.items.forEach((p) => {
        const meta = promptMeta[p.id] || { ts: Date.now(), pinned: false };

        const li = document.createElement("li");
        li.className = "item" + (meta.pinned ? " pinned" : "");
        li.title = p.text;

        const text = document.createElement("div");
        text.className = "text";
        text.innerHTML = highlightText(p.text.slice(0, 80), searchQuery);

        const time = document.createElement("div");
        time.className = "time";
        time.textContent = formatTime(meta.ts);

        const pin = document.createElement("button");
        pin.className = "pin" + (meta.pinned ? " active" : "");
        pin.textContent = "★";
        pin.title = "Pin";
        pin.onclick = (e) => {
          e.stopPropagation();
          promptMeta[p.id] = { ...meta, pinned: !meta.pinned };
          save();
          renderPrompts();
          renderPinned();
          renderAll();
        };

        li.onclick = async () => {
          p.el.scrollIntoView({ behavior: "smooth", block: "center" });
          try {
            await navigator.clipboard.writeText(p.text);
          } catch {
            const ta = document.createElement("textarea");
            ta.value = p.text;
            document.body.appendChild(ta);
            ta.select();
            document.execCommand("copy");
            ta.remove();
          }
        };

        li.appendChild(text);
        li.appendChild(time);
        li.appendChild(pin);
        ul.appendChild(li);
      });
    });
  }

  function renderPinned() {
    const list = shadowRoot.getElementById("pinned-list");
    if (!list) return;
    list.innerHTML = "";

    const pinned = prompts.filter((p) => promptMeta[p.id]?.pinned);

    pinned.forEach((p) => {
      const meta = promptMeta[p.id] || { ts: Date.now(), pinned: false };
      const li = document.createElement("li");
      li.className = "item pinned";
      li.title = p.text;

      const text = document.createElement("div");
      text.className = "text";
      text.innerHTML = highlightText(p.text.slice(0, 100), "");

      const time = document.createElement("div");
      time.className = "time";
      time.textContent = formatTime(meta.ts);

      li.onclick = () =>
        p.el.scrollIntoView({ behavior: "smooth", block: "center" });

      li.appendChild(text);
      li.appendChild(time);
      list.appendChild(li);
    });
  }

  function renderAll() {
    const list = shadowRoot.getElementById("all-list");
    if (!list) return;
    list.innerHTML = "";

    const q = globalQuery.toLowerCase();
    const results = [];

    prompts.forEach((p) => {
      if (!q || p.text.toLowerCase().includes(q)) {
        results.push({ type: "Prompt", text: p.text, ts: promptMeta[p.id]?.ts, el: p.el });
      }
    });

    notes.forEach((n) => {
      if (!q || `${n.title} ${n.text}`.toLowerCase().includes(q)) {
        results.push({ type: "Note", text: n.text, ts: n.ts });
      }
    });

    todos.forEach((t) => {
      if (!q || t.text.toLowerCase().includes(q)) {
        results.push({ type: t.done ? "Todo ✓" : "Todo", text: t.text, ts: t.ts });
      }
    });

    results
      .sort((a, b) => (b.ts || 0) - (a.ts || 0))
      .forEach((r) => {
        const li = document.createElement("li");
        li.className = "item";

        const text = document.createElement("div");
        text.className = "text";
        text.innerHTML = `<strong>${r.type}:</strong> ${highlightText(
          r.text.slice(0, 120),
          globalQuery
        )}`;

        const time = document.createElement("div");
        time.className = "time";
        time.textContent = r.ts ? formatTime(r.ts) : "";

        if (r.el) {
          li.onclick = () =>
            r.el.scrollIntoView({ behavior: "smooth", block: "center" });
        }

        li.appendChild(text);
        li.appendChild(time);
        list.appendChild(li);
      });
  }

  function renderChats() {
    const list = shadowRoot.getElementById("chats-list");
    if (!list) return;
    list.innerHTML = "";

    chats
      .sort((a, b) => (b.ts || 0) - (a.ts || 0))
      .forEach((chat) => {
        const li = document.createElement("li");
        li.className = "item";

        const text = document.createElement("div");
        text.className = "text";
        text.textContent = chat.title || chat.path;

        const time = document.createElement("div");
        time.className = "time";
        time.textContent = formatDate(chat.ts);

        li.onclick = () => {
          window.location.href = `${location.origin}${chat.path}`;
        };

        li.appendChild(text);
        li.appendChild(time);
        list.appendChild(li);
      });
  }

  function updatePromptAnalytics() {
    const node = shadowRoot.getElementById("prompt-analytics");
    if (!node) return;
    if (!prompts.length) {
      node.textContent = "";
      return;
    }

    const sorted = [...prompts].sort((a, b) => {
      const ta = promptMeta[a.id]?.ts || 0;
      const tb = promptMeta[b.id]?.ts || 0;
      return ta - tb;
    });

    let gapTotal = 0;
    let gapCount = 0;
    for (let i = 1; i < sorted.length; i++) {
      const prev = promptMeta[sorted[i - 1].id]?.ts;
      const curr = promptMeta[sorted[i].id]?.ts;
      if (prev && curr) {
        gapTotal += curr - prev;
        gapCount += 1;
      }
    }

    const avgGapMin = gapCount ? Math.round(gapTotal / gapCount / 60000) : 0;

    const days = new Set(
      sorted.map((p) => new Date(promptMeta[p.id]?.ts || Date.now()).toDateString())
    );

    const dayList = Array.from(days).map((d) => new Date(d)).sort((a, b) => a - b);
    let streak = 0;
    let currentStreak = 0;
    for (let i = 0; i < dayList.length; i++) {
      if (i === 0) {
        currentStreak = 1;
      } else {
        const diff = (dayList[i] - dayList[i - 1]) / 86400000;
        currentStreak = diff === 1 ? currentStreak + 1 : 1;
      }
      streak = Math.max(streak, currentStreak);
    }

    node.textContent = `Prompts: ${prompts.length} · Avg gap: ${avgGapMin}m · Streak: ${streak}d`;
  }

  function updateJumpList() {
    const container = shadowRoot.getElementById("jump-list");
    if (!container) return;
    container.innerHTML = "";
    if (!showJump) return;

    const latest = [...prompts]
      .sort((a, b) => (promptMeta[b.id]?.ts || 0) - (promptMeta[a.id]?.ts || 0))
      .slice(0, 5);

    latest.forEach((p) => {
      const item = document.createElement("div");
      item.className = "jump-item";
      item.innerHTML = highlightText(p.text.slice(0, 60), searchQuery);
      item.onclick = () =>
        p.el.scrollIntoView({ behavior: "smooth", block: "center" });
      container.appendChild(item);
    });
  }

  function renderNotes() {
    const list = shadowRoot.getElementById("notes-list");
    if (!list) return;
    list.innerHTML = "";

    const sorted = [...notes].sort((a, b) => (b.ts || 0) - (a.ts || 0));

    sorted.forEach((note) => {
      const li = document.createElement("li");
      li.className = "note-item";

      const body = document.createElement("div");
      body.className = "note-body";

      if (note.title) {
        const title = document.createElement("div");
        title.className = "note-title";
        title.textContent = note.title;
        body.appendChild(title);
      }

      const text = document.createElement("div");
      text.textContent = note.text;
      body.appendChild(text);

      const meta = document.createElement("div");
      meta.className = "note-meta";
      meta.textContent = formatTime(note.ts);
      body.appendChild(meta);

      const actions = document.createElement("div");
      actions.className = "note-actions";

      const edit = document.createElement("button");
      edit.textContent = "Edit";
      edit.onclick = () => startEditNote(note.id);

      const del = document.createElement("button");
      del.textContent = "Delete";
      del.onclick = () => removeNote(note.id);

      actions.appendChild(edit);
      actions.appendChild(del);

      li.appendChild(body);
      li.appendChild(actions);
      list.appendChild(li);
    });
  }

  function renderTodos() {
    const list = shadowRoot.getElementById("todo-list");
    if (!list) return;
    list.innerHTML = "";

    const sorted = [...todos].sort((a, b) => {
      if (a.done !== b.done) return a.done ? 1 : -1;
      return (b.ts || 0) - (a.ts || 0);
    });

    sorted.forEach((todo) => {
      const li = document.createElement("li");
      li.className = "todo-item" + (todo.done ? " todo-done" : "");

      const check = document.createElement("input");
      check.type = "checkbox";
      check.checked = todo.done;
      check.onchange = () => toggleTodo(todo.id);

      const text = document.createElement("div");
      text.className = "todo-text";
      text.textContent = todo.text;

      const actions = document.createElement("div");
      actions.className = "todo-actions";

      const del = document.createElement("button");
      del.textContent = "Delete";
      del.onclick = () => removeTodo(todo.id);

      actions.appendChild(del);

      li.appendChild(check);
      li.appendChild(text);
      li.appendChild(actions);
      list.appendChild(li);
    });

    updateTodoStats();
  }

  function setActiveTab(tab, skipSave = false) {
    activeTab = tab;
    const promptsView = shadowRoot.querySelector(".prompts-view");
    const notesView = shadowRoot.querySelector(".notes-view");
    const todosView = shadowRoot.querySelector(".todos-view");
    const pinnedView = shadowRoot.querySelector(".pinned-view");
    const allView = shadowRoot.querySelector(".all-view");
    const chatsView = shadowRoot.querySelector(".chats-view");

    promptsView?.classList.toggle("hidden", tab !== "prompts");
    notesView?.classList.toggle("hidden", tab !== "notes");
    todosView?.classList.toggle("hidden", tab !== "todos");
    pinnedView?.classList.toggle("hidden", tab !== "pinned");
    allView?.classList.toggle("hidden", tab !== "all");
    chatsView?.classList.toggle("hidden", tab !== "chats");

    shadowRoot.getElementById("tab-prompts")?.classList.toggle(
      "active",
      tab === "prompts"
    );
    shadowRoot.getElementById("tab-notes")?.classList.toggle(
      "active",
      tab === "notes"
    );
    shadowRoot.getElementById("tab-todos")?.classList.toggle(
      "active",
      tab === "todos"
    );
    shadowRoot.getElementById("tab-pinned")?.classList.toggle(
      "active",
      tab === "pinned"
    );
    shadowRoot.getElementById("tab-all")?.classList.toggle(
      "active",
      tab === "all"
    );
    shadowRoot.getElementById("tab-chats")?.classList.toggle(
      "active",
      tab === "chats"
    );

    if (!skipSave) save();
  }

  function upsertNote() {
    const input = shadowRoot.getElementById("note-input");
    const titleInput = shadowRoot.getElementById("note-title");
    const text = input?.value.trim();
    const title = titleInput?.value.trim();
    if (!text) return;

    if (editingNoteId) {
      notes = notes.map((n) =>
        n.id === editingNoteId
          ? { ...n, text, title: title || n.title, ts: Date.now() }
          : n
      );
    } else {
      notes.push({
        id: crypto.randomUUID(),
        title: title || "",
        text,
        ts: Date.now()
      });
    }

    editingNoteId = null;
    if (input) input.value = "";
    if (titleInput) titleInput.value = "";
    shadowRoot.getElementById("add-note").textContent = "Add Note";
    save();
    renderNotes();
    renderAll();
    updateVisibility();
  }

  function startEditNote(id) {
    const note = notes.find((n) => n.id === id);
    if (!note) return;
    const input = shadowRoot.getElementById("note-input");
    const titleInput = shadowRoot.getElementById("note-title");
    if (input) input.value = note.text;
    if (titleInput) titleInput.value = note.title || "";
    editingNoteId = id;
    shadowRoot.getElementById("add-note").textContent = "Save";
    setActiveTab("notes");
  }

  function removeNote(id) {
    notes = notes.filter((n) => n.id !== id);
    if (editingNoteId === id) editingNoteId = null;
    shadowRoot.getElementById("add-note").textContent = "Add Note";
    save();
    renderNotes();
    renderAll();
    updateVisibility();
  }

  function addTodo() {
    const input = shadowRoot.getElementById("todo-input");
    const text = input?.value.trim();
    if (!text) return;
    todos.push({ id: crypto.randomUUID(), text, done: false, ts: Date.now() });
    if (input) input.value = "";
    save();
    renderTodos();
    renderAll();
    updateVisibility();
  }

  function toggleTodo(id) {
    todos = todos.map((t) =>
      t.id === id ? { ...t, done: !t.done } : t
    );
    save();
    renderTodos();
    renderAll();
  }

  function removeTodo(id) {
    todos = todos.filter((t) => t.id !== id);
    save();
    renderTodos();
    renderAll();
    updateVisibility();
  }

  function updateTodoStats() {
    const total = todos.length;
    const done = todos.filter((t) => t.done).length;
    const percent = total ? Math.round((done / total) * 100) : 0;
    const bar = shadowRoot.getElementById("todo-progress");
    const stats = shadowRoot.getElementById("todo-stats");
    if (bar) bar.style.width = percent + "%";
    if (stats) stats.textContent = `${done}/${total} done`;
  }

  function toggleJump() {
    showJump = !showJump;
    shadowRoot.getElementById("jump")?.classList.toggle("active", showJump);
    renderPrompts();
    save();
  }

  function toggleSettings() {
    showSettings = !showSettings;
    shadowRoot
      .getElementById("settings-panel")
      ?.classList.toggle("visible", showSettings);
  }

  function toggleCompact() {
    compactMode = !compactMode;
    panel.classList.toggle("compact", compactMode);
    shadowRoot.getElementById("compact")?.classList.toggle("active", compactMode);
    save();
    saveSettings();
  }

  function adjustFont(delta) {
    fontScale = Math.min(1.4, Math.max(0.8, +(fontScale + delta).toFixed(2)));
    panel.style.setProperty("--font-scale", fontScale);
    save();
    saveSettings();
  }

  function setThemePreset(preset) {
    themePreset = preset;
    accentColor = "";
    const accentInput = shadowRoot.getElementById("accent");
    if (accentInput) accentInput.value = presetAccent(themePreset);
    applyTheme();
    save();
    saveSettings();
  }

  function setAccentColor(color) {
    accentColor = color;
    applyTheme();
    save();
    saveSettings();
  }

  function toggleSync() {
    storageArea = storageArea === "sync" ? "local" : "sync";
    shadowRoot.getElementById("sync")?.classList.toggle(
      "active",
      storageArea === "sync"
    );
    saveSettings();
    save();
    restoreChats().then(() => {
      restore();
      renderChats();
    });
  }

  function exportBackup() {
    getStore().get(null, (data) => {
      chrome.storage.local.get(settingsKey, (settings) => {
        const payload = {
          storageArea,
          data,
          settings: settings[settingsKey] || {}
        };
        const blob = new Blob([JSON.stringify(payload, null, 2)], {
          type: "application/json"
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = sanitizeFileName("prompt-navigator-backup.json");
        a.click();
        URL.revokeObjectURL(url);
      });
    });
  }

  function importBackup() {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json";
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const payload = JSON.parse(reader.result);
          if (payload?.data) {
            getStore().set(payload.data, () => {
              if (payload.settings) {
                chrome.storage.local.set({ [settingsKey]: payload.settings });
              }
              restoreSettings().then(() => {
                applyTheme();
                render();
              });
            });
          }
        } catch {
          return;
        }
      };
      reader.readAsText(file);
    };
    input.click();
  }

  function toggle(sec) {
    collapsed.has(sec) ? collapsed.delete(sec) : collapsed.add(sec);
    save();
    renderPrompts();
  }

  function buildGroups(items) {
    const grouped = new Map();

    items.forEach((p) => {
      const meta = promptMeta[p.id] || { ts: Date.now(), pinned: false };
      let key = p.section || "General";
      if (groupMode === "date") key = formatDate(meta.ts);
      if (groupMode === "time") {
        const d = new Date(meta.ts || Date.now());
        key = `${String(d.getHours()).padStart(2, "0")}:00`;
      }
      if (groupMode === "role") key = "User";
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key).push(p);
    });

    return Array.from(grouped.entries()).map(([key, list]) => {
      const sorted = list.sort((a, b) => {
        const ma = promptMeta[a.id] || {};
        const mb = promptMeta[b.id] || {};
        if (!!mb.pinned !== !!ma.pinned) return mb.pinned ? 1 : -1;
        return (ma.ts || 0) - (mb.ts || 0);
      });
      return { key, label: key, items: sorted };
    });
  }

  function collapseAll() {
    const groups = buildGroups(prompts);
    collapsed = new Set(groups.map((g) => g.key));
    save();
    renderPrompts();
  }

  function expandAll() {
    collapsed = new Set();
    save();
    renderPrompts();
  }

  function exportPrompts(format) {
    const data = prompts.map((p) => {
      const meta = promptMeta[p.id] || {};
      return {
        id: p.id,
        text: p.text,
        section: p.section,
        timestamp: meta.ts || null,
        pinned: !!meta.pinned
      };
    });

    let content = "";
    let mime = "application/json";
    let ext = "json";

    if (format === "csv") {
      mime = "text/csv";
      ext = "csv";
      const header = "id,text,section,timestamp,pinned";
      const rows = data.map((d) =>
        [
          d.id,
          JSON.stringify(d.text),
          JSON.stringify(d.section),
          d.timestamp,
          d.pinned
        ].join(",")
      );
      content = [header, ...rows].join("\n");
    } else {
      content = JSON.stringify(data, null, 2);
    }

    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = sanitizeFileName(`prompts-${location.pathname}.${ext}`);
    a.click();
    URL.revokeObjectURL(url);
  }

  function buildSummaryMarkdown() {
    const lines = [];
    lines.push(`# Prompt Navigator Summary`);
    lines.push(`Chat: ${location.pathname}`);
    lines.push(`Date: ${new Date().toLocaleString()}`);
    lines.push("");

    lines.push(`## Prompts (${prompts.length})`);
    prompts.forEach((p, i) => {
      lines.push(`${i + 1}. ${p.text}`);
    });

    lines.push("");
    lines.push(`## Notes (${notes.length})`);
    notes.forEach((n, i) => {
      lines.push(`${i + 1}. ${n.title ? `${n.title} — ` : ""}${n.text}`);
    });

    lines.push("");
    lines.push(`## Todos (${todos.length})`);
    todos.forEach((t, i) => {
      lines.push(`${i + 1}. [${t.done ? "x" : " "}] ${t.text}`);
    });

    return lines.join("\n");
  }

  function exportSummary(format) {
    const md = buildSummaryMarkdown();
    if (format === "md") {
      const blob = new Blob([md], { type: "text/markdown" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = sanitizeFileName(`summary-${location.pathname}.md`);
      a.click();
      URL.revokeObjectURL(url);
      return;
    }

    const html = `
      <html>
        <head>
          <title>Prompt Navigator Summary</title>
          <style>
            body { font-family: ui-sans-serif, system-ui, -apple-system, Segoe UI; padding: 24px; }
            h1,h2 { margin-bottom: 8px; }
            pre { white-space: pre-wrap; }
          </style>
        </head>
        <body>
          <h1>Prompt Navigator Summary</h1>
          <pre>${escapeHTML(md)}</pre>
        </body>
      </html>
    `;
    const win = window.open("", "_blank");
    if (win) {
      win.document.write(html);
      win.document.close();
      win.focus();
      win.print();
    }
  }

  function toggleGroupMode() {
    const modes = ["topic", "date", "time", "role"];
    const index = modes.indexOf(groupMode);
    groupMode = modes[(index + 1) % modes.length];
    const btn = shadowRoot?.getElementById("group");
    if (btn) btn.textContent = `Group: ${groupMode}`;
    save();
    render();
  }

  function updateVisibility() {
    if (!panel) return;
    const shouldHide =
      hideOnEmpty && prompts.length === 0 && notes.length === 0 && todos.length === 0;
    panel.classList.toggle("hidden", !panelVisible || shouldHide);
  }

  /* ---------- theme ---------- */
  function applyTheme() {
    const dark =
      theme === "dark" ||
      (theme === "auto" && document.documentElement.classList.contains("dark"));

    host.style.setProperty(
      "--bg",
      dark ? "#212121" : "rgba(255,255,255,.75)"
    );
    host.style.setProperty("--text", dark ? "#eaeaea" : "#111");
    host.style.setProperty("--muted", dark ? "#9ca3af" : "#6b7280");
    host.style.setProperty(
      "--border",
      dark ? "rgba(255,255,255,.1)" : "rgba(0,0,0,.08)"
    );
    host.style.setProperty(
      "--accent",
      accentColor || presetAccent(themePreset)
    );

    const themeBtn = shadowRoot?.getElementById("theme");
    if (themeBtn) themeBtn.textContent = `Theme: ${theme}`;
  }

  function cycleTheme() {
    theme = theme === "auto" ? "dark" : theme === "dark" ? "light" : "auto";
    applyTheme();
    save();
  }

  function applyDock() {
    if (!host) return;
    if (dockSide === "left") {
      host.style.left = (panelPos.left ?? 20) + "px";
      host.style.right = "auto";
    } else {
      host.style.right = (panelPos.right ?? 20) + "px";
      host.style.left = "auto";
    }
  }

  function toggleDock() {
    dockSide = dockSide === "right" ? "left" : "right";
    if (dockSide === "left" && panelPos.left == null) panelPos.left = 20;
    if (dockSide === "right" && panelPos.right == null) panelPos.right = 20;
    applyDock();
    save();
  }

  function toggleHideEmpty() {
    hideOnEmpty = !hideOnEmpty;
    const btn = shadowRoot?.getElementById("hide-empty");
    if (btn) btn.classList.toggle("active", hideOnEmpty);
    save();
    render();
  }

  /* ---------- storage ---------- */
  function save() {
    getStore().set({
      [storageKey]: {
        promptMeta,
        collapsed: [...collapsed],
        panelPos,
        panelVisible,
        panelSize,
        theme,
        dockSide,
        groupMode,
        hideOnEmpty,
        notes,
        todos,
        activeTab,
        showJump,
        compactMode,
        fontScale,
        themePreset,
        accentColor,
        searchQuery,
        globalQuery
      }
    });
  }

  function restore() {
    getStore().get(storageKey, (r) => {
      if (!r[storageKey]) return;
      promptMeta = r[storageKey].promptMeta || {};
      collapsed = new Set(r[storageKey].collapsed || []);
      panelPos = r[storageKey].panelPos || panelPos;
      panelVisible = r[storageKey].panelVisible ?? true;
      panelSize = r[storageKey].panelSize || panelSize;
      theme = r[storageKey].theme || theme;
      dockSide = r[storageKey].dockSide || dockSide;
      groupMode = r[storageKey].groupMode || groupMode;
      hideOnEmpty = r[storageKey].hideOnEmpty ?? hideOnEmpty;
      notes = r[storageKey].notes || [];
      todos = r[storageKey].todos || [];
      activeTab = r[storageKey].activeTab || activeTab;
      showJump = r[storageKey].showJump ?? showJump;
      compactMode = r[storageKey].compactMode ?? compactMode;
      fontScale = r[storageKey].fontScale || fontScale;
      themePreset = r[storageKey].themePreset || themePreset;
      accentColor = r[storageKey].accentColor || accentColor;
      searchQuery = r[storageKey].searchQuery || searchQuery;
      globalQuery = r[storageKey].globalQuery || globalQuery;
      host.style.top = panelPos.top + "px";
      if (panelPos.left != null) {
        host.style.left = panelPos.left + "px";
      }
      applyPanelSize();
      applyDock();
      applyTheme();
      panel.classList.toggle("compact", compactMode);
      panel.style.setProperty("--font-scale", fontScale);

      const groupBtn = shadowRoot?.getElementById("group");
      if (groupBtn) groupBtn.textContent = `Group: ${groupMode}`;
      const themeBtn = shadowRoot?.getElementById("theme");
      if (themeBtn) themeBtn.textContent = `Theme: ${theme}`;
      const hideBtn = shadowRoot?.getElementById("hide-empty");
      if (hideBtn) hideBtn.classList.toggle("active", hideOnEmpty);

      const searchInput = shadowRoot.getElementById("search");
      if (searchInput) searchInput.value = searchQuery;
      const globalSearch = shadowRoot.getElementById("global-search");
      if (globalSearch) globalSearch.value = globalQuery;

      shadowRoot.getElementById("jump")?.classList.toggle("active", showJump);
      shadowRoot.getElementById("compact")?.classList.toggle("active", compactMode);
      shadowRoot
        .getElementById("sync")
        ?.classList.toggle("active", storageArea === "sync");
      const presetSelect = shadowRoot.getElementById("preset");
      if (presetSelect) presetSelect.value = themePreset;
      const accentInput = shadowRoot.getElementById("accent");
      if (accentInput) accentInput.value = accentColor || presetAccent(themePreset);

      render();
    });
  }

  function resetForChat() {
    prompts = [];
    promptMeta = {};
    collapsed = new Set();
    storageKey = `prompt-nav-ui-${location.pathname}`;
    lastPath = location.pathname;
    render();
    restore();
    recordChat();
    renderChats();
  }

  function watchChatChanges() {
    setInterval(() => {
      if (location.pathname !== lastPath) {
        if (observer) observer.disconnect();
        resetForChat();
        initObserver();
      }
    }, 800);
  }

  async function initObserver() {
    const container = await waitForChat();
    collect();
    observer = new MutationObserver(collect);
    observer.observe(container, { childList: true });
  }

  /* ---------- init ---------- */
  (async function init() {
    createUI();
    await restoreSettings();
    await restoreChats();
    restore();
    recordChat();
    await initObserver();
    watchChatChanges();
    bindShortcuts();
  })();
})();
