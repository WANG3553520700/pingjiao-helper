// presets.ts — 5 种预设策略

import type { QuestionGroup } from "./scanner";

export type PresetType = "best" | "worst" | "middle" | "random" | "smart";

/** 默认文字题模板 */
export const DEFAULT_TEXT = "老师教学认真负责，课程收获很大";

/** 预设结果：name → 选项索引(number) 或 文字题文本(string) */
export type PresetResult = Record<string, number | string>;

/** 全选最优（每组的第一个选项，index 0；文字题填默认模板） */
export function allBest(questions: QuestionGroup[]): PresetResult {
  return Object.fromEntries(
    questions.map((q) => [q.name, q.type === "textarea" ? DEFAULT_TEXT : 0])
  );
}

/** 全选最差（每组的最后一个选项；文字题填默认模板） */
export function allWorst(questions: QuestionGroup[]): PresetResult {
  return Object.fromEntries(
    questions.map((q) => [
      q.name,
      q.type === "textarea" ? DEFAULT_TEXT : q.options.length > 0 ? q.options.length - 1 : -1,
    ])
  );
}

/** 全选中间（每组中间选项，偶数时取偏左；文字题填默认模板） */
export function allMiddle(questions: QuestionGroup[]): PresetResult {
  return Object.fromEntries(
    questions.map((q) => [
      q.name,
      q.type === "textarea" ? DEFAULT_TEXT : q.options.length > 0 ? Math.floor((q.options.length - 1) / 2) : -1,
    ])
  );
}

/** 随机打散（文字题填默认模板） */
export function allRandom(questions: QuestionGroup[]): PresetResult {
  return Object.fromEntries(
    questions.map((q) => [
      q.name,
      q.type === "textarea"
        ? DEFAULT_TEXT
        : q.options.length > 0
          ? Math.floor(Math.random() * q.options.length)
          : -1,
    ])
  );
}

/**
 * 智能分散：按 ratios 权重随机分配选项。
 * ratios 如 [90, 10, 0, 0] 表示 90% 选第0个选项，10% 选第1个。
 * 少于 ratio 项数的选项自动截断；文字题填默认模板。
 */
export function smartDisperse(questions: QuestionGroup[], ratios: number[] = [90, 10, 0, 0]): PresetResult {
  const result: PresetResult = {};
  const nonTextarea = questions.filter((q) => q.type !== "textarea");

  // 计算每个选项等级的目标数量
  const counts: number[] = ratios.map((r, i) => {
    if (i === ratios.length - 1) {
      // 最后一项用减法避免舍入误差
      return nonTextarea.length - ratios.slice(0, -1).reduce((sum, rr) => sum + Math.round(nonTextarea.length * rr / 100), 0);
    }
    return Math.round(nonTextarea.length * r / 100);
  });

  // 构建分配数组
  const assignments: number[] = [];
  counts.forEach((count, level) => {
    for (let i = 0; i < count; i++) assignments.push(level);
  });
  // 补齐/截断
  while (assignments.length < nonTextarea.length) assignments.push(0);
  const shuffled = assignments.slice(0, nonTextarea.length).sort(() => Math.random() - 0.5);

  nonTextarea.forEach((q, i) => {
    const level = shuffled[i];
    // 确保不超出该题选项数
    result[q.name] = Math.min(level, q.options.length - 1);
  });

  // 文字题填模板
  for (const q of questions) {
    if (q.type === "textarea") {
      result[q.name] = DEFAULT_TEXT;
    }
  }

  return result;
}

/** 按类型执行预设 */
export function applyPreset(
  type: PresetType,
  questions: QuestionGroup[],
  ratios?: number[]
): PresetResult {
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
