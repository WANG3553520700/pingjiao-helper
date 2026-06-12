// ==UserScript==
// @name         评教助手
// @namespace    https://github.com/pingjiao-helper
// @version      2.0.0
// @description  评教自动填写助手 — 可视化配置面板，支持预设策略与逐题微调
// @author       pingjiao-helper
// @match        *://*/*pj*
// @match        *://*/*pingjiao*
// @match        *://*/*jiaowu*
// @match        *://*/*xsd*
// @match        *://*/*xscj*
// @match        *://*/*zhjw*
// @match        *://*/*qg*
// @match        *://*/*edu*
// @match        *://*/*test-pj*
// @match        file:///*test-pj*
// @grant        none
// @run-at       document-end
// ==/UserScript==

"use strict";
(() => {
  // src/scanner.ts
  function extractLabel(el) {
    let row = el.closest("tr");
    if (row) {
      const firstTd = row.querySelector("td");
      if (firstTd) {
        const text = (firstTd.textContent || "").trim();
        if (text.length > 1 && text.length < 200) return text;
      }
    }
    const td = el.closest("td");
    if (td) {
      const clone = td.cloneNode(true);
      clone.querySelectorAll("input,select,textarea").forEach((e) => e.remove());
      const text = (clone.textContent || "").trim();
      if (text.length > 1 && text.length < 200) return text;
    }
    const parent = el.parentElement;
    if (parent) {
      const prev = parent.previousElementSibling;
      if (prev) {
        const text = (prev.textContent || "").trim();
        if (text.length > 1 && text.length < 200) return text;
      }
    }
    return el.getAttribute("name") || el.tagName;
  }
  function hashStr(s) {
    let h = 5381;
    for (let i = 0; i < s.length; i++) {
      h = (h << 5) + h + s.charCodeAt(i) | 0;
    }
    return (h >>> 0).toString(16);
  }
  function scan() {
    const groups = /* @__PURE__ */ new Map();
    document.querySelectorAll("input[type=radio]").forEach((r) => {
      const name = r.getAttribute("name");
      if (!name) return;
      let group = groups.get(name);
      if (!group) {
        group = {
          name,
          label: extractLabel(r),
          type: "radio",
          options: [],
          selectedIndex: -1
        };
        groups.set(name, group);
      }
      const optionText = getOptionText(r);
      const idx = group.options.indexOf(optionText);
      if (idx === -1) {
        group.options.push(optionText);
      }
      if (r.checked) {
        group.selectedIndex = group.options.indexOf(optionText);
      }
    });
    document.querySelectorAll("select").forEach((s, i) => {
      const name = s.getAttribute("name") || `_select_${i}`;
      const options = [];
      let selected = -1;
      let filteredIdx = 0;
      s.querySelectorAll("option").forEach((opt) => {
        const text = (opt.textContent || "").trim();
        if (!text) return;
        const val = opt.getAttribute("value") || "";
        if (val === "" && (/^--/.test(text) || /^请/.test(text))) return;
        if (opt.selected) selected = filteredIdx;
        options.push(text);
        filteredIdx++;
      });
      if (options.length > 0) {
        groups.set(name, {
          name,
          label: extractLabel(s),
          type: "select",
          options,
          selectedIndex: selected
        });
      }
    });
    document.querySelectorAll("textarea").forEach((ta, i) => {
      const name = ta.getAttribute("name") || `_textarea_${i}`;
      groups.set(name, {
        name,
        label: extractLabel(ta),
        type: "textarea",
        options: [],
        selectedIndex: -2
      });
    });
    const questions = [...groups.values()].sort((a, b) => a.label.localeCompare(b.label));
    const labelConcat = questions.map((q) => q.label).join("|");
    const fingerprint = hashStr(labelConcat);
    return { fingerprint, questions };
  }
  function getOptionText(r) {
    const label = r.closest("label");
    if (label) {
      const text = (label.textContent || "").trim();
      if (text.length < 60) return text;
    }
    const td = r.closest("td");
    if (td) {
      const text = (td.textContent || "").trim();
      if (text.length < 60) return text;
    }
    const val = r.getAttribute("value");
    if (val) return val;
    return `\u9009\u9879${r.getAttribute("value") || ""}`;
  }

  // src/presets.ts
  var DEFAULT_TEXT = "\u8001\u5E08\u6559\u5B66\u8BA4\u771F\u8D1F\u8D23\uFF0C\u8BFE\u7A0B\u6536\u83B7\u5F88\u5927";
  function allBest(questions) {
    return Object.fromEntries(
      questions.map((q) => [q.name, q.type === "textarea" ? DEFAULT_TEXT : 0])
    );
  }
  function allWorst(questions) {
    return Object.fromEntries(
      questions.map((q) => [
        q.name,
        q.type === "textarea" ? DEFAULT_TEXT : q.options.length > 0 ? q.options.length - 1 : -1
      ])
    );
  }
  function allMiddle(questions) {
    return Object.fromEntries(
      questions.map((q) => [
        q.name,
        q.type === "textarea" ? DEFAULT_TEXT : q.options.length > 0 ? Math.floor((q.options.length - 1) / 2) : -1
      ])
    );
  }
  function allRandom(questions) {
    return Object.fromEntries(
      questions.map((q) => [
        q.name,
        q.type === "textarea" ? DEFAULT_TEXT : q.options.length > 0 ? Math.floor(Math.random() * q.options.length) : -1
      ])
    );
  }
  function smartDisperse(questions, ratios = [90, 10, 0, 0]) {
    const result = {};
    const nonTextarea = questions.filter((q) => q.type !== "textarea");
    const counts = ratios.map((r, i) => {
      if (i === ratios.length - 1) {
        return nonTextarea.length - ratios.slice(0, -1).reduce((sum, rr) => sum + Math.round(nonTextarea.length * rr / 100), 0);
      }
      return Math.round(nonTextarea.length * r / 100);
    });
    const assignments = [];
    counts.forEach((count, level) => {
      for (let i = 0; i < count; i++) assignments.push(level);
    });
    while (assignments.length < nonTextarea.length) assignments.push(0);
    const shuffled = assignments.slice(0, nonTextarea.length).sort(() => Math.random() - 0.5);
    nonTextarea.forEach((q, i) => {
      const level = shuffled[i];
      result[q.name] = Math.min(level, q.options.length - 1);
    });
    for (const q of questions) {
      if (q.type === "textarea") {
        result[q.name] = DEFAULT_TEXT;
      }
    }
    return result;
  }
  function applyPreset(type, questions, ratios) {
    switch (type) {
      case "best":
        return allBest(questions);
      case "worst":
        return allWorst(questions);
      case "middle":
        return allMiddle(questions);
      case "random":
        return allRandom(questions);
      case "smart":
        return smartDisperse(questions, ratios);
    }
  }

  // src/storage.ts
  var STORAGE_KEY_PREFIX = "pj_";
  var STRATEGY_KEY = "pj_strategy";
  function loadByFingerprint(fingerprint) {
    const key = STORAGE_KEY_PREFIX + fingerprint;
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return null;
      const entry = JSON.parse(raw);
      if (entry.fingerprint === fingerprint) {
        return entry.selections;
      }
    } catch (e) {
    }
    return null;
  }
  function save(fingerprint, selections, strategy) {
    const entry = {
      fingerprint,
      selections,
      strategy,
      savedAt: Date.now()
    };
    try {
      localStorage.setItem(STORAGE_KEY_PREFIX + fingerprint, JSON.stringify(entry));
      localStorage.setItem(STRATEGY_KEY, strategy);
    } catch (e) {
      pruneOldEntries();
      try {
        localStorage.setItem(STORAGE_KEY_PREFIX + fingerprint, JSON.stringify(entry));
        localStorage.setItem(STRATEGY_KEY, strategy);
      } catch (e2) {
      }
    }
  }
  function loadStrategy() {
    try {
      const s = localStorage.getItem(STRATEGY_KEY);
      if (s && ["best", "worst", "middle", "random", "smart"].includes(s)) {
        return s;
      }
    } catch (e) {
    }
    return "smart";
  }
  function pruneOldEntries() {
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(STORAGE_KEY_PREFIX)) keys.push(k);
    }
    if (keys.length <= 20) return;
    const entries = keys.map((k) => {
      try {
        const e = JSON.parse(localStorage.getItem(k) || "{}");
        return { key: k, savedAt: e.savedAt || 0 };
      } catch (e) {
        return { key: k, savedAt: 0 };
      }
    }).sort((a, b) => a.savedAt - b.savedAt);
    const toDelete = entries.slice(0, entries.length - 20);
    toDelete.forEach((e) => localStorage.removeItem(e.key));
  }

  // src/panel.ts
  var PANEL_ID = "pj-panel-root";
  var PREFIX = "pj-";
  function createPanel(scanResult, selections, callbacks) {
    removePanel();
    const root = document.createElement("div");
    root.id = PANEL_ID;
    injectStyles();
    root.innerHTML = buildHTML(scanResult, selections);
    document.body.appendChild(root);
    bindEvents(root, callbacks);
    enableDrag(root);
  }
  function updateSelections(selections) {
    for (const [name, val] of Object.entries(selections)) {
      const sel = document.querySelector(
        `#${PANEL_ID} select[data-name="${CSS.escape(name)}"]`
      );
      if (sel && typeof val === "number" && val >= -1) {
        sel.value = String(val);
        continue;
      }
      const input = document.querySelector(
        `#${PANEL_ID} input[data-name="${CSS.escape(name)}"]`
      );
      if (input && typeof val === "string") {
        input.value = val;
      }
    }
  }
  function removePanel() {
    const old = document.getElementById(PANEL_ID);
    if (old) old.remove();
  }
  function showSmartConfig(ratios) {
    var _a;
    const row = document.getElementById(`${PREFIX}smart-config`);
    if (row) row.style.display = "flex";
    for (let i = 0; i < 4; i++) {
      const input = document.getElementById(`${PREFIX}ratio-${i}`);
      if (input) input.value = String((_a = ratios[i]) != null ? _a : 0);
    }
    document.querySelectorAll(`.${PREFIX}preset-btn`).forEach((b) => b.classList.remove("active"));
    const smartBtn = document.querySelector(`.${PREFIX}smart-btn`);
    if (smartBtn) smartBtn.classList.add("active");
  }
  function hideSmartConfig() {
    const row = document.getElementById(`${PREFIX}smart-config`);
    if (row) row.style.display = "none";
  }
  function buildHTML(result, selections) {
    const presets = [
      { id: "best", label: "\u5168\u9009\u6700\u4F18" },
      { id: "worst", label: "\u5168\u9009\u6700\u5DEE" },
      { id: "middle", label: "\u9009\u4E2D\u95F4" },
      { id: "random", label: "\u968F\u673A\u6253\u6563" },
      { id: "smart", label: "\u667A\u80FD\u5206\u6563" }
    ];
    const presetBtns = presets.map(
      (p) => `<button class="${PREFIX}preset-btn${p.id === "smart" ? " " + PREFIX + "smart-btn" : ""}" data-preset="${p.id}">${p.label}</button>`
    ).join("");
    const questionRows = result.questions.map((q) => buildQuestionRow(q, selections)).join("");
    const qCount = result.questions.length;
    return `
    <div class="${PREFIX}header" id="${PREFIX}header">
      <span class="${PREFIX}title">\u{1F4CB} \u8BC4\u6559\u52A9\u624B</span>
      <span class="${PREFIX}count">${qCount} \u9898</span>
    </div>
    <div class="${PREFIX}presets">${presetBtns}</div>
    <div class="${PREFIX}smart-config" id="${PREFIX}smart-config" style="display:none">
      <span class="${PREFIX}smart-label">\u5206\u5E03\u6BD4\u4F8B\uFF1A</span>
      <input type="number" class="${PREFIX}ratio-input" id="${PREFIX}ratio-0" min="0" max="100" value="90">%
      <input type="number" class="${PREFIX}ratio-input" id="${PREFIX}ratio-1" min="0" max="100" value="10">%
      <input type="number" class="${PREFIX}ratio-input" id="${PREFIX}ratio-2" min="0" max="100" value="0">%
      <input type="number" class="${PREFIX}ratio-input" id="${PREFIX}ratio-3" min="0" max="100" value="0">%
      <button class="${PREFIX}ratio-apply" id="${PREFIX}ratio-apply">\u5E94\u7528</button>
    </div>
    <div class="${PREFIX}body">${questionRows}</div>
    <div class="${PREFIX}footer">
      <button class="${PREFIX}submit-btn ${PREFIX}submit-fill" id="${PREFIX}submit">\u{1F4DD} \u586B\u5199\u8868\u5355</button>
      <button class="${PREFIX}close-btn" id="${PREFIX}close">\u5173\u95ED</button>
    </div>
  `;
  }
  function buildQuestionRow(q, selections) {
    const val = selections[q.name];
    const currentIdx = typeof val === "number" ? val : -1;
    const textVal = typeof val === "string" ? val : "";
    if (q.type === "textarea") {
      return `<div class="${PREFIX}row">
      <span class="${PREFIX}q-label" title="${esc(q.label)}">${esc(truncate(q.label, 40))}</span>
      <input type="text" class="${PREFIX}q-text" data-name="${esc(q.name)}"
        value="${esc(textVal)}"
        placeholder="\u8F93\u5165\u8BC4\u8BED..." />
    </div>`;
    }
    const options = q.options.map(
      (opt, oi) => `<option value="${oi}"${oi === currentIdx ? " selected" : ""}>${esc(truncate(opt, 30))}</option>`
    ).join("");
    return `<div class="${PREFIX}row">
    <span class="${PREFIX}q-label" title="${esc(q.label)}">${esc(truncate(q.label, 40))}</span>
    <select class="${PREFIX}q-select" data-name="${esc(q.name)}">${options}</select>
  </div>`;
  }
  function bindEvents(root, callbacks) {
    root.querySelectorAll(`.${PREFIX}preset-btn`).forEach((btn) => {
      btn.addEventListener("click", () => {
        const type = btn.dataset.preset;
        root.querySelectorAll(`.${PREFIX}preset-btn`).forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        if (type === "smart") {
          const ratios = readRatios();
          showSmartConfig(ratios);
          const result = callbacks.onSmartRatiosChange(ratios);
          updateSelections(result);
        } else {
          hideSmartConfig();
          const result = callbacks.onPreset(type);
          updateSelections(result);
        }
      });
    });
    const ratioApply = root.querySelector(`#${PREFIX}ratio-apply`);
    if (ratioApply) {
      ratioApply.addEventListener("click", () => {
        const ratios = readRatios();
        const result = callbacks.onSmartRatiosChange(ratios);
        updateSelections(result);
      });
    }
    root.querySelectorAll(`.${PREFIX}q-select`).forEach((sel) => {
      sel.addEventListener("change", () => {
        const name = sel.dataset.name || "";
        const idx = parseInt(sel.value, 10);
        callbacks.onSelectionChange(name, idx);
      });
    });
    root.querySelectorAll(`.${PREFIX}q-text`).forEach((input) => {
      input.addEventListener("input", () => {
        const name = input.dataset.name || "";
        const text = input.value;
        callbacks.onSelectionChange(name, text);
      });
    });
    let filled = false;
    const submitBtn = root.querySelector(`#${PREFIX}submit`);
    if (submitBtn) {
      submitBtn.addEventListener("click", () => {
        if (!filled) {
          callbacks.onFill();
          filled = true;
          submitBtn.textContent = "\u2705 \u786E\u8BA4\u63D0\u4EA4";
          submitBtn.classList.remove(`${PREFIX}submit-fill`);
          submitBtn.classList.add(`${PREFIX}submit-confirm`);
        } else {
          callbacks.onSubmit();
        }
      });
    }
    const resetBtn = () => {
      if (submitBtn && filled) {
        filled = false;
        submitBtn.textContent = "\u{1F4DD} \u586B\u5199\u8868\u5355";
        submitBtn.classList.remove(`${PREFIX}submit-confirm`);
        submitBtn.classList.add(`${PREFIX}submit-fill`);
      }
    };
    const onSelectionWrapped = callbacks.onSelectionChange;
    callbacks.onSelectionChange = (name, value) => {
      resetBtn();
      onSelectionWrapped(name, value);
    };
    const onPresetWrapped = callbacks.onPreset;
    callbacks.onPreset = (type) => {
      resetBtn();
      return onPresetWrapped(type);
    };
    const onSmartWrapped = callbacks.onSmartRatiosChange;
    callbacks.onSmartRatiosChange = (ratios) => {
      resetBtn();
      return onSmartWrapped(ratios);
    };
    const closeBtn = root.querySelector(`#${PREFIX}close`);
    if (closeBtn) {
      closeBtn.addEventListener("click", removePanel);
    }
  }
  function enableDrag(root) {
    const header = root.querySelector(`#${PREFIX}header`);
    if (!header) return;
    let offsetX = 0, offsetY = 0, dragging = false;
    header.addEventListener("mousedown", (e) => {
      dragging = true;
      offsetX = e.clientX - root.offsetLeft;
      offsetY = e.clientY - root.offsetTop;
      header.style.cursor = "grabbing";
      e.preventDefault();
    });
    document.addEventListener("mousemove", (e) => {
      if (!dragging) return;
      root.style.left = Math.max(0, e.clientX - offsetX) + "px";
      root.style.top = Math.max(0, e.clientY - offsetY) + "px";
      root.style.right = "auto";
    });
    document.addEventListener("mouseup", () => {
      if (dragging && header) header.style.cursor = "grab";
      dragging = false;
    });
  }
  function injectStyles() {
    if (document.getElementById(PREFIX + "styles")) return;
    const style = document.createElement("style");
    style.id = PREFIX + "styles";
    style.textContent = `
#${PANEL_ID} {
  position: fixed;
  top: 80px;
  right: 20px;
  width: 400px;
  max-height: 70vh;
  background: #fff;
  border-radius: 10px;
  box-shadow: 0 4px 24px rgba(0,0,0,.18);
  z-index: 99999;
  display: flex;
  flex-direction: column;
  font-size: 14px;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  color: #333;
}
.${PREFIX}header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 16px;
  background: #3498db;
  color: #fff;
  border-radius: 10px 10px 0 0;
  cursor: grab;
  user-select: none;
}
.${PREFIX}title { font-size: 16px; font-weight: 600; }
.${PREFIX}count { font-size: 12px; opacity: .85; }
.${PREFIX}presets {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 10px 12px;
  border-bottom: 1px solid #eee;
}
.${PREFIX}preset-btn {
  flex: 1;
  min-width: 60px;
  padding: 6px 8px;
  border: 1px solid #ddd;
  border-radius: 5px;
  background: #f8f8f8;
  cursor: pointer;
  font-size: 13px;
  white-space: nowrap;
  transition: background .15s;
}
.${PREFIX}preset-btn:hover { background: #e8f4fd; border-color: #3498db; }
.${PREFIX}preset-btn.active { background: #3498db; color: #fff; border-color: #3498db; }
.${PREFIX}body {
  flex: 1;
  overflow-y: auto;
  padding: 8px 12px;
  max-height: 45vh;
}
.${PREFIX}row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 0;
  border-bottom: 1px solid #f0f0f0;
  gap: 8px;
}
.${PREFIX}q-label {
  flex: 1;
  font-size: 13px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.${PREFIX}q-select {
  width: 130px;
  padding: 4px 6px;
  border: 1px solid #ddd;
  border-radius: 4px;
  font-size: 13px;
  background: #fff;
  flex-shrink: 0;
}
.${PREFIX}q-text {
  width: 130px;
  padding: 4px 6px;
  border: 1px solid #ddd;
  border-radius: 4px;
  font-size: 13px;
  flex-shrink: 0;
}
.${PREFIX}footer {
  display: flex;
  gap: 8px;
  padding: 10px 12px;
  border-top: 1px solid #eee;
}
.${PREFIX}submit-btn {
  flex: 1;
  padding: 8px;
  border: none;
  border-radius: 6px;
  cursor: pointer;
  font-size: 14px;
  font-weight: 600;
  color: #fff;
  transition: background .2s;
}
.${PREFIX}submit-fill { background: #3498db; }
.${PREFIX}submit-fill:hover { background: #2980b9; }
.${PREFIX}submit-confirm { background: #e74c3c; }
.${PREFIX}submit-confirm:hover { background: #c0392b; }
.${PREFIX}close-btn {
  padding: 8px 16px;
  background: #eee;
  border: 1px solid #ddd;
  border-radius: 6px;
  cursor: pointer;
  font-size: 14px;
}
.${PREFIX}close-btn:hover { background: #ddd; }
.${PREFIX}smart-config {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 6px 12px;
  border-bottom: 1px solid #eee;
  background: #f0f7ff;
  font-size: 12px;
}
.${PREFIX}smart-label { color: #666; white-space: nowrap; }
.${PREFIX}ratio-input {
  width: 44px;
  padding: 3px 4px;
  border: 1px solid #ccc;
  border-radius: 3px;
  font-size: 12px;
  text-align: center;
}
.${PREFIX}ratio-apply {
  padding: 3px 10px;
  background: #3498db;
  color: #fff;
  border: none;
  border-radius: 3px;
  cursor: pointer;
  font-size: 12px;
  margin-left: 4px;
}
.${PREFIX}ratio-apply:hover { background: #2980b9; }
`;
    document.head.appendChild(style);
  }
  function esc(s) {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function truncate(s, max) {
    return s.length > max ? s.slice(0, max - 1) + "\u2026" : s;
  }
  function readRatios() {
    const ratios = [];
    for (let i = 0; i < 4; i++) {
      const input = document.getElementById(`${PREFIX}ratio-${i}`);
      const v = parseInt((input == null ? void 0 : input.value) || "0", 10);
      ratios.push(isNaN(v) ? 0 : Math.max(0, Math.min(100, v)));
    }
    return ratios;
  }

  // src/filler.ts
  function fill(questions, selections) {
    for (const q of questions) {
      const idx = selections[q.name];
      if (idx === void 0 || idx === -1) continue;
      if (q.type === "radio") {
        const radios = document.querySelectorAll(
          `input[type=radio][name="${CSS.escape(q.name)}"]`
        );
        if (idx < radios.length) {
          const target = radios[idx];
          target.click();
          target.dispatchEvent(new Event("change", { bubbles: true }));
        }
      } else if (q.type === "select") {
        const sel = document.querySelector(
          `select[name="${CSS.escape(q.name)}"]`
        );
        if (sel && typeof idx === "number" && idx >= 0) {
          const targetText = q.options[idx];
          for (let oi = 0; oi < sel.options.length; oi++) {
            if ((sel.options[oi].textContent || "").trim() === targetText) {
              sel.selectedIndex = oi;
              sel.dispatchEvent(new Event("change", { bubbles: true }));
              break;
            }
          }
        }
      } else if (q.type === "textarea") {
        if (typeof idx === "string") {
          const ta = document.querySelector(
            `textarea[name="${CSS.escape(q.name)}"]`
          );
          if (ta) {
            ta.value = idx;
            ta.dispatchEvent(new Event("input", { bubbles: true }));
            ta.dispatchEvent(new Event("change", { bubbles: true }));
          }
        }
      }
    }
  }
  function submit() {
    const candidates = document.querySelectorAll(
      "button, input[type=submit], input[type=button], a.btn, a.button, a.submit"
    );
    const getText = (el) => ((el.textContent || "") + (el.value || "")).replace(/\s+/g, "");
    for (let i = 0; i < candidates.length; i++) {
      if (getText(candidates[i]).includes("\u63D0\u4EA4")) {
        candidates[i].click();
        return true;
      }
    }
    for (let i = 0; i < candidates.length; i++) {
      const t = getText(candidates[i]);
      if (t.includes("\u4FDD\u5B58") || t.includes("\u786E\u8BA4") || t.toLowerCase().includes("submit")) {
        candidates[i].click();
        return true;
      }
    }
    for (let i = 0; i < candidates.length; i++) {
      const el = candidates[i];
      if (el.tagName === "BUTTON" && el.type === "submit") {
        el.click();
        return true;
      }
    }
    return false;
  }

  // src/main.user.ts
  var currentSelections = {};
  var currentStrategy = "smart";
  var currentRatios = [90, 10, 0, 0];
  function main() {
    console.log("[\u8BC4\u6559\u52A9\u624B] \u811A\u672C\u5DF2\u542F\u52A8\uFF0C\u5F00\u59CB\u626B\u63CF...");
    const result = scan();
    console.log(`[\u8BC4\u6559\u52A9\u624B] \u626B\u63CF\u5B8C\u6210\uFF1A${result.questions.length} \u9898\uFF0C\u6307\u7EB9=${result.fingerprint}`);
    if (result.questions.length === 0) {
      console.warn("[\u8BC4\u6559\u52A9\u624B] \u672A\u68C0\u6D4B\u5230\u8BC4\u6559\u9898\u76EE\uFF0C\u8BF7\u68C0\u67E5\u9875\u9762\u7ED3\u6784");
      return;
    }
    const cached = loadByFingerprint(result.fingerprint);
    if (cached) {
      currentSelections = cached;
      currentStrategy = loadStrategy();
    } else {
      currentStrategy = loadStrategy();
      currentSelections = applyPreset(currentStrategy, result.questions, currentRatios);
    }
    createPanel(result, currentSelections, {
      onPreset: (type) => {
        currentStrategy = type;
        currentSelections = applyPreset(type, result.questions, currentRatios);
        save(result.fingerprint, currentSelections, currentStrategy);
        return currentSelections;
      },
      onSmartRatiosChange: (ratios) => {
        currentRatios = ratios;
        currentStrategy = "smart";
        currentSelections = applyPreset("smart", result.questions, ratios);
        save(result.fingerprint, currentSelections, currentStrategy);
        return currentSelections;
      },
      onSelectionChange: (name, value) => {
        currentSelections[name] = value;
        save(result.fingerprint, currentSelections, currentStrategy);
      },
      onFill: () => {
        fill(result.questions, currentSelections);
        save(result.fingerprint, currentSelections, currentStrategy);
      },
      onSubmit: () => {
        const ok = submit();
        if (!ok) {
          alert("\u672A\u627E\u5230\u63D0\u4EA4\u6309\u94AE\uFF0C\u8BF7\u624B\u52A8\u63D0\u4EA4\u3002\n\uFF08\u8BC4\u6559\u9009\u9879\u5DF2\u81EA\u52A8\u586B\u5199\u5B8C\u6BD5\uFF09");
        }
      }
    });
    if (currentStrategy === "smart") {
      showSmartConfig(currentRatios);
    }
  }
  setTimeout(main, 800);
})();
