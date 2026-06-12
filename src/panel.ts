// panel.ts — 可视化配置面板 UI

import type { QuestionGroup, ScanResult } from "./scanner";
import type { PresetResult, PresetType } from "./presets";

const PANEL_ID = "pj-panel-root";
const PREFIX = "pj-";

export interface PanelCallbacks {
  onPreset: (type: PresetType) => PresetResult;
  onFill: () => void;
  onSubmit: () => void;
  onSelectionChange: (name: string, value: number | string) => void;
  onSmartRatiosChange: (ratios: number[]) => PresetResult;
}

/** 创建并挂载浮动面板 */
export function createPanel(
  scanResult: ScanResult,
  selections: PresetResult,
  callbacks: PanelCallbacks
): void {
  removePanel();

  const root = document.createElement("div");
  root.id = PANEL_ID;
  injectStyles();

  root.innerHTML = buildHTML(scanResult, selections);

  document.body.appendChild(root);
  bindEvents(root, callbacks);
  enableDrag(root);
}

/** 更新面板中的选择值 */
export function updateSelections(selections: PresetResult): void {
  for (const [name, val] of Object.entries(selections)) {
    // 下拉框
    const sel = document.querySelector<HTMLSelectElement>(
      `#${PANEL_ID} select[data-name="${CSS.escape(name)}"]`
    );
    if (sel && typeof val === "number" && val >= -1) {
      sel.value = String(val);
      continue;
    }
    // 文字题输入框
    const input = document.querySelector<HTMLInputElement>(
      `#${PANEL_ID} input[data-name="${CSS.escape(name)}"]`
    );
    if (input && typeof val === "string") {
      input.value = val;
    }
  }
}

/** 移除面板 */
export function removePanel(): void {
  const old = document.getElementById(PANEL_ID);
  if (old) old.remove();
}

/** 显示智能分散比例配置 */
export function showSmartConfig(ratios: number[]): void {
  const row = document.getElementById(`${PREFIX}smart-config`);
  if (row) row.style.display = "flex";
  // 同步输入框值
  for (let i = 0; i < 4; i++) {
    const input = document.getElementById(`${PREFIX}ratio-${i}`) as HTMLInputElement | null;
    if (input) input.value = String(ratios[i] ?? 0);
  }
  // 高亮智能分散按钮
  document.querySelectorAll(`.${PREFIX}preset-btn`).forEach((b) => b.classList.remove("active"));
  const smartBtn = document.querySelector(`.${PREFIX}smart-btn`);
  if (smartBtn) smartBtn.classList.add("active");
}

/** 隐藏智能分散比例配置 */
export function hideSmartConfig(): void {
  const row = document.getElementById(`${PREFIX}smart-config`);
  if (row) row.style.display = "none";
}

// ─── HTML ──────────────────────────────────────────

function buildHTML(result: ScanResult, selections: PresetResult): string {
  const presets: { id: PresetType; label: string }[] = [
    { id: "best", label: "全选最优" },
    { id: "worst", label: "全选最差" },
    { id: "middle", label: "选中间" },
    { id: "random", label: "随机打散" },
    { id: "smart", label: "智能分散" },
  ];

  const presetBtns = presets
    .map(
      (p) =>
        `<button class="${PREFIX}preset-btn${p.id === "smart" ? " " + PREFIX + "smart-btn" : ""}" data-preset="${p.id}">${p.label}</button>`
    )
    .join("");

  const questionRows = result.questions
    .map((q) => buildQuestionRow(q, selections))
    .join("");

  const qCount = result.questions.length;

  return `
    <div class="${PREFIX}header" id="${PREFIX}header">
      <span class="${PREFIX}title">📋 评教助手</span>
      <span class="${PREFIX}count">${qCount} 题</span>
    </div>
    <div class="${PREFIX}presets">${presetBtns}</div>
    <div class="${PREFIX}smart-config" id="${PREFIX}smart-config" style="display:none">
      <span class="${PREFIX}smart-label">分布比例：</span>
      <input type="number" class="${PREFIX}ratio-input" id="${PREFIX}ratio-0" min="0" max="100" value="90">%
      <input type="number" class="${PREFIX}ratio-input" id="${PREFIX}ratio-1" min="0" max="100" value="10">%
      <input type="number" class="${PREFIX}ratio-input" id="${PREFIX}ratio-2" min="0" max="100" value="0">%
      <input type="number" class="${PREFIX}ratio-input" id="${PREFIX}ratio-3" min="0" max="100" value="0">%
      <button class="${PREFIX}ratio-apply" id="${PREFIX}ratio-apply">应用</button>
    </div>
    <div class="${PREFIX}body">${questionRows}</div>
    <div class="${PREFIX}footer">
      <button class="${PREFIX}submit-btn ${PREFIX}submit-fill" id="${PREFIX}submit">📝 填写表单</button>
      <button class="${PREFIX}close-btn" id="${PREFIX}close">关闭</button>
    </div>
  `;
}

function buildQuestionRow(q: QuestionGroup, selections: PresetResult): string {
  const val = selections[q.name];
  const currentIdx = typeof val === "number" ? val : -1;
  const textVal = typeof val === "string" ? val : "";

  if (q.type === "textarea") {
    return `<div class="${PREFIX}row">
      <span class="${PREFIX}q-label" title="${esc(q.label)}">${esc(truncate(q.label, 40))}</span>
      <input type="text" class="${PREFIX}q-text" data-name="${esc(q.name)}"
        value="${esc(textVal)}"
        placeholder="输入评语..." />
    </div>`;
  }

  const options = q.options
    .map(
      (opt, oi) =>
        `<option value="${oi}"${oi === currentIdx ? " selected" : ""}>${esc(truncate(opt, 30))}</option>`
    )
    .join("");

  return `<div class="${PREFIX}row">
    <span class="${PREFIX}q-label" title="${esc(q.label)}">${esc(truncate(q.label, 40))}</span>
    <select class="${PREFIX}q-select" data-name="${esc(q.name)}">${options}</select>
  </div>`;
}

// ─── 事件 ──────────────────────────────────────────

function bindEvents(root: HTMLElement, callbacks: PanelCallbacks): void {
  // 预设按钮
  root.querySelectorAll(`.${PREFIX}preset-btn`).forEach((btn) => {
    btn.addEventListener("click", () => {
      const type = (btn as HTMLButtonElement).dataset.preset as PresetType;

      // 高亮当前按钮
      root.querySelectorAll(`.${PREFIX}preset-btn`).forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");

      if (type === "smart") {
        // 读取当前比例输入值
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

  // 智能分散比例应用按钮
  const ratioApply = root.querySelector(`#${PREFIX}ratio-apply`);
  if (ratioApply) {
    ratioApply.addEventListener("click", () => {
      const ratios = readRatios();
      const result = callbacks.onSmartRatiosChange(ratios);
      updateSelections(result);
    });
  }

  // 下拉框变化
  root.querySelectorAll(`.${PREFIX}q-select`).forEach((sel) => {
    sel.addEventListener("change", () => {
      const name = (sel as HTMLSelectElement).dataset.name || "";
      const idx = parseInt((sel as HTMLSelectElement).value, 10);
      callbacks.onSelectionChange(name, idx);
    });
  });

  // 文字题输入变化
  root.querySelectorAll(`.${PREFIX}q-text`).forEach((input) => {
    input.addEventListener("input", () => {
      const name = (input as HTMLInputElement).dataset.name || "";
      const text = (input as HTMLInputElement).value;
      callbacks.onSelectionChange(name, text);
    });
  });

  // 两段式提交按钮
  let filled = false;
  const submitBtn = root.querySelector(`#${PREFIX}submit`) as HTMLButtonElement | null;
  if (submitBtn) {
    submitBtn.addEventListener("click", () => {
      if (!filled) {
        callbacks.onFill();
        filled = true;
        submitBtn.textContent = "✅ 确认提交";
        submitBtn.classList.remove(`${PREFIX}submit-fill`);
        submitBtn.classList.add(`${PREFIX}submit-confirm`);
      } else {
        callbacks.onSubmit();
      }
    });
  }

  // 重置按钮状态的辅助函数
  const resetBtn = () => {
    if (submitBtn && filled) {
      filled = false;
      submitBtn.textContent = "📝 填写表单";
      submitBtn.classList.remove(`${PREFIX}submit-confirm`);
      submitBtn.classList.add(`${PREFIX}submit-fill`);
    }
  };

  // 用户修改选项 → 重置按钮
  const onSelectionWrapped = callbacks.onSelectionChange;
  callbacks.onSelectionChange = (name, value) => {
    resetBtn();
    onSelectionWrapped(name, value);
  };

  // 用户切换预设 → 重置按钮（包装 preset 回调）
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

  // 关闭
  const closeBtn = root.querySelector(`#${PREFIX}close`);
  if (closeBtn) {
    closeBtn.addEventListener("click", removePanel);
  }
}

// ─── 拖拽 ──────────────────────────────────────────

function enableDrag(root: HTMLElement): void {
  const header = root.querySelector(`#${PREFIX}header`) as HTMLElement | null;
  if (!header) return;

  let offsetX = 0,
    offsetY = 0,
    dragging = false;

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

// ─── 样式 ──────────────────────────────────────────

function injectStyles(): void {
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

// ─── 工具 ──────────────────────────────────────────

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function truncate(s: string, max: number): string {
  return s.length > max ? s.slice(0, max - 1) + "…" : s;
}

function readRatios(): number[] {
  const ratios: number[] = [];
  for (let i = 0; i < 4; i++) {
    const input = document.getElementById(`${PREFIX}ratio-${i}`) as HTMLInputElement | null;
    const v = parseInt(input?.value || "0", 10);
    ratios.push(isNaN(v) ? 0 : Math.max(0, Math.min(100, v)));
  }
  return ratios;
}
