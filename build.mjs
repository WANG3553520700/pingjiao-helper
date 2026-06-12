// build.mjs — esbuild 打包用户脚本
import * as esbuild from "esbuild";
import { mkdirSync, writeFileSync } from "fs";

const watch = process.argv.includes("--watch");

const header = `// ==UserScript==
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
`;

const buildOpts = {
  entryPoints: ["src/main.user.ts"],
  bundle: true,
  format: "iife",
  target: "es2018",
  banner: { js: header.trimStart() },
  minify: false,
  write: false,
};

function write(result) {
  const out = result.outputFiles[0];
  mkdirSync("build", { recursive: true });
  writeFileSync("build/main.user.js", out.text);
  console.log(`✓ built → build/main.user.js (${out.text.length} bytes)`);
}

if (watch) {
  const ctx = await esbuild.context({ ...buildOpts, outfile: "build/main.user.js" });
  await ctx.watch();
  console.log("watching src/ for changes...");
} else {
  const result = await esbuild.build(buildOpts);
  write(result);
}
