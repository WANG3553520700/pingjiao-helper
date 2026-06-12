// main.user.ts — 评教助手主入口

import { scan } from "./scanner";
import { applyPreset } from "./presets";
import type { PresetType, PresetResult } from "./presets";
import { loadByFingerprint, loadStrategy, save } from "./storage";
import { createPanel, updateSelections, showSmartConfig, removePanel } from "./panel";
import { fill, submit } from "./filler";

let currentSelections: PresetResult = {};
let currentStrategy: PresetType = "smart";
let currentRatios: number[] = [90, 10, 0, 0];

function main(): void {
  console.log("[评教助手] 脚本已启动，开始扫描...");
  const result = scan();
  console.log(`[评教助手] 扫描完成：${result.questions.length} 题，指纹=${result.fingerprint}`);
  if (result.questions.length === 0) {
    console.warn("[评教助手] 未检测到评教题目，请检查页面结构");
    return;
  }

  // 1. 尝试指纹匹配恢复
  const cached = loadByFingerprint(result.fingerprint);

  if (cached) {
    currentSelections = cached;
    currentStrategy = loadStrategy();
  } else {
    // 2. 指纹未命中 → 用策略偏好应用预设
    currentStrategy = loadStrategy();
    currentSelections = applyPreset(currentStrategy, result.questions, currentRatios);
  }

  // 3. 创建面板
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
      // 第一次点击：填写表单
      fill(result.questions, currentSelections);
      save(result.fingerprint, currentSelections, currentStrategy);
    },
    onSubmit: () => {
      // 第二次点击：提交（表单已填写）
      const ok = submit();
      if (!ok) {
        alert("未找到提交按钮，请手动提交。\n（评教选项已自动填写完毕）");
      }
    },
  });

  // 若初始策略为 smart，显示比例配置
  if (currentStrategy === "smart") {
    showSmartConfig(currentRatios);
  }
}

// 页面加载完成后延迟执行（等动态渲染）
setTimeout(main, 800);
