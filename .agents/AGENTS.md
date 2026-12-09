# AGENTS 约定（Ad Astra 仓库）

本文件面向在本仓库工作的 AI 编码助手，与 `.agents/skills/adastra/`、`.agents/skills/code-style/` 一起生效。
架构与领域约定见 [`.agents/skills/adastra/SKILL.md`](./skills/adastra/SKILL.md)，字段与文件索引见 [reference.md](./skills/adastra/references/reference.md)，测试细则见 [testing.md](./skills/adastra/references/testing.md)。长文原理在 `docs/`，与代码冲突时以当前代码为准。

## 完成标准

- 改动 `src/**`、`tests/**`、`scripts/**`、`vite.config.ts` 或 `vitest.config.ts` 后，必须在仓库根执行 `pnpm verify`，失败则修到全绿再收工。不能只提示用户去跑。
- `pnpm verify` = `pnpm typecheck && pnpm lint && pnpm test && pnpm astro:golden`。只改其中一层时也不要拆开漏跑黄金样例：星历、坐标和时间很容易被顺手改坏。
- 动了页面、布局、样式或交互时，单测不覆盖 WebGL 与 DOM。`pnpm verify` 通过后，还要用浏览器把改过的操作走一遍（拖拽、时间、图层、窄屏）。
- 纯文档、注释、`.agents/` 改动可跳过。
- 新增功能必须随代码补测试；修 bug 先补能复现的回归用例。能抽成纯函数的行为，不要留成只能肉眼看的逻辑。

## 改动范围 → 命令

在**仓库根**执行：

| 改动 | 命令 |
|------|------|
| `src/**`、`tests/**`、`scripts/**`、Vite / Vitest 配置 | `pnpm verify` |
| 只想先看某一组用例 | `pnpm test <文件名片段>`，收工前仍要 `pnpm verify` |
| 页面 / 布局 / 交互 | `pnpm verify`，再用浏览器点过改动路径 |
| 提交前 | `pnpm verify` |

## 测试位置（硬性约束）

- 测试只允许放 `tests/**/*.test.ts`。禁止把 `*.test.ts` 或 `__tests__/` 写进 `src/`。
- Vitest 环境是 Node，没有 jsdom，不做组件渲染测试，不创建 WebGL 上下文。
- 天文数值门禁用 `pnpm astro:golden`（对照 `scripts/astronomy/golden.json`），不要在测试里现打外部星历。
