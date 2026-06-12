// filler.ts — 填写页面控件 + 触发事件 + 查找提交按钮

import type { QuestionGroup } from "./scanner";
import type { PresetResult } from "./presets";

/**
 * 按 selections 写入页面 radio/select/textarea。
 * 触发 click + change 事件，兼容主流前端框架（React/Vue/jQuery）。
 */
export function fill(questions: QuestionGroup[], selections: PresetResult): void {
  for (const q of questions) {
    const idx = selections[q.name];
    if (idx === undefined || idx === -1) continue;

    if (q.type === "radio") {
      const radios = document.querySelectorAll<HTMLInputElement>(
        `input[type=radio][name="${CSS.escape(q.name)}"]`
      );
      if (idx < radios.length) {
        const target = radios[idx];
        target.click();
        target.dispatchEvent(new Event("change", { bubbles: true }));
      }
    } else if (q.type === "select") {
      const sel = document.querySelector<HTMLSelectElement>(
        `select[name="${CSS.escape(q.name)}"]`
      );
      if (sel && typeof idx === "number" && idx >= 0) {
        // 按选项文本匹配（跳过占位符），而非按索引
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
      // textarea 填入文字
      if (typeof idx === "string") {
        const ta = document.querySelector<HTMLTextAreaElement>(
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

/**
 * 查找提交按钮并点击。
 * 逐级放宽策略：先去空白精确匹配 → 模糊匹配 → 备选文字。
 */
export function submit(): boolean {
  const candidates = document.querySelectorAll(
    "button, input[type=submit], input[type=button], a.btn, a.button, a.submit"
  );

  // 提取文本并压缩空白（"提 交" → "提交"）
  const getText = (el: Element): string =>
    ((el.textContent || "") + ((el as HTMLInputElement).value || ""))
      .replace(/\s+/g, "");

  // 第1轮：精确匹配「提交」
  for (let i = 0; i < candidates.length; i++) {
    if (getText(candidates[i]).includes("提交")) {
      (candidates[i] as HTMLElement).click();
      return true;
    }
  }

  // 第2轮：匹配「保存」「确认」「submit」
  for (let i = 0; i < candidates.length; i++) {
    const t = getText(candidates[i]);
    if (t.includes("保存") || t.includes("确认") || t.toLowerCase().includes("submit")) {
      (candidates[i] as HTMLElement).click();
      return true;
    }
  }

  // 第3轮：匹配 button type=submit
  for (let i = 0; i < candidates.length; i++) {
    const el = candidates[i];
    if (
      el.tagName === "BUTTON" &&
      (el as HTMLButtonElement).type === "submit"
    ) {
      (el as HTMLElement).click();
      return true;
    }
  }

  return false;
}
