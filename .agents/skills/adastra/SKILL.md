---
name: adastra
description: Ad Astra 实时星空 PWA 的开发约定。用于在本仓库改 React 19 界面、Three.js/WebGL2 星空、astronomy-engine 太阳系采样、星表打包、中英文案或 Docker 静态部署时，保持时间、坐标、分层和数据门禁一致。
---

# Ad Astra

本技能用于在 Ad Astra 仓库内做开发。这是纯前端静态 PWA：给定地点和时刻，在浏览器里画科普级星空。运行时没有后端、没有远程星历 API。

需求与原理以 `docs/` 为长文，和代码不一致时以当前代码为准。本文件只保留改代码时必须守住的约定。

## Quick Reference

* 模拟时间只有 UTC 毫秒。界面上的日期时间是某个 IANA 时区下的民用地方时，经 `parseDateTimeLocal` 换进时钟。地点决定看到哪片天，时区只决定钟面。
* 高频状态（视角、播放时刻、每帧天体位置）放 `simulationRef` 和 DOM ref，不放 React state。React 只持有地点、图层、选中对象、语言等低频状态。
* 只有 `src/engine/astronomy/astronomyService.ts` 可以 `import 'astronomy-engine'`。Worker 复用这个模块，界面和渲染层不直接调星历。
* 恒星钉在 J2000 天球上，时间变化只更新地平 × 岁差矩阵。太阳、月亮、行星由 Worker 采样，主线程在窗口两端插值，窗口没跟上时不做外推。
* 投影、拾取和 DOM 标签共用同一套屏幕投影。不要在 GLSL 和 TypeScript 里各写一套。
* 文案只在 `src/i18n/messages/zh.ts` 与 `en.ts`。引擎不持有文案，不 `import` i18n。
* 星表来源未核验前，不要把 `data/licenses/catalog-sources.json` 的 `productionAllowed` 改成 `true`。
* 错误是 `AppError`（`code` + `retryable`）。无 WebGL2 时明确失败，不回退 Canvas2D。

## 技术栈

- 界面：React 19 + TypeScript 7 + Vite 8。`tsconfig` 的 `target` 为 ES2022，`lib` 为 ES2023，`verbatimModuleSyntax` 开启。构建目标 `es2023`。
- 星空：Three.js / WebGL2，自定义 GLSL。渲染分辨率固定 `devicePixelRatio = 1`。
- 星历：`astronomy-engine`，跑在 ES Module Worker 里。
- 样式：CSS Modules + `src/styles/tokens.css`，Lightning CSS。
- 检查：oxlint、Vitest 4（Node）、`pnpm astro:golden`。包管理器 pnpm 10。Node 20.19+ 或 22.12+。
- 部署：单 Nginx 容器，宿主机默认 `8083` → 容器 `8080`。生产构建注册 Service Worker；开发模式不注册。

## 项目结构

```text
src/
  app/            应用壳、低频 hooks、顶栏与侧栏
  features/       视口、时间、图层、详情、快速导航
  engine/
    clock/        SimulationClock：墙钟倍率推进 UTC
    astronomy/    星历、Worker 协议、插值、月相、星座连线
    coordinates/  赤道↔地平、岁差、地方时、天文常数
    catalog/      二进制星表加载与校验
    render/       场景、图层、材质、帧循环、昼夜
    interaction/  指针、视角约束、拾取、DOM 投影
    location/     浏览器定位与城市搜索
    performance/  帧统计与空闲降频
  workers/        astronomy.worker.ts
  i18n/           中英词典与显示名
  data/           城市、运行时星座数据
  config/         图层默认、播放倍率、快捷视角
  shared/         类型、AppError、数学、通用 UI
  styles/         tokens 与全局样式
data/             构建期星表 YAML 与许可清单
scripts/          星表打包、黄金样例、银河纹理、发布门禁
public/data/      构建生成的运行时星表；dev/ 为本地银河纹理
tests/            纯逻辑单测
docker/           静态站点镜像
docs/             原理、产品、测试、数据门禁
```

依赖方向：

```text
app / features → i18n → data
app / features → engine/* → shared / config / data
workers/astronomy.worker.ts → engine/astronomy
engine/astronomy、clock、catalog、location ↛ render、interaction、app、i18n
shared、config、data ↛ engine、app
```

## 分层约定

| 层 | 职责 | 约定 |
|----|------|------|
| `app/` | 装配页面和低频状态 | 不写投影、星历、矩阵 |
| `features/` | 功能 UI | 只渲染和转发事件。星空视口负责把采样回调注入渲染循环 |
| `engine/clock` | UTC 推进 | `simulationUtc = pausedAt + (performance.now - startedAt) * rate`。掉帧不按帧累加 |
| `engine/astronomy` | 太阳系快照 | 唯一星历入口。过时 `generation` 丢弃。拖时间轴时暂停精确采样，松手再要窗口 |
| `engine/coordinates` | 坐标与时间换算 | 纯函数。夏令时空洞返回 `null`，重复的那一分钟取较早的 UTC |
| `engine/catalog` | 星表 | 校验 HTTP、长度、SHA-256 和条数。失败抛 `AppError('catalog')` |
| `engine/render` | 绘制 | 不推进时间、不创建 Worker。恒星用一批 `Points`，禁止一颗星一个 Mesh |
| `engine/interaction` | 看与点 | 相机只表达朝向和视场。拾取不建 Three 对象 |
| `i18n` | 文案 | `useT()`。新增 key 必须中英一起加 |

## 领域规则

- 科普级精度：画面与肉眼大致相符。不要为了「更专业」加章动、卫星、彗星或望远镜指向。产品非目标见 `docs/product-design.md`。
- 地平系：`+Y` 天顶、`+Z` 北、`+X` 西。方位角北为零、向东增加。默认朝南、平视地平。仰角约 −30°～89°，视场约 38°～128°。
- 播放倍率、时间步长、默认图层、快捷视角只在 `src/config/index.ts`。天文常数在 `engine/coordinates/astroConstants.ts`。
- 昼夜由太阳高度连续计算：≥0° 白昼，0°～−6° 民用，−6°～−12° 航海，−12°～−18° 天文曙暮光，更低为夜晚。关掉「昼夜影响」时天空按夜晚画，太阳方向仍用于日盘。
- 视星等筛选在 CPU 上二分后 `setDrawRange`，不重建几何、不重传整表。默认上限 `+5.5`。
- 标签页隐藏时停 rAF，恢复后不补播后台时间。静止约 250 ms 一帧；交互后约 450 ms 满帧。
- 热路径不每帧分配临时向量和闭包。插值写入预分配槽位。
- 星表约 420 颗（全天 V≤3.0，外加星座棒状图顶点 V≤4.5），源文件 `data/stars.yaml`。`pnpm build` 用这份 fixture。BSC5P、SAO 和 HYG 银河纹理在书面授权完成前不进生产包。`pnpm milkyway:dev` 的纹理缺失时，银河退回程序噪声，构建不受影响。
- 城市快捷项在 `src/data/cities.ts`。手动经纬度沿用所选城市的 IANA 时区，不在客户端画时区多边形。
- 窄屏（≤940px）左右钉住互斥。触摸设备点手柄钉住，hover 展开只对精确指针生效。

## 修改导航

| 目标 | 改动位置 |
|------|----------|
| 新界面文案 | `src/i18n/messages/zh.ts` 与 `en.ts` 同步加 key，组件用 `useT()` |
| 播放倍率、图层默认、快捷视角 | `src/config/index.ts`，并补对应测试 |
| 地方时、夏令时、儒略日 | `engine/coordinates/dateTimeLocal.ts` 等，测 `tests/dateTimeLocal.test.ts` |
| 地平矩阵、岁差、投影 | `engine/coordinates/`、`engine/render/skyProjection.ts`。GLSL 与 TS 必须同一公式 |
| 太阳系采样、插值、月相 | `engine/astronomy/`。改星历调用后跑 `pnpm astro:golden` |
| Worker 协议 | `astroWorkerProtocol.ts`、`attachAstroWorker.ts`、`workers/astronomy.worker.ts` 一起改 |
| 拾取、拖拽、视角约束 | `engine/interaction/`。约束是纯函数，先写测试再接到控制器 |
| 昼夜、图层顺序、天体外观 | `engine/render/`。测状态和 uniform，不测像素 |
| 星表字段或打包 | `data/stars.yaml`、`scripts/catalog/build-catalog.mjs`、`engine/catalog/catalogService.ts` |
| 数据能否进生产包 | `docs/data-release-gate.md` 与 `data/licenses/catalog-sources.json`。缺书面授权就保持 `productionAllowed: false` |
| 错误码 | `shared/errors/appError.ts`，面板文案走 i18n |
| 部署 | `docker/`。改前端后重建镜像。`index.html` 与 `service-worker.js` 必须短缓存 |

## 快速决策树

- **症状：行星跳变或停在旧位置**
  - 先看：是否在采样窗口两端做了外推。窗口没跟上时沿用上一帧，太阳用低精度估算兜底
  - 再看：Worker 响应的 `generation` 是否过时仍被采用
- **症状：拖时间轴时太阳系卡住、恒星却在动**
  - 恒星矩阵每帧更新；行星等新窗口。拖动时 `simulation.scrubbing` 为真，松手后才请求终点窗口
- **症状：标签和星点错开**
  - DOM 投影与顶点着色器是否仍调用同一套投影。两者必须读同一帧的时间和矩阵
- **症状：改了时刻，星星整表重传**
  - 时间变化只更新 3×3 uniform。视星等变化只改 `drawRange`
- **症状：白昼仍满天星，或夜晚天空不暗**
  - 看太阳高度对应的 `daylight / twilight / warmth`，以及「昼夜影响」图层。不要另写一套根据钟面小时变色的逻辑
- **症状：夏令时时刻存进去后偏了一小时**
  - 空洞时刻应得到 `null`。重复的那一分钟取较早的 UTC
- **症状：星表加载失败**
  - `CatalogService` 对长度、SHA-256、条数不一致会抛 `catalog`。不要跳过校验或混用不同版本的二进制和名称索引
- **症状：生产构建带上了未授权星表**
  - `pnpm catalog:production` 在 `productionAllowed === false` 时必须失败。不要绕过 `scripts/catalog/check-release-gate.mjs`
- **症状：页面改了、线上没变**
  - 重新构建镜像。Service Worker 缓存的是带内容哈希的壳；`index.html` 与 `service-worker.js` 不能长缓存
- **症状：开发时热更新不生效，或离线壳干扰调试**
  - 开发模式不注册 Service Worker，并会注销已有的。不要在 `pnpm dev` 里打开 `offline-shell` 插件

## 开发常见操作

```bash
pnpm install --frozen-lockfile
pnpm dev                 # http://localhost:5173/ ，无 Service Worker
pnpm verify              # typecheck + lint + test + astro:golden
pnpm build && pnpm preview
pnpm catalog:fixture     # 由 data/stars.yaml 生成 public/data/v1/
pnpm gate:data           # 生产星表许可门禁
pnpm milkyway:dev        # 本地银河纹理，缺失时运行时退回程序带
```

Docker：

```bash
docker compose -f docker/docker-compose.yml --env-file docker/.env up -d --build
```

## 提交前自检清单

- 星历仍只有 `astronomyService.ts` 一处 import
- 模拟时间仍是 UTC 毫秒；地方时只在界面边界转换
- 每帧变化没有推进到 React state
- 投影公式在 GLSL 和 TypeScript 中仍然是同一份
- 新增文案中英 key 对齐
- 未授权星表没有打开 `productionAllowed`
- 新行为有 `tests/` 中的纯逻辑用例；星历相关跑过黄金样例
- 按 [AGENTS.md](../../AGENTS.md) 执行过 `pnpm verify`

## 深度参考

| 场景 | 文档 |
|------|------|
| 文件索引、时间、坐标、Worker、星表、部署 | [reference.md](references/reference.md) |
| 回归命令、用例位置、怎么写测试 | [testing.md](references/testing.md) |
| 分层、时钟、Worker、渲染、拾取 | [docs/technical.md](../../../docs/technical.md) |
| 天球、坐标、折射、月相 | [docs/astronomy.md](../../../docs/astronomy.md) |
| 交互与界面 | [docs/product-design.md](../../../docs/product-design.md) |
| 星表许可 | [docs/data-release-gate.md](../../../docs/data-release-gate.md) |
| 代码怎么写 | [code-style](../code-style/SKILL.md) |
