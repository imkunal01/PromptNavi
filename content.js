/**
 * PromptNavi 2.0 — AI Conversation Navigator & Productivity Studio
 * Next-generation prompt history, templates library, analytics, and navigation suite for ChatGPT.
 */
(() => {
  "use strict";

  if (window.__PROMPT_NAVI_INITIALIZED__) return;
  window.__PROMPT_NAVI_INITIALIZED__ = true;

  /* ==========================================================================
     Constants & Default State
     ========================================================================== */
  const PROMPT_ATTR = "data-promptnavi-id";
  const SETTINGS_KEY = "promptnavi_settings_v2";
  const CHATS_INDEX_KEY = "promptnavi_chats_index";
  const CUSTOM_TEMPLATES_KEY = "promptnavi_custom_templates";

  let storageKey = `promptnavi_chat_${location.pathname.replace(/[^a-zA-Z0-9_-]/g, "_")}`;
  let lastPath = location.pathname;

  // Runtime State
  let prompts = [];
  let promptMeta = {}; // { [id]: { ts, pinned, customTitle, notes } }
  let notes = []; // [ { id, title, text, ts, isGlobal } ]
  let todos = []; // [ { id, text, done, ts, priority } ]
  let customTemplates = [];
  let chatsIndex = [];
  let collapsedSections = new Set();

  // View & UI State
  let activeTab = "prompts"; // prompts, templates, notes, todos, analytics, all, settings
  let promptFilter = "all"; // all, pinned, code, debug, writing, reasoning
  let searchQuery = "";
  let globalQuery = "";
  let templateCategory = "all";
  let templateQuery = "";
  let editingNoteId = null;

  // Preferences & Appearance
  let panelVisible = true;
  let isPillMode = false;
  let panelPos = { top: 84, right: 24, left: null };
  let panelSize = { width: 340, height: 580 };
  let themeMode = "dark"; // auto, dark, light
  let themePreset = "indigo"; // indigo, rose, emerald, amber, slate, azure
  let accentColor = "";
  let compactMode = false;
  let fontScale = 1.0;
  let dockSide = "right";
  let groupMode = "none"; // none, topic, time
  let storageArea = "local"; // local or sync
  let autoScrollActive = true;

  // DOM Handles
  let host = null;
  let shadowRoot = null;
  let panelEl = null;
  let pillEl = null;
  let toastEl = null;
  let mainObserver = null;
  let resizeObserver = null;

  /* ==========================================================================
     Built-in High-Impact Prompt Templates
     ========================================================================== */
  const BUILTIN_TEMPLATES = [
    {
      id: "builtin-1",
      title: "Senior Code Review",
      category: "code",
      tags: ["code", "review", "security"],
      desc: "Perform a thorough, senior-level code review for quality, edge cases, and performance.",
      template: "Perform a comprehensive, senior engineer code review for the following {{language}} code.\n\nKey areas to inspect:\n1. Architecture, readability, and design patterns\n2. Edge cases, error handling, and potential race conditions\n3. Algorithmic efficiency (Time & Space complexity)\n4. Security risks (injection, memory, sanitization)\n5. Concrete refactoring suggestions with diff snippets\n\n```{{language}}\n{{code}}\n```"
    },
    {
      id: "builtin-2",
      title: "Bug & Root Cause Analysis",
      category: "debug",
      tags: ["debug", "fix", "error"],
      desc: "Diagnose an error, analyze root cause, and provide a verified fix.",
      template: "I am encountering the following error in {{environment}}.\n\nError / Symptom:\n{{error_description}}\n\nRelevant Code:\n```\n{{code}}\n```\n\nTask:\n1. Diagnose the exact root cause of this error.\n2. Explain why it happens step-by-step.\n3. Provide the corrected code with comments highlighting what changed."
    },
    {
      id: "builtin-3",
      title: "Clean Code Refactor",
      category: "code",
      tags: ["refactor", "clean-code", "solid"],
      desc: "Refactor code according to SOLID principles and modern best practices.",
      template: "Refactor the following {{language}} code to adhere to Clean Code and SOLID principles.\n\nGoals:\n- Improve readability, modularity, and maintainability\n- Eliminate code smells and redundancy\n- Keep public API contracts identical\n\n```{{language}}\n{{code}}\n```"
    },
    {
      id: "builtin-4",
      title: "Comprehensive Unit Tests",
      category: "code",
      tags: ["testing", "unit-tests", "jest"],
      desc: "Generate full test suites covering normal, edge, and failure cases.",
      template: "Write a comprehensive unit test suite using {{test_framework}} for the code below.\n\nRequirements:\n- Happy path tests\n- Edge cases, null/empty checks, boundary values\n- Failure and exception scenarios\n- Mock external dependencies\n\n```\n{{code}}\n```"
    },
    {
      id: "builtin-5",
      title: "System Architecture Design",
      category: "code",
      tags: ["architecture", "system-design", "scalability"],
      desc: "Design an end-to-end scalable architecture with trade-offs.",
      template: "Design a scalable, resilient system architecture for: {{system_goal}}.\n\nPlease include:\n1. High-level architecture & component breakdown\n2. Data models, database choice, and caching strategy\n3. API design (REST/gRPC/GraphQL)\n4. Scalability, bottleneck mitigation, and disaster recovery\n5. Key trade-offs made and alternatives considered."
    },
    {
      id: "builtin-6",
      title: "Step-by-Step Chain of Thought",
      category: "reasoning",
      tags: ["reasoning", "logic", "deep-dive"],
      desc: "Break down complex questions with explicit first-principles logic.",
      template: "Solve the following problem using step-by-step Chain of Thought reasoning.\n\nProblem:\n{{problem_statement}}\n\nGuidelines:\n- State all underlying assumptions\n- Show your intermediate calculations / logic before drawing conclusions\n- Verify your answer against possible edge cases."
    },
    {
      id: "builtin-7",
      title: "Devil's Advocate & Critique",
      category: "reasoning",
      tags: ["critique", "analysis", "review"],
      desc: "Find flaws, blind spots, and counter-arguments to stress test an idea.",
      template: "Act as a rigorous Devil's Advocate. Critically challenge and stress-test the following proposal/decision:\n\nProposal:\n{{proposal}}\n\nHighlight:\n1. Unstated assumptions and hidden risks\n2. Worst-case failure scenarios\n3. Strongest counter-arguments and how to defend or mitigate them."
    },
    {
      id: "builtin-8",
      title: "Executive Summary & Key Takeaways",
      category: "writing",
      tags: ["summary", "executive", "tldr"],
      desc: "Distill lengthy documents or transcripts into high-impact executive summaries.",
      template: "Summarize the following content into a high-impact Executive Summary.\n\nFormat:\n- 💡 1-Sentence TL;DR\n- 🎯 Key Takeaways & Decisions (bulleted)\n- ⚠️ Risks & Blockers\n- 🚀 Recommended Action Items\n\nContent:\n{{content}}"
    },
    {
      id: "builtin-9",
      title: "Technical Specification (RFC)",
      category: "writing",
      tags: ["rfc", "spec", "documentation"],
      desc: "Draft a production-ready RFC specification for a new feature.",
      template: "Draft a formal Technical Specification (RFC) for: {{feature_name}}.\n\nSections:\n1. Context & Motivation\n2. Goals & Non-Goals\n3. Proposed Design & Schema\n4. Migration & Rollout Plan\n5. Open Questions & Future Considerations."
    },
    {
      id: "builtin-10",
      title: "Explain Like I'm 5 (ELI5)",
      category: "writing",
      tags: ["explain", "simple", "teaching"],
      desc: "Explain complex technical concepts using intuitive real-world analogies.",
      template: "Explain the concept of '{{concept}}' in simple, intuitive terms as if explaining to a curious beginner.\n- Use real-world analogies\n- Avoid unnecessary jargon\n- Provide a simple concrete example."
    },
    {
      id: "builtin-11",
      title: "Security & Vulnerability Audit",
      category: "debug",
      tags: ["security", "audit", "owasp"],
      desc: "Inspect code for OWASP Top 10 vulnerabilities and security risks.",
      template: "Perform a security audit on the following code snippet. Check for OWASP vulnerabilities, injection flaws, memory issues, insecure defaults, and authentication bypasses.\n\n```\n{{code}}\n```\n\nProvide exact recommendations and hardened code."
    },
    {
      id: "builtin-12",
      title: "Regex Generator & Token Explainer",
      category: "code",
      tags: ["regex", "tools", "parser"],
      desc: "Generate regular expressions with test match cases and token breakdown.",
      template: "Generate a regular expression (Regex) in {{flavor}} that matches:\n{{requirement}}\n\nInclude:\n1. The regex pattern\n2. Detailed explanation of each token/group\n3. 3 valid test cases and 3 invalid test cases that it rejects."
    }
  ];

  /* ==========================================================================
     Preset Color Definitions
     ========================================================================== */
  const THEME_PRESETS = {
    indigo: { accent: "#6366f1", glow: "rgba(99,102,241,0.35)", name: "Neon Indigo" },
    rose: { accent: "#f43f5e", glow: "rgba(244,63,94,0.35)", name: "Cyberpunk Rose" },
    emerald: { accent: "#10b981", glow: "rgba(16,185,129,0.35)", name: "Matrix Emerald" },
    amber: { accent: "#f59e0b", glow: "rgba(245,158,11,0.35)", name: "Sunset Amber" },
    slate: { accent: "#94a3b8", glow: "rgba(148,163,184,0.35)", name: "Obsidian Slate" },
    azure: { accent: "#0ea5e9", glow: "rgba(14,165,233,0.35)", name: "Electric Azure" }
  };

  /* ==========================================================================
     Utility Helpers
     ========================================================================== */
  const debounce = (fn, delay = 300) => {
    let t;
    return (...args) => {
      clearTimeout(t);
      t = setTimeout(() => fn(...args), delay);
    };
  };

  const throttle = (fn, delay = 200) => {
    let last = 0;
    return (...args) => {
      const now = Date.now();
      if (now - last >= delay) {
        last = now;
        fn(...args);
      }
    };
  };

  const escapeHTML = (str = "") =>
    str.replace(/[&<>"']/g, (m) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[m] || m));

  const sanitizeFileName = (name) =>
    (name || "chat").replace(/[\\/:*?"<>|]/g, "-").replace(/\s+/g, "_").slice(0, 50);

  const formatTime = (ts) => {
    if (!ts) return "";
    return new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  };

  const formatDate = (ts) => {
    if (!ts) return "";
    return new Date(ts).toLocaleDateString([], { month: "short", day: "numeric" });
  };

  const estimateTokens = (text = "") => Math.max(1, Math.round(text.length / 4));

  const highlightQuery = (text, query) => {
    if (!query) return escapeHTML(text);
    const safe = escapeHTML(text);
    const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`(${escaped})`, "gi");
    return safe.replace(regex, `<mark class="search-highlight">$1</mark>`);
  };

  const detectTopic = (text = "") => {
    const t = text.toLowerCase();
    if (/code|function|const|def |class |react|javascript|python|typescript|css|html|api|sql|git|bug|error|exception/.test(t)) {
      if (/bug|error|fix|issue|fail|crash|debug|trace/.test(t)) return "debug";
      return "code";
    }
    if (/design|architecture|system|database|scale|schema|docker|kubernetes/.test(t)) return "code";
    if (/why|how|analyze|compare|evaluate|reason|think|proof|math|logic|critique/.test(t)) return "reasoning";
    if (/write|summary|draft|email|blog|story|edit|review|rewrite|translate|spec/.test(t)) return "writing";
    return "general";
  };

  const getStore = () => chrome.storage[storageArea] || chrome.storage.local;

  /* ==========================================================================
     Toast Notification System
     ========================================================================== */
  function showToast(message, type = "info", duration = 2400) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.className = `navi-toast visible ${type}`;
    clearTimeout(toastEl._timer);
    toastEl._timer = setTimeout(() => {
      toastEl.className = "navi-toast";
    }, duration);
  }

  /* ==========================================================================
     Storage & Persistence Engine
     ========================================================================== */
  function saveState() {
    const payload = {
      promptMeta,
      collapsedSections: Array.from(collapsedSections),
      panelPos,
      panelSize,
      panelVisible,
      isPillMode,
      themeMode,
      themePreset,
      accentColor,
      compactMode,
      fontScale,
      dockSide,
      groupMode,
      activeTab,
      notes,
      todos
    };

    getStore().set({ [storageKey]: payload });

    // Save global settings
    chrome.storage.local.set({
      [SETTINGS_KEY]: {
        themeMode,
        themePreset,
        accentColor,
        compactMode,
        fontScale,
        dockSide,
        storageArea,
        isPillMode
      }
    });
  }

  async function loadGlobalSettings() {
    return new Promise((resolve) => {
      chrome.storage.local.get([SETTINGS_KEY, CUSTOM_TEMPLATES_KEY, CHATS_INDEX_KEY], (res) => {
        const s = res[SETTINGS_KEY] || {};
        themeMode = s.themeMode || themeMode;
        themePreset = s.themePreset || themePreset;
        accentColor = s.accentColor || accentColor;
        compactMode = s.compactMode ?? compactMode;
        fontScale = s.fontScale || fontScale;
        dockSide = s.dockSide || dockSide;
        storageArea = s.storageArea || storageArea;
        isPillMode = s.isPillMode ?? isPillMode;

        customTemplates = res[CUSTOM_TEMPLATES_KEY] || [];
        chatsIndex = res[CHATS_INDEX_KEY] || [];
        resolve();
      });
    });
  }

  async function loadChatState() {
    return new Promise((resolve) => {
      getStore().get(storageKey, (res) => {
        const data = res[storageKey];
        if (data) {
          promptMeta = data.promptMeta || {};
          collapsedSections = new Set(data.collapsedSections || []);
          panelPos = data.panelPos || panelPos;
          panelSize = data.panelSize || panelSize;
          panelVisible = data.panelVisible ?? true;
          isPillMode = data.isPillMode ?? isPillMode;
          groupMode = data.groupMode || groupMode;
          notes = data.notes || [];
          todos = data.todos || [];
          if (data.activeTab) activeTab = data.activeTab;
        }
        resolve();
      });
    });
  }

  function saveCustomTemplates() {
    chrome.storage.local.set({ [CUSTOM_TEMPLATES_KEY]: customTemplates });
  }

  function recordCurrentChat() {
    const path = location.pathname;
    let title = document.title.replace(/ChatGPT/i, "").trim() || "ChatGPT Session";
    if (title.startsWith("-") || title.startsWith("—")) title = title.slice(1).trim();
    if (!title && prompts.length > 0) {
      title = prompts[0].text.slice(0, 36) + "...";
    }

    const existingIdx = chatsIndex.findIndex((c) => c.path === path);
    const chatEntry = {
      path,
      title: title || "New Conversation",
      promptCount: prompts.length,
      ts: Date.now()
    };

    if (existingIdx >= 0) {
      chatsIndex[existingIdx] = chatEntry;
    } else {
      chatsIndex.unshift(chatEntry);
    }

    chatsIndex = chatsIndex.slice(0, 50);
    chrome.storage.local.set({ [CHATS_INDEX_KEY]: chatsIndex });
  }

  /* ==========================================================================
     ChatGPT DOM Scraping & Interaction Engine
     ========================================================================== */
  function extractUserTurns() {
    const turns = [];
    // Strategy A: Role-based user selector
    let userNodes = Array.from(document.querySelectorAll('[data-message-author-role="user"]'));

    // Strategy B: Conversation-turn articles fallback
    if (userNodes.length === 0) {
      const articles = Array.from(document.querySelectorAll('article[data-testid^="conversation-turn-"]'));
      userNodes = articles.filter((art) => {
        return art.querySelector('[data-message-author-role="user"]') ||
               art.querySelector('.font-user-message') ||
               art.innerText.includes("You said:");
      });
    }

    // Strategy C: Generic user messages
    if (userNodes.length === 0) {
      userNodes = Array.from(document.querySelectorAll('div.font-user-message, div[data-message-id]'));
    }

    userNodes.forEach((node, index) => {
      let turnContainer = node.closest('article') || node.closest('[data-testid^="conversation-turn-"]') || node;

      // Ensure stable tracking attribute
      let id = turnContainer.getAttribute(PROMPT_ATTR);
      if (!id) {
        id = `turn-${index + 1}-${Date.now().toString(36)}`;
        turnContainer.setAttribute(PROMPT_ATTR, id);
      }

      // Extract Clean Text Content
      let rawText = "";
      const textWrapper = turnContainer.querySelector('.whitespace-pre-wrap') ||
                          turnContainer.querySelector('[data-message-author-role="user"]') ||
                          turnContainer;

      // Clone and strip unwanted UI buttons/headers
      const clone = textWrapper.cloneNode(true);
      clone.querySelectorAll('button, svg, [role="button"], .sr-only, h5').forEach((el) => el.remove());
      rawText = clone.textContent.trim().replace(/\s+/g, " ");

      if (!rawText) return;

      // Extract paired AI response if present
      let pairedResponse = "";
      const nextTurn = turnContainer.nextElementSibling;
      if (nextTurn) {
        const assistantMsg = nextTurn.querySelector('[data-message-author-role="assistant"]') ||
                             (nextTurn.getAttribute('data-message-author-role') === 'assistant' ? nextTurn : null) ||
                             nextTurn.querySelector('.markdown');
        if (assistantMsg) {
          const respClone = assistantMsg.cloneNode(true);
          respClone.querySelectorAll('button, svg, [role="button"], .sr-only').forEach((el) => el.remove());
          pairedResponse = respClone.textContent.trim();
        }
      }

      // Initialize metadata if not present
      if (!promptMeta[id]) {
        promptMeta[id] = {
          ts: Date.now(),
          pinned: false,
          index: index + 1
        };
      } else {
        promptMeta[id].index = index + 1;
      }

      turns.push({
        id,
        index: index + 1,
        text: rawText,
        pairedResponse,
        topic: detectTopic(rawText),
        tokens: estimateTokens(rawText),
        words: rawText.split(/\s+/).filter(Boolean).length,
        el: turnContainer
      });
    });

    prompts = turns;
    updatePillCounter();
  }

  const collectPrompts = debounce(() => {
    extractUserTurns();
    recordCurrentChat();
    renderActiveView();
    saveState();
  }, 350);

  function scrollToPrompt(turnId) {
    let target = shadowRoot?.host?.parentElement?.querySelector(`[${PROMPT_ATTR}="${turnId}"]`);
    if (!target) {
      // Re-scan by prompt index fallback
      const found = prompts.find((p) => p.id === turnId);
      if (found) {
        const articles = document.querySelectorAll('article, [data-message-author-role="user"]');
        target = articles[found.index - 1] || null;
      }
    }

    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "center" });

      // Trigger Pulse Glow on ChatGPT conversation turn
      target.classList.remove("promptnavi-active-turn");
      void target.offsetWidth; // force reflow
      target.classList.add("promptnavi-active-turn");

      setTimeout(() => {
        target.classList.remove("promptnavi-active-turn");
      }, 2200);
    }
  }

  function insertTextIntoChatInput(text) {
    const inputArea = document.querySelector("#prompt-textarea") ||
                      document.querySelector('div[contenteditable="true"]') ||
                      document.querySelector("textarea");

    if (!inputArea) {
      showToast("Could not locate ChatGPT input box", "error");
      return false;
    }

    inputArea.focus();

    if (inputArea.tagName === "TEXTAREA") {
      inputArea.value = text;
      inputArea.dispatchEvent(new Event("input", { bubbles: true }));
      inputArea.dispatchEvent(new Event("change", { bubbles: true }));
    } else {
      // ContentEditable Div (modern ProseMirror / React in ChatGPT)
      inputArea.innerHTML = "";
      document.execCommand("insertText", false, text);
      if (!inputArea.innerText.trim()) {
        inputArea.innerText = text;
        inputArea.dispatchEvent(new Event("input", { bubbles: true }));
      }
    }

    showToast("✨ Inserted into ChatGPT input!", "success");
    return true;
  }

  /* ==========================================================================
     SVG Icon Library
     ========================================================================== */
  const ICONS = {
    pin: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>`,
    copy: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>`,
    insert: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 7-7 7 7"/><path d="M12 19V5"/></svg>`,
    todoAdd: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 11 3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>`,
    search: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>`,
    minimize: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/></svg>`,
    close: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>`,
    export: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/></svg>`,
    templates: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="m9 8 3 3-3 3"/><path d="M15 15h2"/></svg>`,
    notes: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13.4 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8.6L13.4 2z"/><path d="M13 2v6h6"/><path d="M9 13h6"/><path d="M9 17h4"/></svg>`,
    todos: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>`,
    analytics: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/></svg>`,
    settings: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`,
    sparkles: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3z"/></svg>`,
    delete: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>`,
    arrowUp: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m18 15-6-6-6 6"/></svg>`,
    arrowDown: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>`,
    chats: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`
  };

  /* ==========================================================================
     Shadow DOM UI Construction & Styling
     ========================================================================== */
  function createUI() {
    if (host) return;

    // Inject Global Keyframes for ChatGPT Turn Pulsing
    if (!document.getElementById("promptnavi-global-styles")) {
      const gStyle = document.createElement("style");
      gStyle.id = "promptnavi-global-styles";
      gStyle.textContent = `
        @keyframes promptnavi-pulse {
          0% { box-shadow: 0 0 0 0 rgba(99, 102, 241, 0.7); outline: 2px solid #6366f1; }
          50% { box-shadow: 0 0 24px 6px rgba(99, 102, 241, 0.4); outline: 2px solid #818cf8; }
          100% { box-shadow: 0 0 0 0 transparent; outline: 2px solid transparent; }
        }
        .promptnavi-active-turn {
          animation: promptnavi-pulse 2s cubic-bezier(0.2, 0.8, 0.2, 1) forwards !important;
          border-radius: 12px;
          transition: all 0.3s ease;
        }
      `;
      document.head.appendChild(gStyle);
    }

    host = document.createElement("div");
    host.id = "promptnavi-root";
    host.style.position = "fixed";
    host.style.zIndex = "9999999";
    host.style.top = panelPos.top + "px";
    if (dockSide === "left") {
      host.style.left = (panelPos.left ?? 24) + "px";
      host.style.right = "auto";
    } else {
      host.style.right = (panelPos.right ?? 24) + "px";
      host.style.left = "auto";
    }

    shadowRoot = host.attachShadow({ mode: "open" });
    shadowRoot.innerHTML = `
      <style>
        :host {
          --bg-dark: rgba(18, 18, 22, 0.82);
          --bg-light: rgba(255, 255, 255, 0.85);
          --card-dark: rgba(255, 255, 255, 0.04);
          --card-light: rgba(0, 0, 0, 0.03);
          --card-hover-dark: rgba(255, 255, 255, 0.08);
          --card-hover-light: rgba(0, 0, 0, 0.06);
          --border-dark: rgba(255, 255, 255, 0.1);
          --border-light: rgba(0, 0, 0, 0.1);
          --text-dark: #f3f4f6;
          --text-light: #111827;
          --muted-dark: #9ca3af;
          --muted-light: #6b7280;
          --accent: #6366f1;
          --accent-glow: rgba(99, 102, 241, 0.35);
          --font-scale: 1;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, Helvetica, Arial, sans-serif;
          user-select: none;
          -webkit-font-smoothing: antialiased;
        }

        * {
          box-sizing: border-box;
          margin: 0;
          padding: 0;
        }

        .navi-panel {
          width: 340px;
          min-width: 280px;
          max-width: 540px;
          height: 580px;
          min-height: 380px;
          max-height: 88vh;
          backdrop-filter: blur(24px) saturate(180%);
          -webkit-backdrop-filter: blur(24px) saturate(180%);
          background: var(--bg-dark);
          border: 1px solid var(--border-dark);
          border-radius: 18px;
          box-shadow: 0 20px 48px -10px rgba(0, 0, 0, 0.45), 0 0 1px 1px rgba(255, 255, 255, 0.08) inset;
          color: var(--text-dark);
          font-size: calc(13px * var(--font-scale));
          display: flex;
          flex-direction: column;
          position: relative;
          overflow: hidden;
          transition: border-color 0.2s, box-shadow 0.2s, transform 0.25s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.25s;
        }

        .navi-panel.light {
          background: var(--bg-light);
          border-color: var(--border-light);
          color: var(--text-light);
          box-shadow: 0 20px 48px -10px rgba(0, 0, 0, 0.15), 0 0 1px 1px rgba(0, 0, 0, 0.05) inset;
        }

        .navi-panel.hidden {
          display: none !important;
        }

        .navi-panel.compact {
          font-size: calc(11.5px * var(--font-scale));
        }
        .navi-panel.compact .turn-card {
          padding: 7px 9px;
          gap: 6px;
        }

        /* Launcher Pill */
        .navi-pill {
          display: none;
          align-items: center;
          gap: 8px;
          padding: 8px 14px;
          backdrop-filter: blur(20px);
          background: var(--bg-dark);
          border: 1px solid var(--accent);
          border-radius: 999px;
          box-shadow: 0 8px 24px -4px var(--accent-glow), 0 0 0 1px rgba(255, 255, 255, 0.1) inset;
          color: var(--text-dark);
          font-size: 12.5px;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.25s cubic-bezier(0.16, 1, 0.3, 1);
          z-index: 10;
        }
        .navi-pill.light {
          background: var(--bg-light);
          color: var(--text-light);
        }
        .navi-pill:hover {
          transform: scale(1.05);
          box-shadow: 0 12px 30px 0 var(--accent-glow);
        }
        .navi-pill.visible {
          display: flex;
        }

        /* Header */
        header {
          padding: 10px 14px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          border-bottom: 1px solid var(--border-dark);
          cursor: grab;
          background: rgba(255, 255, 255, 0.02);
        }
        header:active {
          cursor: grabbing;
        }
        .light header {
          border-color: var(--border-light);
          background: rgba(0, 0, 0, 0.015);
        }

        .brand {
          display: flex;
          align-items: center;
          gap: 8px;
          font-weight: 700;
          font-size: 13px;
          letter-spacing: -0.2px;
        }
        .brand-badge {
          background: var(--accent);
          color: #fff;
          font-size: 10px;
          font-weight: 800;
          padding: 2px 6px;
          border-radius: 6px;
          letter-spacing: 0.5px;
        }

        .header-actions {
          display: flex;
          align-items: center;
          gap: 4px;
        }
        .icon-btn {
          background: transparent;
          border: none;
          color: var(--muted-dark);
          padding: 5px;
          border-radius: 6px;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: all 0.15s;
        }
        .light .icon-btn {
          color: var(--muted-light);
        }
        .icon-btn:hover {
          background: var(--card-hover-dark);
          color: var(--text-dark);
        }
        .light .icon-btn:hover {
          background: var(--card-hover-light);
          color: var(--text-light);
        }
        .icon-btn.active {
          color: var(--accent);
          background: rgba(99, 102, 241, 0.15);
        }

        /* Navigation Tabs */
        .tabs-bar {
          display: flex;
          gap: 2px;
          padding: 6px 10px;
          border-bottom: 1px solid var(--border-dark);
          background: rgba(0, 0, 0, 0.12);
          overflow-x: auto;
          scrollbar-width: none;
        }
        .tabs-bar::-webkit-scrollbar { display: none; }
        .light .tabs-bar {
          border-color: var(--border-light);
          background: rgba(0, 0, 0, 0.03);
        }

        .tab-btn {
          display: flex;
          align-items: center;
          gap: 5px;
          padding: 5px 9px;
          background: transparent;
          border: none;
          border-radius: 8px;
          color: var(--muted-dark);
          font-size: 11.5px;
          font-weight: 600;
          cursor: pointer;
          white-space: nowrap;
          transition: all 0.15s;
        }
        .light .tab-btn {
          color: var(--muted-light);
        }
        .tab-btn:hover {
          color: var(--text-dark);
          background: var(--card-hover-dark);
        }
        .light .tab-btn:hover {
          color: var(--text-light);
          background: var(--card-hover-light);
        }
        .tab-btn.active {
          color: #fff;
          background: var(--accent);
          box-shadow: 0 2px 8px -1px var(--accent-glow);
        }

        /* Search Bar & Quick Filters */
        .search-container {
          padding: 8px 12px 4px;
          display: flex;
          flex-direction: column;
          gap: 6px;
        }
        .search-box {
          position: relative;
          display: flex;
          align-items: center;
        }
        .search-box input {
          width: 100%;
          padding: 7px 10px 7px 30px;
          background: var(--card-dark);
          border: 1px solid var(--border-dark);
          border-radius: 9px;
          color: var(--text-dark);
          font-size: 12px;
          outline: none;
          transition: all 0.2s;
        }
        .light .search-box input {
          background: #fff;
          border-color: var(--border-light);
          color: var(--text-light);
        }
        .search-box input:focus {
          border-color: var(--accent);
          box-shadow: 0 0 0 2px var(--accent-glow);
        }
        .search-icon {
          position: absolute;
          left: 9px;
          pointer-events: none;
          color: var(--muted-dark);
          display: flex;
        }
        .light .search-icon {
          color: var(--muted-light);
        }

        .filter-chips {
          display: flex;
          gap: 4px;
          overflow-x: auto;
          scrollbar-width: none;
          padding-bottom: 2px;
        }
        .filter-chips::-webkit-scrollbar { display: none; }
        .chip {
          padding: 2px 8px;
          border-radius: 6px;
          background: var(--card-dark);
          border: 1px solid var(--border-dark);
          color: var(--muted-dark);
          font-size: 10.5px;
          font-weight: 500;
          cursor: pointer;
          white-space: nowrap;
          transition: all 0.15s;
        }
        .light .chip {
          background: var(--card-light);
          border-color: var(--border-light);
          color: var(--muted-light);
        }
        .chip:hover {
          color: var(--text-dark);
          border-color: var(--accent);
        }
        .chip.active {
          background: var(--accent);
          border-color: var(--accent);
          color: #fff;
        }

        /* Main Scrollable Content View */
        .content-view {
          flex: 1;
          overflow-y: auto;
          padding: 6px 10px;
          display: flex;
          flex-direction: column;
          gap: 6px;
          min-height: 0;
        }
        .content-view::-webkit-scrollbar {
          width: 5px;
        }
        .content-view::-webkit-scrollbar-thumb {
          background: rgba(255, 255, 255, 0.15);
          border-radius: 10px;
        }
        .light .content-view::-webkit-scrollbar-thumb {
          background: rgba(0, 0, 0, 0.15);
        }

        /* Turn Cards */
        .turn-card {
          padding: 9px 11px;
          border-radius: 11px;
          background: var(--card-dark);
          border: 1px solid var(--border-dark);
          display: flex;
          flex-direction: column;
          gap: 6px;
          cursor: pointer;
          transition: all 0.18s cubic-bezier(0.16, 1, 0.3, 1);
          position: relative;
        }
        .light .turn-card {
          background: var(--card-light);
          border-color: var(--border-light);
        }
        .turn-card:hover {
          background: var(--card-hover-dark);
          border-color: rgba(255, 255, 255, 0.2);
          transform: translateY(-1px);
        }
        .light .turn-card:hover {
          background: var(--card-hover-light);
          border-color: rgba(0, 0, 0, 0.2);
        }
        .turn-card.pinned {
          border-color: var(--accent);
          box-shadow: 0 0 12px -3px var(--accent-glow);
        }

        .card-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 6px;
        }
        .turn-index-badge {
          font-size: 10px;
          font-weight: 700;
          color: var(--accent);
          background: rgba(99, 102, 241, 0.12);
          padding: 1px 5px;
          border-radius: 4px;
        }
        .turn-topic-badge {
          font-size: 9.5px;
          text-transform: uppercase;
          letter-spacing: 0.4px;
          font-weight: 700;
          padding: 1px 5px;
          border-radius: 4px;
          background: rgba(255, 255, 255, 0.06);
          color: var(--muted-dark);
        }
        .light .turn-topic-badge {
          background: rgba(0, 0, 0, 0.05);
          color: var(--muted-light);
        }
        .turn-time {
          font-size: 10.5px;
          color: var(--muted-dark);
          margin-left: auto;
        }
        .light .turn-time {
          color: var(--muted-light);
        }

        .card-text {
          font-size: 12px;
          line-height: 1.42;
          word-break: break-word;
          display: -webkit-box;
          -webkit-line-clamp: 3;
          -webkit-box-orient: vertical;
          overflow: hidden;
        }

        .card-actions {
          display: flex;
          align-items: center;
          justify-content: flex-end;
          gap: 3px;
          opacity: 0.7;
          transition: opacity 0.15s;
        }
        .turn-card:hover .card-actions {
          opacity: 1;
        }
        .action-chip-btn {
          background: transparent;
          border: none;
          color: var(--muted-dark);
          padding: 3px 6px;
          border-radius: 5px;
          font-size: 10.5px;
          font-weight: 500;
          cursor: pointer;
          display: flex;
          align-items: center;
          gap: 4px;
          transition: all 0.15s;
        }
        .light .action-chip-btn {
          color: var(--muted-light);
        }
        .action-chip-btn:hover {
          background: var(--card-hover-dark);
          color: var(--text-dark);
        }
        .light .action-chip-btn:hover {
          background: var(--card-hover-light);
          color: var(--text-light);
        }
        .action-chip-btn.pinned {
          color: var(--accent);
        }

        /* Highlight Marks */
        mark.search-highlight {
          background: rgba(99, 102, 241, 0.4);
          color: inherit;
          padding: 0 2px;
          border-radius: 3px;
        }

        /* Templates View */
        .template-card {
          padding: 10px 12px;
          border-radius: 11px;
          background: var(--card-dark);
          border: 1px solid var(--border-dark);
          display: flex;
          flex-direction: column;
          gap: 6px;
          transition: all 0.18s;
        }
        .light .template-card {
          background: var(--card-light);
          border-color: var(--border-light);
        }
        .template-card:hover {
          background: var(--card-hover-dark);
          border-color: var(--accent);
        }
        .template-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
        }
        .template-title {
          font-weight: 700;
          font-size: 12.5px;
        }
        .template-desc {
          font-size: 11.5px;
          color: var(--muted-dark);
          line-height: 1.35;
        }
        .light .template-desc {
          color: var(--muted-light);
        }
        .template-tags {
          display: flex;
          gap: 4px;
          flex-wrap: wrap;
        }
        .template-tag {
          font-size: 9.5px;
          padding: 1px 5px;
          border-radius: 4px;
          background: rgba(255, 255, 255, 0.05);
          color: var(--muted-dark);
        }

        /* Variable Filler Modal */
        .var-modal-overlay {
          position: absolute;
          inset: 0;
          background: rgba(0, 0, 0, 0.7);
          backdrop-filter: blur(8px);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 16px;
          z-index: 100;
        }
        .var-modal {
          width: 100%;
          max-height: 90%;
          background: var(--bg-dark);
          border: 1px solid var(--border-dark);
          border-radius: 14px;
          padding: 14px;
          display: flex;
          flex-direction: column;
          gap: 10px;
          box-shadow: 0 12px 36px rgba(0, 0, 0, 0.5);
          overflow-y: auto;
        }
        .light .var-modal {
          background: #fff;
          border-color: var(--border-light);
        }
        .var-input-group {
          display: flex;
          flex-direction: column;
          gap: 3px;
        }
        .var-label {
          font-size: 11px;
          font-weight: 600;
          color: var(--muted-dark);
          text-transform: uppercase;
        }
        .var-input {
          padding: 6px 8px;
          background: var(--card-dark);
          border: 1px solid var(--border-dark);
          border-radius: 7px;
          color: var(--text-dark);
          font-size: 12px;
        }
        .light .var-input {
          background: #f9fafb;
          border-color: var(--border-light);
          color: var(--text-light);
        }

        /* Analytics View */
        .analytics-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 8px;
        }
        .stat-box {
          padding: 10px;
          border-radius: 10px;
          background: var(--card-dark);
          border: 1px solid var(--border-dark);
          display: flex;
          flex-direction: column;
          gap: 2px;
        }
        .light .stat-box {
          background: var(--card-light);
          border-color: var(--border-light);
        }
        .stat-value {
          font-size: 18px;
          font-weight: 800;
          color: var(--accent);
        }
        .stat-label {
          font-size: 10.5px;
          color: var(--muted-dark);
        }
        .light .stat-label {
          color: var(--muted-light);
        }

        .topic-bar-container {
          display: flex;
          flex-direction: column;
          gap: 6px;
          padding: 10px;
          border-radius: 10px;
          background: var(--card-dark);
          border: 1px solid var(--border-dark);
        }
        .light .topic-bar-container {
          background: var(--card-light);
          border-color: var(--border-light);
        }
        .topic-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          font-size: 11px;
        }
        .topic-progress-track {
          height: 5px;
          background: rgba(255, 255, 255, 0.08);
          border-radius: 99px;
          overflow: hidden;
          margin-top: 2px;
        }
        .topic-progress-fill {
          height: 100%;
          background: var(--accent);
          border-radius: 99px;
        }

        /* Notes & Todos View */
        .editor-box {
          display: flex;
          flex-direction: column;
          gap: 6px;
          padding: 8px 10px;
          border-radius: 10px;
          background: var(--card-dark);
          border: 1px solid var(--border-dark);
        }
        .light .editor-box {
          background: var(--card-light);
          border-color: var(--border-light);
        }
        .editor-box input, .editor-box textarea {
          width: 100%;
          padding: 6px 8px;
          border-radius: 7px;
          border: 1px solid var(--border-dark);
          background: rgba(0, 0, 0, 0.15);
          color: var(--text-dark);
          font-family: inherit;
          font-size: 12px;
          outline: none;
        }
        .light .editor-box input, .light .editor-box textarea {
          background: #fff;
          border-color: var(--border-light);
          color: var(--text-light);
        }
        .editor-box textarea {
          min-height: 60px;
          resize: vertical;
        }
        .btn-primary {
          background: var(--accent);
          color: #fff;
          border: none;
          padding: 6px 12px;
          border-radius: 7px;
          font-size: 11.5px;
          font-weight: 600;
          cursor: pointer;
          transition: opacity 0.15s;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 4px;
        }
        .btn-primary:hover {
          opacity: 0.9;
        }

        .todo-item {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 8px 10px;
          border-radius: 8px;
          background: var(--card-dark);
          border: 1px solid var(--border-dark);
          font-size: 12px;
        }
        .light .todo-item {
          background: var(--card-light);
          border-color: var(--border-light);
        }
        .todo-item.done span {
          text-decoration: line-through;
          color: var(--muted-dark);
        }
        .light .todo-item.done span {
          color: var(--muted-light);
        }

        /* Settings View */
        .settings-group {
          display: flex;
          flex-direction: column;
          gap: 8px;
          padding: 10px;
          border-radius: 10px;
          background: var(--card-dark);
          border: 1px solid var(--border-dark);
        }
        .light .settings-group {
          background: var(--card-light);
          border-color: var(--border-light);
        }
        .settings-label {
          font-size: 11px;
          font-weight: 700;
          text-transform: uppercase;
          color: var(--muted-dark);
          letter-spacing: 0.5px;
        }
        .light .settings-label {
          color: var(--muted-light);
        }
        .theme-preset-picker {
          display: flex;
          gap: 6px;
        }
        .preset-dot {
          width: 22px;
          height: 22px;
          border-radius: 50%;
          border: 2px solid transparent;
          cursor: pointer;
          transition: transform 0.15s;
        }
        .preset-dot:hover {
          transform: scale(1.15);
        }
        .preset-dot.active {
          border-color: #fff;
          box-shadow: 0 0 8px var(--accent);
        }

        /* Footer & Shortcuts Bar */
        footer {
          padding: 7px 12px;
          border-top: 1px solid var(--border-dark);
          display: flex;
          align-items: center;
          justify-content: space-between;
          font-size: 11px;
          color: var(--muted-dark);
          background: rgba(0, 0, 0, 0.08);
        }
        .light footer {
          border-color: var(--border-light);
          color: var(--muted-light);
          background: rgba(0, 0, 0, 0.02);
        }
        .shortcut-hint {
          display: flex;
          align-items: center;
          gap: 4px;
        }
        kbd {
          background: rgba(255, 255, 255, 0.08);
          border: 1px solid var(--border-dark);
          border-radius: 4px;
          padding: 1px 4px;
          font-size: 9.5px;
          font-family: inherit;
        }
        .light kbd {
          background: rgba(0, 0, 0, 0.05);
          border-color: var(--border-light);
        }

        /* Toast Container */
        .navi-toast {
          position: absolute;
          bottom: 40px;
          left: 50%;
          transform: translateX(-50%) translateY(20px);
          background: #111827;
          color: #f9fafb;
          border: 1px solid var(--accent);
          padding: 6px 14px;
          border-radius: 999px;
          font-size: 11.5px;
          font-weight: 600;
          box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
          opacity: 0;
          pointer-events: none;
          transition: all 0.25s cubic-bezier(0.16, 1, 0.3, 1);
          z-index: 1000;
          white-space: nowrap;
        }
        .navi-toast.visible {
          opacity: 1;
          transform: translateX(-50%) translateY(0);
        }
        .navi-toast.success {
          border-color: #10b981;
        }
        .navi-toast.error {
          border-color: #ef4444;
        }

        /* Resize Handles */
        .resize-edge {
          position: absolute;
          z-index: 10;
        }
        .resize-se {
          bottom: 0;
          right: 0;
          width: 14px;
          height: 14px;
          cursor: se-resize;
        }
        .resize-sw {
          bottom: 0;
          left: 0;
          width: 14px;
          height: 14px;
          cursor: sw-resize;
        }

        .empty-state {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          padding: 30px 16px;
          text-align: center;
          gap: 6px;
          color: var(--muted-dark);
        }
        .light .empty-state {
          color: var(--muted-light);
        }
      </style>

      <!-- Minimized Floating Launcher Pill -->
      <div class="navi-pill" id="navi-pill">
        <span style="color: var(--accent);">⚡</span>
        <span id="pill-text">PromptNavi</span>
      </div>

      <!-- Main Navigation Panel -->
      <div class="navi-panel" id="navi-panel">
        <!-- Header -->
        <header id="navi-header">
          <div class="brand">
            <span style="color: var(--accent); display: flex;">${ICONS.sparkles}</span>
            <span>PromptNavi</span>
            <span class="brand-badge">2.0</span>
          </div>
          <div class="header-actions">
            <button class="icon-btn" id="btn-export-all" title="Export Conversation">${ICONS.export}</button>
            <button class="icon-btn" id="btn-theme-toggle" title="Toggle Dark/Light Mode">🌓</button>
            <button class="icon-btn" id="btn-minimize" title="Minimize to Pill">${ICONS.minimize}</button>
            <button class="icon-btn" id="btn-close" title="Hide Panel">${ICONS.close}</button>
          </div>
        </header>

        <!-- Navigation Tabs -->
        <div class="tabs-bar">
          <button class="tab-btn active" data-tab="prompts">${ICONS.sparkles} Prompts</button>
          <button class="tab-btn" data-tab="templates">${ICONS.templates} Templates</button>
          <button class="tab-btn" data-tab="notes">${ICONS.notes} Notes</button>
          <button class="tab-btn" data-tab="todos">${ICONS.todos} Tasks</button>
          <button class="tab-btn" data-tab="analytics">${ICONS.analytics} Insights</button>
          <button class="tab-btn" data-tab="chats">${ICONS.chats} History</button>
          <button class="tab-btn" data-tab="settings">${ICONS.settings}</button>
        </div>

        <!-- Search Bar & Filters (Visible on Prompts tab) -->
        <div class="search-container" id="search-section">
          <div class="search-box">
            <span class="search-icon">${ICONS.search}</span>
            <input type="text" id="prompt-search-input" placeholder="Search prompts (Alt + /)..." autocomplete="off" />
          </div>
          <div class="filter-chips" id="filter-chips">
            <button class="chip active" data-filter="all">All (${prompts.length})</button>
            <button class="chip" data-filter="pinned">★ Pinned</button>
            <button class="chip" data-filter="code">💻 Code</button>
            <button class="chip" data-filter="debug">🐞 Debug</button>
            <button class="chip" data-filter="reasoning">🧠 Logic</button>
            <button class="chip" data-filter="writing">✍️ Writing</button>
          </div>
        </div>

        <!-- Scrollable Tab Content Container -->
        <div class="content-view" id="main-view"></div>

        <!-- Footer -->
        <footer>
          <div class="shortcut-hint">
            <kbd>Alt + '</kbd> Toggle
            <span style="opacity: 0.4;">·</span>
            <kbd>Alt + J/K</kbd> Prev/Next
          </div>
          <div id="footer-count" style="font-weight: 600;">0 Prompts</div>
        </footer>

        <!-- Toast Feedback Message -->
        <div class="navi-toast" id="navi-toast"></div>

        <!-- Resize Handles -->
        <div class="resize-edge resize-se" id="resize-se"></div>
        <div class="resize-edge resize-sw" id="resize-sw"></div>
      </div>
    `;

    panelEl = shadowRoot.getElementById("navi-panel");
    pillEl = shadowRoot.getElementById("navi-pill");
    toastEl = shadowRoot.getElementById("navi-toast");

    document.body.appendChild(host);

    applyThemeStyles();
    bindUIEvents();
    makeDraggable(shadowRoot.getElementById("navi-header"));
    setupResizeHandlers();
    renderActiveView();
  }

  function applyThemeStyles() {
    const isDark = themeMode === "dark" || (themeMode === "auto" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    panelEl.classList.toggle("light", !isDark);
    pillEl.classList.toggle("light", !isDark);
    panelEl.classList.toggle("compact", compactMode);

    const preset = THEME_PRESETS[themePreset] || THEME_PRESETS.indigo;
    const accent = accentColor || preset.accent;
    const glow = preset.glow;

    panelEl.style.setProperty("--accent", accent);
    panelEl.style.setProperty("--accent-glow", glow);
    panelEl.style.setProperty("--font-scale", fontScale);
    pillEl.style.setProperty("--accent", accent);
    pillEl.style.setProperty("--accent-glow", glow);

    if (panelSize.width) panelEl.style.width = `${panelSize.width}px`;
    if (panelSize.height) panelEl.style.height = `${panelSize.height}px`;

    updateVisibilityModes();
  }

  function updateVisibilityModes() {
    if (isPillMode) {
      panelEl.classList.add("hidden");
      pillEl.classList.add("visible");
    } else {
      pillEl.classList.remove("visible");
      panelEl.classList.toggle("hidden", !panelVisible);
    }
  }

  function updatePillCounter() {
    if (!pillEl) return;
    const textEl = pillEl.querySelector("#pill-text");
    if (textEl) {
      textEl.textContent = `${prompts.length} Prompt${prompts.length === 1 ? "" : "s"}`;
    }
    const footerCount = shadowRoot?.getElementById("footer-count");
    if (footerCount) {
      footerCount.textContent = `${prompts.length} Prompt${prompts.length === 1 ? "" : "s"}`;
    }
    const allChip = shadowRoot?.querySelector('.chip[data-filter="all"]');
    if (allChip) {
      allChip.textContent = `All (${prompts.length})`;
    }
  }

  /* ==========================================================================
     UI Rendering Engine
     ========================================================================== */
  function renderActiveView() {
    if (!shadowRoot) return;
    const container = shadowRoot.getElementById("main-view");
    const searchSection = shadowRoot.getElementById("search-section");
    if (!container) return;

    // Show search and filters bar only on Prompts & Templates & History tabs
    if (searchSection) {
      searchSection.style.display = (activeTab === "prompts" || activeTab === "templates" || activeTab === "chats") ? "flex" : "none";
    }

    // Update active tab button in tab bar
    shadowRoot.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-tab") === activeTab);
    });

    container.innerHTML = "";

    switch (activeTab) {
      case "prompts":
        renderPromptsView(container);
        break;
      case "templates":
        renderTemplatesView(container);
        break;
      case "notes":
        renderNotesView(container);
        break;
      case "todos":
        renderTodosView(container);
        break;
      case "analytics":
        renderAnalyticsView(container);
        break;
      case "chats":
        renderChatsHistoryView(container);
        break;
      case "settings":
        renderSettingsView(container);
        break;
    }

    updatePillCounter();
  }

  /* ---------- Prompts View ---------- */
  function renderPromptsView(container) {
    let filtered = prompts.filter((p) => {
      const matchSearch = !searchQuery || p.text.toLowerCase().includes(searchQuery.toLowerCase());
      if (!matchSearch) return false;

      if (promptFilter === "pinned") return promptMeta[p.id]?.pinned;
      if (promptFilter === "code") return p.topic === "code";
      if (promptFilter === "debug") return p.topic === "debug";
      if (promptFilter === "reasoning") return p.topic === "reasoning";
      if (promptFilter === "writing") return p.topic === "writing";
      return true;
    });

    if (filtered.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <div style="font-size: 24px; margin-bottom: 4px;">💬</div>
          <div style="font-weight: 600;">No prompts found</div>
          <div style="font-size: 11.5px;">Type in ChatGPT or change search filters</div>
        </div>
      `;
      return;
    }

    filtered.forEach((p) => {
      const meta = promptMeta[p.id] || { ts: Date.now(), pinned: false };
      const card = document.createElement("div");
      card.className = `turn-card ${meta.pinned ? "pinned" : ""}`;
      card.setAttribute("data-turn-id", p.id);

      card.innerHTML = `
        <div class="card-top">
          <span class="turn-index-badge">#${p.index}</span>
          <span class="turn-topic-badge">${p.topic}</span>
          <span class="turn-time">${formatTime(meta.ts)}</span>
        </div>
        <div class="card-text">${highlightQuery(p.text, searchQuery)}</div>
        <div class="card-actions">
          <button class="action-chip-btn btn-insert" title="Insert into ChatGPT input">${ICONS.insert} Insert</button>
          <button class="action-chip-btn btn-copy" title="Copy prompt text">${ICONS.copy} Copy</button>
          ${p.pairedResponse ? `<button class="action-chip-btn btn-copy-pair" title="Copy Prompt + AI Response">${ICONS.export} Pair</button>` : ""}
          <button class="action-chip-btn btn-add-todo" title="Convert to Task">${ICONS.todoAdd}</button>
          <button class="action-chip-btn btn-pin ${meta.pinned ? "pinned" : ""}" title="Pin to top">${ICONS.pin}</button>
        </div>
      `;

      // Click card to scroll to turn
      card.onclick = (e) => {
        if (e.target.closest("button")) return;
        scrollToPrompt(p.id);
      };

      // Action Handlers
      card.querySelector(".btn-insert").onclick = (e) => {
        e.stopPropagation();
        insertTextIntoChatInput(p.text);
      };

      card.querySelector(".btn-copy").onclick = async (e) => {
        e.stopPropagation();
        try {
          await navigator.clipboard.writeText(p.text);
          showToast("📋 Prompt copied to clipboard!", "success");
        } catch {
          showToast("Failed to copy", "error");
        }
      };

      const pairBtn = card.querySelector(".btn-copy-pair");
      if (pairBtn) {
        pairBtn.onclick = async (e) => {
          e.stopPropagation();
          const pairContent = `### Prompt (#${p.index}):\n${p.text}\n\n### Response:\n${p.pairedResponse}`;
          await navigator.clipboard.writeText(pairContent);
          showToast("📦 Prompt + Response copied!", "success");
        };
      }

      card.querySelector(".btn-add-todo").onclick = (e) => {
        e.stopPropagation();
        todos.unshift({
          id: `todo-${Date.now().toString(36)}`,
          text: p.text.slice(0, 120),
          done: false,
          ts: Date.now()
        });
        saveState();
        showToast("✅ Added to Tasks!", "success");
      };

      card.querySelector(".btn-pin").onclick = (e) => {
        e.stopPropagation();
        promptMeta[p.id] = { ...meta, pinned: !meta.pinned };
        saveState();
        renderActiveView();
      };

      container.appendChild(card);
    });
  }

  /* ---------- Templates View ---------- */
  function renderTemplatesView(container) {
    const allTemplates = [...customTemplates, ...BUILTIN_TEMPLATES];
    const filtered = allTemplates.filter((tpl) => {
      const matchCat = templateCategory === "all" || tpl.category === templateCategory;
      const matchQuery = !templateQuery ||
        tpl.title.toLowerCase().includes(templateQuery.toLowerCase()) ||
        tpl.desc.toLowerCase().includes(templateQuery.toLowerCase()) ||
        tpl.tags.some((t) => t.toLowerCase().includes(templateQuery.toLowerCase()));
      return matchCat && matchQuery;
    });

    const headerBox = document.createElement("div");
    headerBox.style.cssText = "display: flex; gap: 6px; margin-bottom: 4px;";
    headerBox.innerHTML = `
      <button class="btn-primary" id="btn-create-custom-tpl" style="flex: 1;">+ Custom Template</button>
    `;
    container.appendChild(headerBox);

    headerBox.querySelector("#btn-create-custom-tpl").onclick = () => {
      openCustomTemplateEditor();
    };

    if (filtered.length === 0) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.innerHTML = `<div>No templates found</div>`;
      container.appendChild(empty);
      return;
    }

    filtered.forEach((tpl) => {
      const card = document.createElement("div");
      card.className = "template-card";
      card.innerHTML = `
        <div class="template-header">
          <span class="template-title">${escapeHTML(tpl.title)}</span>
          <span class="turn-topic-badge">${tpl.category || "custom"}</span>
        </div>
        <div class="template-desc">${escapeHTML(tpl.desc)}</div>
        <div class="template-tags">
          ${tpl.tags.map((t) => `<span class="template-tag">#${t}</span>`).join("")}
        </div>
        <div class="card-actions" style="margin-top: 4px;">
          <button class="btn-primary btn-use-tpl" style="font-size: 11px; padding: 4px 10px;">Use Template ${ICONS.insert}</button>
          <button class="action-chip-btn btn-copy-tpl">${ICONS.copy}</button>
          ${tpl.id.startsWith("custom-") ? `<button class="action-chip-btn btn-del-tpl" style="color: #ef4444;">${ICONS.delete}</button>` : ""}
        </div>
      `;

      card.querySelector(".btn-use-tpl").onclick = () => {
        handleUseTemplate(tpl);
      };

      card.querySelector(".btn-copy-tpl").onclick = async () => {
        await navigator.clipboard.writeText(tpl.template);
        showToast("Template copied to clipboard!", "success");
      };

      const delBtn = card.querySelector(".btn-del-tpl");
      if (delBtn) {
        delBtn.onclick = () => {
          customTemplates = customTemplates.filter((t) => t.id !== tpl.id);
          saveCustomTemplates();
          renderActiveView();
          showToast("Template deleted", "info");
        };
      }

      container.appendChild(card);
    });
  }

  function handleUseTemplate(tpl) {
    // Detect variables formatted as {{varName}}
    const vars = Array.from(new Set((tpl.template.match(/\{\{([a-zA-Z0-9_]+)\}\}/g) || []).map((v) => v.slice(2, -2))));

    if (vars.length === 0) {
      insertTextIntoChatInput(tpl.template);
      return;
    }

    // Render Variable Input Dialog
    const modalOverlay = document.createElement("div");
    modalOverlay.className = "var-modal-overlay";
    modalOverlay.innerHTML = `
      <div class="var-modal">
        <div style="font-weight: 700; font-size: 13px;">Fill Variables for "${escapeHTML(tpl.title)}"</div>
        ${vars.map((v) => `
          <div class="var-input-group">
            <label class="var-label">${v}</label>
            ${v === "code" || v === "content" || v === "text" ?
              `<textarea class="var-input" data-var="${v}" rows="3" placeholder="Paste ${v} here..."></textarea>` :
              `<input type="text" class="var-input" data-var="${v}" placeholder="Enter ${v}..." />`
            }
          </div>
        `).join("")}
        <div style="display: flex; gap: 6px; justify-content: flex-end; margin-top: 6px;">
          <button class="action-chip-btn" id="btn-modal-cancel">Cancel</button>
          <button class="btn-primary" id="btn-modal-insert">Insert Prompt</button>
        </div>
      </div>
    `;

    shadowRoot.appendChild(modalOverlay);

    modalOverlay.querySelector("#btn-modal-cancel").onclick = () => modalOverlay.remove();

    modalOverlay.querySelector("#btn-modal-insert").onclick = () => {
      let finalPrompt = tpl.template;
      modalOverlay.querySelectorAll(".var-input").forEach((inp) => {
        const key = inp.getAttribute("data-var");
        const val = inp.value.trim() || `[${key}]`;
        const reg = new RegExp(`\\{\\{${key}\\}\\}`, "g");
        finalPrompt = finalPrompt.replace(reg, val);
      });

      modalOverlay.remove();
      insertTextIntoChatInput(finalPrompt);
    };
  }

  function openCustomTemplateEditor() {
    const modalOverlay = document.createElement("div");
    modalOverlay.className = "var-modal-overlay";
    modalOverlay.innerHTML = `
      <div class="var-modal">
        <div style="font-weight: 700; font-size: 13px;">Create Custom Prompt Template</div>
        <div class="var-input-group">
          <label class="var-label">Title</label>
          <input type="text" class="var-input" id="ctpl-title" placeholder="e.g. Pull Request Summarizer" />
        </div>
        <div class="var-input-group">
          <label class="var-label">Category</label>
          <input type="text" class="var-input" id="ctpl-cat" placeholder="code, debug, writing, reasoning" />
        </div>
        <div class="var-input-group">
          <label class="var-label">Description</label>
          <input type="text" class="var-input" id="ctpl-desc" placeholder="Brief summary of what this prompt does..." />
        </div>
        <div class="var-input-group">
          <label class="var-label">Template Body (Use {{variable}} for inputs)</label>
          <textarea class="var-input" id="ctpl-body" rows="5" placeholder="Review this {{language}} code:\n\n{{code}}"></textarea>
        </div>
        <div style="display: flex; gap: 6px; justify-content: flex-end; margin-top: 6px;">
          <button class="action-chip-btn" id="btn-ctpl-cancel">Cancel</button>
          <button class="btn-primary" id="btn-ctpl-save">Save Template</button>
        </div>
      </div>
    `;

    shadowRoot.appendChild(modalOverlay);

    modalOverlay.querySelector("#btn-ctpl-cancel").onclick = () => modalOverlay.remove();

    modalOverlay.querySelector("#btn-ctpl-save").onclick = () => {
      const title = modalOverlay.querySelector("#ctpl-title").value.trim();
      const cat = modalOverlay.querySelector("#ctpl-cat").value.trim().toLowerCase() || "custom";
      const desc = modalOverlay.querySelector("#ctpl-desc").value.trim();
      const body = modalOverlay.querySelector("#ctpl-body").value.trim();

      if (!title || !body) {
        showToast("Title and Template Body are required!", "error");
        return;
      }

      customTemplates.unshift({
        id: `custom-${Date.now().toString(36)}`,
        title,
        category: cat,
        desc: desc || "Custom prompt snippet",
        tags: [cat, "custom"],
        template: body
      });

      saveCustomTemplates();
      modalOverlay.remove();
      renderActiveView();
      showToast("Custom template saved!", "success");
    };
  }

  /* ---------- Notes View ---------- */
  function renderNotesView(container) {
    const editor = document.createElement("div");
    editor.className = "editor-box";
    editor.innerHTML = `
      <input type="text" id="note-title-input" placeholder="Note Title (optional)..." />
      <textarea id="note-body-input" placeholder="Type quick notes, ideas, or references..."></textarea>
      <div style="display: flex; justify-content: flex-end; gap: 6px;">
        <button class="btn-primary" id="btn-save-note">Add Note</button>
      </div>
    `;
    container.appendChild(editor);

    editor.querySelector("#btn-save-note").onclick = () => {
      const titleInp = editor.querySelector("#note-title-input");
      const textInp = editor.querySelector("#note-body-input");
      const text = textInp.value.trim();
      if (!text) return;

      notes.unshift({
        id: `note-${Date.now().toString(36)}`,
        title: titleInp.value.trim(),
        text,
        ts: Date.now()
      });

      titleInp.value = "";
      textInp.value = "";
      saveState();
      renderActiveView();
      showToast("Note added!", "success");
    };

    if (notes.length === 0) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.innerHTML = `<div>No notes recorded for this chat</div>`;
      container.appendChild(empty);
      return;
    }

    notes.forEach((note) => {
      const card = document.createElement("div");
      card.className = "turn-card";
      card.innerHTML = `
        <div class="card-top">
          <span style="font-weight: 700;">${note.title ? escapeHTML(note.title) : "Note"}</span>
          <span class="turn-time">${formatTime(note.ts)}</span>
        </div>
        <div class="card-text">${escapeHTML(note.text)}</div>
        <div class="card-actions">
          <button class="action-chip-btn btn-send-note" title="Send to chat input">${ICONS.insert} Insert</button>
          <button class="action-chip-btn btn-copy-note">${ICONS.copy}</button>
          <button class="action-chip-btn btn-del-note" style="color: #ef4444;">${ICONS.delete}</button>
        </div>
      `;

      card.querySelector(".btn-send-note").onclick = () => {
        insertTextIntoChatInput(note.text);
      };

      card.querySelector(".btn-copy-note").onclick = async () => {
        await navigator.clipboard.writeText(note.text);
        showToast("Note copied!", "success");
      };

      card.querySelector(".btn-del-note").onclick = () => {
        notes = notes.filter((n) => n.id !== note.id);
        saveState();
        renderActiveView();
        showToast("Note deleted", "info");
      };

      container.appendChild(card);
    });
  }

  /* ---------- Tasks & Todos View ---------- */
  function renderTodosView(container) {
    const total = todos.length;
    const completed = todos.filter((t) => t.done).length;
    const percent = total > 0 ? Math.round((completed / total) * 100) : 0;

    const topBox = document.createElement("div");
    topBox.className = "editor-box";
    topBox.innerHTML = `
      <div style="display: flex; gap: 6px;">
        <input type="text" id="todo-input-field" placeholder="Add a new action item or task..." style="flex: 1;" />
        <button class="btn-primary" id="btn-add-todo-task">Add</button>
      </div>
      <div style="display: flex; align-items: center; justify-content: space-between; font-size: 11px; margin-top: 4px;">
        <span>Progress (${completed}/${total})</span>
        <span style="font-weight: 700; color: var(--accent);">${percent}%</span>
      </div>
      <div class="topic-progress-track">
        <div class="topic-progress-fill" style="width: ${percent}%;"></div>
      </div>
    `;
    container.appendChild(topBox);

    topBox.querySelector("#btn-add-todo-task").onclick = () => {
      const inp = topBox.querySelector("#todo-input-field");
      const text = inp.value.trim();
      if (!text) return;
      todos.unshift({
        id: `todo-${Date.now().toString(36)}`,
        text,
        done: false,
        ts: Date.now()
      });
      inp.value = "";
      saveState();
      renderActiveView();
    };

    if (todos.length === 0) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.innerHTML = `<div>No tasks yet. Create one or convert any prompt to a task!</div>`;
      container.appendChild(empty);
      return;
    }

    todos.forEach((t) => {
      const item = document.createElement("div");
      item.className = `todo-item ${t.done ? "done" : ""}`;
      item.innerHTML = `
        <input type="checkbox" ${t.done ? "checked" : ""} />
        <span style="flex: 1; word-break: break-word;">${escapeHTML(t.text)}</span>
        <button class="icon-btn btn-del-todo" style="color: #ef4444; padding: 2px;">${ICONS.delete}</button>
      `;

      item.querySelector("input").onchange = (e) => {
        t.done = e.target.checked;
        saveState();
        renderActiveView();
      };

      item.querySelector(".btn-del-todo").onclick = () => {
        todos = todos.filter((item) => item.id !== t.id);
        saveState();
        renderActiveView();
      };

      container.appendChild(item);
    });
  }

  /* ---------- Analytics View ---------- */
  function renderAnalyticsView(container) {
    const totalPrompts = prompts.length;
    const totalWords = prompts.reduce((acc, p) => acc + p.words, 0);
    const totalTokens = prompts.reduce((acc, p) => acc + p.tokens, 0);
    const avgWords = totalPrompts > 0 ? Math.round(totalWords / totalPrompts) : 0;

    // Topic counts
    const topicCounts = { code: 0, debug: 0, reasoning: 0, writing: 0, general: 0 };
    prompts.forEach((p) => {
      topicCounts[p.topic] = (topicCounts[p.topic] || 0) + 1;
    });

    const grid = document.createElement("div");
    grid.className = "analytics-grid";
    grid.innerHTML = `
      <div class="stat-box">
        <span class="stat-value">${totalPrompts}</span>
        <span class="stat-label">Total Prompts</span>
      </div>
      <div class="stat-box">
        <span class="stat-value">~${totalTokens}</span>
        <span class="stat-label">Est. Prompt Tokens</span>
      </div>
      <div class="stat-box">
        <span class="stat-value">${totalWords}</span>
        <span class="stat-label">Total Words</span>
      </div>
      <div class="stat-box">
        <span class="stat-value">${avgWords}</span>
        <span class="stat-label">Avg Words / Prompt</span>
      </div>
    `;
    container.appendChild(grid);

    const topicContainer = document.createElement("div");
    topicContainer.className = "topic-bar-container";
    topicContainer.style.marginTop = "8px";
    topicContainer.innerHTML = `
      <div style="font-weight: 700; font-size: 11.5px; margin-bottom: 2px;">Topic Breakdown</div>
      ${Object.entries(topicCounts).map(([cat, count]) => {
        const pct = totalPrompts > 0 ? Math.round((count / totalPrompts) * 100) : 0;
        return `
          <div style="display: flex; flex-direction: column;">
            <div class="topic-row">
              <span style="text-transform: capitalize;">${cat}</span>
              <span style="color: var(--muted-dark);">${count} (${pct}%)</span>
            </div>
            <div class="topic-progress-track">
              <div class="topic-progress-fill" style="width: ${pct}%;"></div>
            </div>
          </div>
        `;
      }).join("")}
    `;
    container.appendChild(topicContainer);
  }

  /* ---------- Global History View ---------- */
  function renderChatsHistoryView(container) {
    if (chatsIndex.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <div>No past chat history indexed yet</div>
        </div>
      `;
      return;
    }

    chatsIndex.forEach((chat) => {
      const card = document.createElement("div");
      card.className = "turn-card";
      card.innerHTML = `
        <div class="card-top">
          <span style="font-weight: 700;">${escapeHTML(chat.title)}</span>
          <span class="turn-time">${formatDate(chat.ts)}</span>
        </div>
        <div style="font-size: 11.5px; color: var(--muted-dark);">${chat.promptCount || 0} Prompts</div>
      `;

      card.onclick = () => {
        if (location.pathname !== chat.path) {
          location.href = `${location.origin}${chat.path}`;
        }
      };

      container.appendChild(card);
    });
  }

  /* ---------- Settings View ---------- */
  function renderSettingsView(container) {
    const box = document.createElement("div");
    box.className = "settings-group";
    box.innerHTML = `
      <span class="settings-label">Color Theme Preset</span>
      <div class="theme-preset-picker">
        ${Object.entries(THEME_PRESETS).map(([key, p]) => `
          <div class="preset-dot ${themePreset === key ? "active" : ""}" data-preset="${key}" style="background: ${p.accent};" title="${p.name}"></div>
        `).join("")}
      </div>

      <span class="settings-label" style="margin-top: 6px;">Appearance</span>
      <div style="display: flex; gap: 6px;">
        <button class="chip ${compactMode ? "active" : ""}" id="btn-toggle-compact">Compact View</button>
        <button class="chip" id="btn-font-down">A-</button>
        <button class="chip" id="btn-font-up">A+</button>
      </div>

      <span class="settings-label" style="margin-top: 6px;">Data & Backup</span>
      <div style="display: flex; gap: 6px; flex-wrap: wrap;">
        <button class="btn-primary" id="btn-export-backup" style="font-size: 11px;">Backup JSON</button>
        <button class="action-chip-btn" id="btn-import-backup">Restore</button>
        <button class="action-chip-btn" id="btn-clear-chat" style="color: #ef4444;">Clear Current</button>
      </div>
    `;

    box.querySelectorAll(".preset-dot").forEach((dot) => {
      dot.onclick = () => {
        themePreset = dot.getAttribute("data-preset");
        accentColor = "";
        applyThemeStyles();
        saveState();
        renderActiveView();
      };
    });

    box.querySelector("#btn-toggle-compact").onclick = () => {
      compactMode = !compactMode;
      applyThemeStyles();
      saveState();
      renderActiveView();
    };

    box.querySelector("#btn-font-down").onclick = () => {
      fontScale = Math.max(0.85, +(fontScale - 0.05).toFixed(2));
      applyThemeStyles();
      saveState();
    };

    box.querySelector("#btn-font-up").onclick = () => {
      fontScale = Math.min(1.35, +(fontScale + 0.05).toFixed(2));
      applyThemeStyles();
      saveState();
    };

    box.querySelector("#btn-export-backup").onclick = () => exportAllDataBackup();
    box.querySelector("#btn-import-backup").onclick = () => importDataBackup();
    box.querySelector("#btn-clear-chat").onclick = () => {
      if (confirm("Reset prompt navigation metadata for this chat?")) {
        promptMeta = {};
        notes = [];
        todos = [];
        saveState();
        collectPrompts();
      }
    };

    container.appendChild(box);
  }

  /* ==========================================================================
     Export Handlers (Markdown, JSON, CSV, Printable HTML)
     ========================================================================== */
  function exportConversation(format = "md") {
    const chatTitle = document.title.replace(/ChatGPT/i, "").trim() || "ChatGPT_Session";
    const filename = sanitizeFileName(`${chatTitle}_${Date.now().toString(36)}`);

    if (format === "json") {
      const data = {
        title: chatTitle,
        url: location.href,
        exportedAt: new Date().toISOString(),
        prompts: prompts.map((p) => ({
          index: p.index,
          topic: p.topic,
          prompt: p.text,
          response: p.pairedResponse || null,
          timestamp: promptMeta[p.id]?.ts || null,
          pinned: !!promptMeta[p.id]?.pinned
        })),
        notes,
        todos
      };
      downloadBlob(JSON.stringify(data, null, 2), "application/json", `${filename}.json`);
      return;
    }

    if (format === "csv") {
      const rows = [
        ["Index", "Topic", "Prompt", "Response", "Pinned", "Timestamp"].map((v) => JSON.stringify(v)).join(",")
      ];
      prompts.forEach((p) => {
        rows.push([
          p.index,
          p.topic,
          p.text,
          p.pairedResponse || "",
          !!promptMeta[p.id]?.pinned,
          promptMeta[p.id]?.ts || ""
        ].map((v) => JSON.stringify(v)).join(","));
      });
      downloadBlob(rows.join("\n"), "text/csv", `${filename}.csv`);
      return;
    }

    // Markdown Export (Default)
    const lines = [];
    lines.push(`# ${chatTitle}`);
    lines.push(`*Exported via PromptNavi 2.0 on ${new Date().toLocaleString()}*`);
    lines.push(`- **Total Prompts**: ${prompts.length}`);
    lines.push(`- **Est. Tokens**: ~${prompts.reduce((a, b) => a + b.tokens, 0)}`);
    lines.push("");

    lines.push(`## 📌 Table of Contents`);
    prompts.forEach((p) => {
      lines.push(`${p.index}. [${p.text.slice(0, 50).replace(/[[\]]/g, "")}...](#prompt-${p.index})`);
    });
    lines.push("");

    lines.push(`---`);
    lines.push(`## 💬 Conversation Transcript`);
    prompts.forEach((p) => {
      lines.push(`### <a id="prompt-${p.index}"></a>#${p.index} [${p.topic.toUpperCase()}]`);
      lines.push(`**User:**`);
      lines.push(`> ${p.text.replace(/\n/g, "\n> ")}`);
      if (p.pairedResponse) {
        lines.push("");
        lines.push(`**ChatGPT:**`);
        lines.push(p.pairedResponse);
      }
      lines.push("");
    });

    if (notes.length > 0) {
      lines.push(`---`);
      lines.push(`## 📝 Notes & Scratchpad`);
      notes.forEach((n, i) => {
        lines.push(`${i + 1}. **${n.title || "Note"}**: ${n.text}`);
      });
      lines.push("");
    }

    if (todos.length > 0) {
      lines.push(`---`);
      lines.push(`## ✅ Action Items`);
      todos.forEach((t) => {
        lines.push(`- [${t.done ? "x" : " "}] ${t.text}`);
      });
      lines.push("");
    }

    downloadBlob(lines.join("\n"), "text/markdown", `${filename}.md`);
    showToast("📄 Exported Markdown successfully!", "success");
  }

  function downloadBlob(content, mimeType, filename) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function exportAllDataBackup() {
    chrome.storage.local.get(null, (data) => {
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `promptnavi-full-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    });
  }

  function importDataBackup() {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json";
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const data = JSON.parse(reader.result);
          if (data) {
            chrome.storage.local.set(data, () => {
              showToast("Data restored successfully!", "success");
              location.reload();
            });
          }
        } catch {
          showToast("Failed to parse backup JSON", "error");
        }
      };
      reader.readAsText(file);
    };
    input.click();
  }

  /* ==========================================================================
     UI Event Bindings & Drag/Resize Logic
     ========================================================================== */
  function bindUIEvents() {
    if (!shadowRoot) return;

    // Tabs navigation
    shadowRoot.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.onclick = () => {
        activeTab = btn.getAttribute("data-tab");
        renderActiveView();
        saveState();
      };
    });

    // Filter Chips
    shadowRoot.querySelectorAll(".chip[data-filter]").forEach((chip) => {
      chip.onclick = () => {
        shadowRoot.querySelectorAll(".chip[data-filter]").forEach((c) => c.classList.remove("active"));
        chip.classList.add("active");
        promptFilter = chip.getAttribute("data-filter");
        renderActiveView();
      };
    });

    // Prompt Search
    const searchInp = shadowRoot.getElementById("prompt-search-input");
    if (searchInp) {
      searchInp.oninput = (e) => {
        searchQuery = e.target.value;
        renderActiveView();
      };
    }

    // Header buttons
    shadowRoot.getElementById("btn-minimize").onclick = () => togglePillMode(true);
    shadowRoot.getElementById("btn-close").onclick = () => togglePillMode(true);
    shadowRoot.getElementById("btn-theme-toggle").onclick = () => {
      themeMode = themeMode === "dark" ? "light" : "dark";
      applyThemeStyles();
      saveState();
      renderActiveView();
    };
    shadowRoot.getElementById("btn-export-all").onclick = () => exportConversation("md");

    // Launcher Pill Click
    pillEl.onclick = () => togglePillMode(false);
  }

  function togglePillMode(toPill = null) {
    if (toPill === null) isPillMode = !isPillMode;
    else isPillMode = toPill;

    updateVisibilityModes();
    saveState();
  }

  function makeDraggable(handle) {
    if (!handle || !host) return;
    let startX = 0, startY = 0, initialLeft = 0, initialTop = 0;

    handle.onmousedown = (e) => {
      if (e.target.closest("button") || e.target.closest("input")) return;
      e.preventDefault();
      startX = e.clientX;
      startY = e.clientY;
      const rect = host.getBoundingClientRect();
      initialLeft = rect.left;
      initialTop = rect.top;

      const onMouseMove = (ev) => {
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;
        let nextTop = Math.max(10, Math.min(window.innerHeight - 80, initialTop + dy));
        let nextLeft = Math.max(10, Math.min(window.innerWidth - 100, initialLeft + dx));

        host.style.top = `${nextTop}px`;
        host.style.left = `${nextLeft}px`;
        host.style.right = "auto";
        panelPos = { top: nextTop, left: nextLeft, right: null };
      };

      const onMouseUp = () => {
        document.removeEventListener("mousemove", onMouseMove);
        document.removeEventListener("mouseup", onMouseUp);
        saveState();
      };

      document.addEventListener("mousemove", onMouseMove);
      document.addEventListener("mouseup", onMouseUp);
    };
  }

  function setupResizeHandlers() {
    const seHandle = shadowRoot.getElementById("resize-se");
    const swHandle = shadowRoot.getElementById("resize-sw");

    const attachResize = (handle, isLeft) => {
      if (!handle) return;
      handle.onmousedown = (e) => {
        e.preventDefault();
        e.stopPropagation();
        const startX = e.clientX;
        const startY = e.clientY;
        const startW = panelEl.offsetWidth;
        const startH = panelEl.offsetHeight;

        const onMove = (ev) => {
          const dw = (isLeft ? (startX - ev.clientX) : (ev.clientX - startX));
          const dh = ev.clientY - startY;
          const newW = Math.max(280, Math.min(540, startW + dw));
          const newH = Math.max(380, Math.min(window.innerHeight * 0.88, startH + dh));

          panelEl.style.width = `${newW}px`;
          panelEl.style.height = `${newH}px`;
          panelSize = { width: newW, height: newH };
        };

        const onUp = () => {
          document.removeEventListener("mousemove", onMove);
          document.removeEventListener("mouseup", onUp);
          saveState();
        };

        document.addEventListener("mousemove", onMove);
        document.addEventListener("mouseup", onUp);
      };
    };

    attachResize(seHandle, false);
    attachResize(swHandle, true);
  }

  /* ==========================================================================
     Global Keyboard Shortcuts & Extension Communication
     ========================================================================== */
  function bindGlobalShortcuts() {
    document.addEventListener("keydown", (e) => {
      // Toggle Panel / Pill via Alt + ' or Alt + P
      if (e.altKey && (e.code === "Quote" || e.key === "'" || e.key.toLowerCase() === "p")) {
        e.preventDefault();
        togglePillMode();
        return;
      }

      // Quick Search Focus: Alt + /
      if (e.altKey && e.key === "/") {
        e.preventDefault();
        if (isPillMode) togglePillMode(false);
        activeTab = "prompts";
        renderActiveView();
        setTimeout(() => shadowRoot?.getElementById("prompt-search-input")?.focus(), 100);
        return;
      }

      // Next / Previous Prompt Navigation: Alt + J / Alt + K or Alt + Down / Alt + Up
      if (e.altKey && (e.key.toLowerCase() === "j" || e.key === "ArrowDown")) {
        e.preventDefault();
        jumpPromptRelative(1);
        return;
      }
      if (e.altKey && (e.key.toLowerCase() === "k" || e.key === "ArrowUp")) {
        e.preventDefault();
        jumpPromptRelative(-1);
        return;
      }

      // Quick Templates Tab: Alt + T
      if (e.altKey && e.key.toLowerCase() === "t") {
        e.preventDefault();
        if (isPillMode) togglePillMode(false);
        activeTab = "templates";
        renderActiveView();
        return;
      }

      // Escape to close search or minimize
      if (e.key === "Escape") {
        const searchInp = shadowRoot?.getElementById("prompt-search-input");
        if (searchInp && searchInp === shadowRoot?.activeElement) {
          searchInp.blur();
        }
      }
    });

    // Listen for extension toolbar action message
    chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
      if (msg?.type === "TOGGLE_PROMPT_NAV") {
        togglePillMode();
        sendResponse({ success: true, isPillMode });
      }
    });
  }

  let currentNavIndex = 0;
  function jumpPromptRelative(delta) {
    if (prompts.length === 0) return;
    currentNavIndex = Math.max(0, Math.min(prompts.length - 1, currentNavIndex + delta));
    const target = prompts[currentNavIndex];
    if (target) {
      scrollToPrompt(target.id);
      showToast(`Jumped to Prompt #${target.index}`, "info", 1200);
    }
  }

  /* ==========================================================================
     Mutation Observer & SPA Chat Navigation Watcher
     ========================================================================== */
  function watchChatNavigation() {
    setInterval(() => {
      if (location.pathname !== lastPath) {
        lastPath = location.pathname;
        storageKey = `promptnavi_chat_${location.pathname.replace(/[^a-zA-Z0-9_-]/g, "_")}`;
        prompts = [];
        promptMeta = {};
        notes = [];
        todos = [];
        loadChatState().then(() => {
          collectPrompts();
        });
      }
    }, 600);
  }

  function initMutationObserver() {
    mainObserver = new MutationObserver(() => {
      collectPrompts();
    });

    mainObserver.observe(document.body, {
      childList: true,
      subtree: true
    });
  }

  /* ==========================================================================
     Initialization
     ========================================================================== */
  async function initializePromptNavi() {
    await loadGlobalSettings();
    await loadChatState();
    createUI();
    bindGlobalShortcuts();
    watchChatNavigation();
    initMutationObserver();

    // Initial collection
    setTimeout(() => {
      collectPrompts();
    }, 800);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initializePromptNavi);
  } else {
    initializePromptNavi();
  }
})();
