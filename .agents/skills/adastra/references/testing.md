# 自动化测试

改业务代码后的回归入口。给 Agent 看；命令与用例位置以本文件为准。完成标准见 [AGENTS.md](../../../AGENTS.md)。

## 命令

仓库根：

```bash
pnpm verify              # typecheck + lint + test + astro:golden（收工用这个）
pnpm test                # Vitest 全量
pnpm test math           # 只跑文件名含 math 的用例
pnpm vitest              # 监听
pnpm astro:golden        # 只跑天文黄金样例
pnpm typecheck
pnpm lint                # oxlint，包含 tests/ 与 scripts/
```

`pnpm build:release` 内部会先 `pnpm gate:data`、`pnpm catalog:production`，再 `pnpm verify`。发版构建失败时先看是许可门禁还是测试。

没有 GitHub Actions。回归靠完成前主动执行，全绿才算完成。

## 用例位置

| 层 | 框架 | 唯一允许的位置 | 禁止 |
|----|------|----------------|------|
| 逻辑 | Vitest 4，Node | `tests/**/*.test.ts` | `src/**/*.test.ts`、`src/**/__tests__/` |
| 星历门禁 | `node scripts/astronomy/check-golden.mjs` | `scripts/astronomy/golden.json` | 在测试里请求 JPL 或其他在线星历 |

`vitest.config.ts` 合并 `vite.config.ts`，所以 `@/` 别名直接可用。`include` 只有 `tests/**/*.test.ts`，`environment` 是 `node`。没有 jsdom，不渲染组件，不创建 WebGL 上下文。全量在秒级跑完。

Three.js 的画面由浏览器肉眼验收。代码里只测它收到的数值：矩阵、角度、uniform、`renderOrder`、错误码。覆盖的计算包括钳位与插值、天球几何、投影、模拟时钟与地方时、星表与星座、拾取、地理编码与定位、图层顺序和资源释放。

## 改动范围 → 必跑命令

| 改动 | 命令 |
|------|------|
| `src/**`、`tests/**`、`scripts/**`、Vite / Vitest 配置 | `pnpm verify` |
| 先看一组用例 | `pnpm test <文件名片段>`，收工前仍要 `pnpm verify` |
| 页面、布局、样式、交互 | `pnpm verify`，再用浏览器走拖拽、时间、图层、窄屏 |
| 纯文档、注释、`.agents/` | 可跳过 |

## 怎么写

被测模块叫什么，测试文件就叫什么：`src/shared/math/index.ts` → `tests/math.test.ts`。从 `@/` 导入被测代码。

```ts
import { describe, expect, it } from 'vitest'
import { clamp } from '@/shared/math'

describe('shared math', () => {
  it('clamps to inclusive bounds', () => {
    expect(clamp(-1, 0, 1)).toBe(0)
  })
})
```

- 测行为和契约，不把生产算法复述一遍再比对。
- 想测的 UI 行为先抽成纯函数。参照 `tests/compactPins.test.ts`、`tests/viewConstraints.test.ts`。
- 涉及时钟用假计时器，结束时 `vi.useRealTimers()`。参照 `tests/simulationClock.test.ts`：`vi.useFakeTimers()` 后把 `performance.now` 固定到已知时刻，再断言倍率推进。
- `it.skip` 必须写明原因。永远为真的断言视为死代码。
- 行为变更时改断言。不允许改生产代码去迁就旧断言。
- 共享的测试替身放 `tests/testSkyUniforms.ts`，不要在每个文件里再造一份天空 uniform。

## 现有用例对照

| 主题 | 文件 |
|------|------|
| 数学、投影、几何 | `math.test.ts`、`skyProjection.test.ts`、`skyGeometry.test.ts`、`skyMath.test.ts`、`overlayProjection.test.ts` |
| 时钟、地方时、步长 | `simulationClock.test.ts`、`dateTimeLocal.test.ts`、`timeStep.test.ts` |
| 星历、插值、Worker | `astronomyService.test.ts`、`attachAstroWorker.test.ts`；门禁是 `pnpm astro:golden` |
| 星表、星座、文案 | `catalogService.test.ts`、`brightStarsCoverage.test.ts`、`constellationData.test.ts`、`catalogI18n.test.ts`、`i18n.test.ts` |
| 拾取、视角、调度 | `skyPicker.test.ts`、`starPickGrid.test.ts`、`locateSkyTarget.test.ts`、`viewConstraints.test.ts`、`viewInertia.test.ts`、`skyViewController.test.ts`、`renderScheduler.test.ts`、`updateSkyOverlays.test.ts` |
| 渲染参数 | `layerRenderOrder.test.ts`、`atmosphereState.test.ts`、`syncAtmosphereUniforms.test.ts`、`shaderMaterials.test.ts`、`bodyVisualScale.test.ts`、`bodyAtlas.test.ts`、`gridLayer.test.ts`、`gpuQuality.test.ts`、`frameStats.test.ts` |
| 定位与生命周期 | `geocodingService.test.ts`、`geolocationService.test.ts`、`webglContextRecovery.test.ts`、`resourceLifecycle.test.ts` |
| 应用状态 | `appConfig.test.ts`、`appError.test.ts`、`skyPreferences.test.ts`、`syncReactView.test.ts`、`compactPins.test.ts`、`quickTargets.test.ts` |

## 明确不测

- 真实浏览器、WebGL 像素、Service Worker 缓存命中
- 浏览器定位和地理编码的真实网络（`geolocationService` / `geocodingService` 的测试替换外部调用）
- 把 `maxAngularErrorDegrees`（当前 0.02°）放宽来让 `golden.json` 变绿。改星历调用后若基准值要更新，必须写明数值来源
- `pnpm milkyway:dev` 生成的 `public/data/dev/` 纹理。缺失时运行时退回程序带，测试不依赖该文件

## 新增功能的测试义务

- 新增或修改纯计算：在 `tests/` 补对应用例
- 修 bug：先补能复现的回归用例
- 改 `astronomy-engine` 的调用方式：跑 `pnpm astro:golden`
- 只改文案 key：`tests/i18n.test.ts` 要仍能对上中英结构
