// scanner.ts — 题目扫描 + 指纹计算

/** 题目组（共享同一 name 的 radio / 单个 select / 单个 textarea） */
export interface QuestionGroup {
  name: string;
  label: string;
  type: "radio" | "select" | "textarea";
  options: string[];
  selectedIndex: number; // -1 无选中，-2 代表 textarea（无选项概念）
}

/** 指纹：所有题目标签拼接后 hash，同一套评教模板指纹一致 */
export interface ScanResult {
  fingerprint: string;
  questions: QuestionGroup[];
}

/**
 * 尝试从 input 的附近 DOM 节点提取题目标签文本。
 * 常见教务系统布局：<td>题目文本</td><td><input ...></td>
 */
function extractLabel(el: HTMLElement): string {
  // 策略1：往上找 <tr>，取第一个 <td> 的文本
  let row = el.closest("tr");
  if (row) {
    const firstTd = row.querySelector("td");
    if (firstTd) {
      const text = (firstTd.textContent || "").trim();
      if (text.length > 1 && text.length < 200) return text;
    }
  }

  // 策略2：找同 <td> 内前面的文本节点
  const td = el.closest("td");
  if (td) {
    const clone = td.cloneNode(true) as HTMLElement;
    // 移除其中的 input/select
    clone.querySelectorAll("input,select,textarea").forEach((e) => e.remove());
    const text = (clone.textContent || "").trim();
    if (text.length > 1 && text.length < 200) return text;
  }

  // 策略3：往上两层的文本
  const parent = el.parentElement;
  if (parent) {
    const prev = parent.previousElementSibling;
    if (prev) {
      const text = (prev.textContent || "").trim();
      if (text.length > 1 && text.length < 200) return text;
    }
  }

  // 兜底：直接用 name 属性
  return el.getAttribute("name") || el.tagName;
}

/** djb2 hash — 简单稳定，用于指纹 */
function hashStr(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) {
    h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  }
  return (h >>> 0).toString(16);
}

/** 扫描页面所有评教题目 */
export function scan(): ScanResult {
  const groups = new Map<string, QuestionGroup>();

  // 1. 扫描 radio
  document.querySelectorAll<HTMLInputElement>("input[type=radio]").forEach((r) => {
    const name = r.getAttribute("name");
    if (!name) return;

    let group = groups.get(name);
    if (!group) {
      group = {
        name,
        label: extractLabel(r),
        type: "radio",
        options: [],
        selectedIndex: -1,
      };
      groups.set(name, group);
    }

    // 获取选项文本：找同 label / 后面兄弟文本
    const optionText = getOptionText(r);
    const idx = group.options.indexOf(optionText);
    if (idx === -1) {
      group.options.push(optionText);
    }
    if (r.checked) {
      group.selectedIndex = group.options.indexOf(optionText);
    }
  });

  // 2. 扫描 select（跳过占位符如 "-- 请选择 --"）
  document.querySelectorAll("select").forEach((s, i) => {
    const name = s.getAttribute("name") || `_select_${i}`;
    const options: string[] = [];
    let selected = -1;
    let filteredIdx = 0;
    s.querySelectorAll("option").forEach((opt) => {
      const text = (opt.textContent || "").trim();
      if (!text) return;
      // 跳过占位符：空 value 或 "--" 开头或 "请选择" 开头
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
        selectedIndex: selected,
      });
    }
  });

  // 3. 扫描 textarea
  document.querySelectorAll("textarea").forEach((ta, i) => {
    const name = ta.getAttribute("name") || `_textarea_${i}`;
    groups.set(name, {
      name,
      label: extractLabel(ta),
      type: "textarea",
      options: [],
      selectedIndex: -2,
    });
  });

  // 转为数组，按 label 排序保持稳定顺序
  const questions = [...groups.values()].sort((a, b) => a.label.localeCompare(b.label));

  // 计算指纹
  const labelConcat = questions.map((q) => q.label).join("|");
  const fingerprint = hashStr(labelConcat);

  return { fingerprint, questions };
}

/** 获取 radio 选项的显示文本 */
function getOptionText(r: HTMLInputElement): string {
  // 策略1：同一 label 内文本
  const label = r.closest("label");
  if (label) {
    const text = (label.textContent || "").trim();
    if (text.length < 60) return text;
  }

  // 策略2：父 td 内排在 input 后面的文本
  const td = r.closest("td");
  if (td) {
    const text = (td.textContent || "").trim();
    if (text.length < 60) return text;
  }

  // 策略3：value 属性
  const val = r.getAttribute("value");
  if (val) return val;

  // 兜底
  return `选项${r.getAttribute("value") || ""}`;
}
