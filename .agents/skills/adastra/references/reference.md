# Ad Astra 详细参考

[SKILL.md](../SKILL.md) 的扩展材料。改时间、星历、星表、投影或部署时按需阅读。长文原理仍在 `docs/`，与代码冲突时以代码为准。

## 关键文件索引

| 用途 | 路径 |
|------|------|
| 入口 | `src/main.tsx`（语言、错误边界；生产才注册 Service Worker） |
| 页面装配 | `src/app/App.tsx` |
| 每帧状态 | `src/app/hooks/useSimulationRef.ts`，类型 `SkySimulation` |
| 产品默认值 | `src/config/index.ts` |
| 天文常数 | `src/engine/coordinates/astroConstants.ts` |
| 地方时 | `src/engine/coordinates/dateTimeLocal.ts` |
| 地平 / 岁差 | `src/engine/coordinates/skyMath.ts` |
| 屏幕投影（含 GLSL） | `src/engine/render/skyProjection.ts` |
| 帧循环 | `src/engine/render/startSkyRenderLoop.ts` |
| 星历 | `src/engine/astronomy/astronomyService.ts` |
| Worker 协议 | `src/engine/astronomy/astroWorkerProtocol.ts`、`attachAstroWorker.ts`、`src/workers/astronomy.worker.ts` |
| 采样插值 | `src/engine/astronomy/bodyInterpolation.ts` |
| 星表加载 | `src/engine/catalog/catalogService.ts` |
| 星表打包 | `scripts/catalog/build-catalog.mjs`，源 `data/stars.yaml` |
| 许可门禁 | `scripts/catalog/check-release-gate.mjs`、`data/licenses/catalog-sources.json` |
| 黄金样例 | `scripts/astronomy/check-golden.mjs`、`scripts/astronomy/golden.json` |
| 视角约束 | `src/engine/interaction/viewConstraints.ts` |
| 错误 | `src/shared/errors/appError.ts` |
| 文案 | `src/i18n/messages/zh.ts`、`en.ts` |
| 主题变量 | `src/styles/tokens.css` |
| Docker | `docker/Dockerfile.frontend`、`docker/docker-compose.yml`、`docker/nginx.conf` |

## 时间

内部只有 UTC 毫秒。`datetime-local` 的地方时经 `parseDateTimeLocal(value, timeZone)` 换入 `SimulationClock`。

- 春令时空出来的时刻返回 `null`，不改成邻近分钟。
- 秋令时重复的那一分钟取较早的 UTC。
- 观测地点是纬经度；IANA 时区在城市上。手动坐标沿用当前城市的时区。
- 播放：`simulationUtc = pausedAt + (performance.now() - startedAt) * rate`。标签页隐藏后不补播。

`src/config/index.ts`：

| 常量 | 值 |
|------|----|
| `TIMELINE_RANGE_HOURS` | 8 |
| `defaultPlaybackSpeed` | 300（5 分钟/秒） |
| `defaultTimeStepId` | `hour` |
| `MEAN_YEAR_RATE` | 31_556_952（回归年秒数，1 年/秒） |

倍率 id：`realtime`、`fiveMinute`、`hour`、`day`、`year`、`decade`、`century`。步长 id：`hour`、`day`、`year`、`decade`、`century`。年和更长的步长按公历年数，不按固定毫秒。

## 坐标与视角

地平右手系：`+Y` 天顶，`+Z` 北，`+X` 西。方位角北为 0、向东增加。

| 常量 | 值 | 位置 |
|------|----|------|
| 默认朝向 | 方位 180°、仰角 0° | `VIEW_DEFAULT_*` |
| 仰角 | −30°～89° | `VIEW_ALTITUDE_MIN` / `MAX` |
| 视场 | 默认 100°，允许 38°～128° | `SKY_FOV_DEG` / `MIN` / `MAX` |
| 地平抬升 | 0.52 | `SKY_HORIZON_LIFT` |
| 黄赤交角 | 23.439° | `OBLIQUITY_DEG` |
| 曙暮光 | −6° / −12° / −18° | `astroConstants.ts` |

恒星用 `eqjHorizonMat`（地平 × IAU 1976 岁差）。行星已经是当日视赤道坐标，只乘地平矩阵。TypeScript 的 `projectSkyToNdc` 与 `skyProjection.ts` 里的 GLSL 必须保持同一公式。

## Worker 与太阳系快照

请求只有 `type: 'snapshot'`：

```ts
type AstroWorkerRequest = {
  type: 'snapshot'
  generation: number
  utcMillis: number
  lookAheadMillis: number
  observer: { latitude: number; longitude: number }
}
```

响应是 `snapshot`（带 `BodySnapshotWindow`）或 `error`。过时的 `generation` 丢弃。

主线程常量（`attachAstroWorker.ts`）：前瞻 6 小时，两次请求至少间隔 120 ms，页面隐藏时不发。拖动时间轴时 `SkySimulation.scrubbing` 为真，松手后再要终点窗口。窗口未覆盖当前时刻时不做外推；太阳可用 `estimateSunBodyInto` 兜底。

`BodySnapshot` 字段：`id`、`altitude`、`azimuth`、`raHours`、`decDeg`、`magnitude`、`phaseAngle`、`phaseFraction`，月亮另有 `synodicDeg`，土星另有 `ringTilt`。天体 id：`sun`、`moon`、`mercury`、`venus`、`mars`、`jupiter`、`saturn`、`uranus`、`neptune`。

插值：赤经赤纬按单位向量球面插值；方位走劣弧；高度、星等、相位线性插值。结果写入对象池，每帧不新建快照。

黄金样例钉的是 2024-01-01T00:00:00Z、北京（39.9042°N，116.4074°E，海拔 0）的太阳、月亮、木星。角误差阈值 0.02°。

## 星表

运行时根路径 `/data/v1`。`manifest.json` 的 `cache: 'no-cache'`，二进制 `?v=<catalogVersion>` 且 `cache: 'force-cache'`。

`CatalogFile.layout` 必须是 `float32-soa`。加载时核对 HTTP 状态、`byteLength`、SHA-256、`count`。失败抛 `AppError('catalog')`，可重试。名称索引是单独 JSON，字段 `id`、`name`、`nameEn`、`constellation`、`color`、`index`。

源星表 `data/stars.yaml` 约 420 颗：全天 V≤3.0，加上星座棒状图顶点 V≤4.5。`pnpm catalog:fixture` 生成 `public/data/v1/`。不要手改生成物。

`data/licenses/catalog-sources.json` 里 `productionAllowed` 仍为 `false` 时，`pnpm catalog:production` 必须失败。BSC5P、SAO、HYG 银河纹理在书面授权完成前不进生产包。`public/data/dev/milkyway.png` 缺失时银河用程序带。

## 图层与错误

`LayerState` 键：`stars`、`constellationLines`、`bodies`、`horizon`、`landscape`、`showBelowHorizon`、`ecliptic`、`celestialEquator`、`equatorialGrid`、`horizontalGrid`、`milkyWay`、`daylightEffect`。默认关闭的是地平以下、赤道网、地平网。视星等默认上限 `+5.5`，用二分后 `setDrawRange`，不重传顶点。

绘制从后到前：天空穹顶 → 银河 → 恒星 → 星座与网格 → 黄道/天赤道 → 地面 → 太阳系天体 → 地平圈 → 近地平裁切。DOM 标签在 WebGL 之上。具体 `renderOrder` 以 `tests/layerRenderOrder.test.ts` 锁定的相对关系为准。

`AppErrorCode`：`catalog`、`webgl`、`worker`、`service-worker`、`render`、`unknown`。无 WebGL2 不回退 Canvas2D。`AbortError` 不当作星表失败。

## 文案与偏好

用户可见字符串只加在 `zh` 与 `en` 两份词典，组件用 `useT()`。星名和星座名在星表索引里，切语言不重载星表。引擎目录不 `import` i18n。

地点、图层、视角、语言等可记住的选择在 `src/app/preferences/skyPreferences.ts`。窄屏断点 940px，左右钉住互斥，规则在 `src/app/compactPins.ts`。

## 部署

单容器 Nginx。`docker-compose.yml` 把宿主机 `${FRONTEND_PUBLISH_PORT:-8083}` 映到容器 8080。

- 带内容哈希的资源可以长缓存。
- `index.html` 与 `service-worker.js` 必须短缓存。
- `.bin` 以 `application/octet-stream` 提供。
- 开发服 `pnpm dev` 不注册 Service Worker，并注销已有的。`offline-shell` 插件只在 `apply: 'build'` 时运行。
