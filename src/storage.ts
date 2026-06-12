// storage.ts — 指纹匹配存取 + 策略偏好

import type { PresetType, PresetResult } from "./presets";

const STORAGE_KEY_PREFIX = "pj_";
const STRATEGY_KEY = "pj_strategy";

interface StoredEntry {
  fingerprint: string;
  selections: PresetResult;
  strategy: PresetType;
  savedAt: number;
}

/** 读取指纹匹配的逐题配置；命中返回 selections，否则 null */
export function loadByFingerprint(fingerprint: string): PresetResult | null {
  const key = STORAGE_KEY_PREFIX + fingerprint;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const entry: StoredEntry = JSON.parse(raw);
    if (entry.fingerprint === fingerprint) {
      return entry.selections;
    }
  } catch {
    // corrupted data
  }
  return null;
}

/** 保存逐题配置 + 策略偏好 */
export function save(
  fingerprint: string,
  selections: PresetResult,
  strategy: PresetType
): void {
  const entry: StoredEntry = {
    fingerprint,
    selections,
    strategy,
    savedAt: Date.now(),
  };
  try {
    localStorage.setItem(STORAGE_KEY_PREFIX + fingerprint, JSON.stringify(entry));
    localStorage.setItem(STRATEGY_KEY, strategy);
  } catch {
    // localStorage 满了，清理旧数据
    pruneOldEntries();
    try {
      localStorage.setItem(STORAGE_KEY_PREFIX + fingerprint, JSON.stringify(entry));
      localStorage.setItem(STRATEGY_KEY, strategy);
    } catch {
      // 尽力了
    }
  }
}

/** 读取用户最后使用的策略偏好（指纹未命中时兜底） */
export function loadStrategy(): PresetType {
  try {
    const s = localStorage.getItem(STRATEGY_KEY);
    if (s && ["best", "worst", "middle", "random", "smart"].includes(s)) {
      return s as PresetType;
    }
  } catch {
    // ignore
  }
  return "smart"; // 默认智能分散
}

/** 清理旧条目（保留最近 20 个） */
function pruneOldEntries(): void {
  const keys: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && k.startsWith(STORAGE_KEY_PREFIX)) keys.push(k);
  }
  if (keys.length <= 20) return;

  // 按时间排序，删最旧的
  const entries = keys
    .map((k) => {
      try {
        const e: StoredEntry = JSON.parse(localStorage.getItem(k) || "{}");
        return { key: k, savedAt: e.savedAt || 0 };
      } catch {
        return { key: k, savedAt: 0 };
      }
    })
    .sort((a, b) => a.savedAt - b.savedAt);

  const toDelete = entries.slice(0, entries.length - 20);
  toDelete.forEach((e) => localStorage.removeItem(e.key));
}
