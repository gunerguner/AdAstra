---
name: code-style
description: Ad Astra 仓库的代码风格规范，约束重复代码、现代 TypeScript 用法、简练、文件与函数规模，以及测试代码质量。编写、修改或评审 src/、tests/、scripts/ 时遵循。
---

# 代码风格规范

在 Ad Astra 仓库内写代码时遵循以下规范。仓库架构与领域约定见 [adastra skill](../adastra/SKILL.md)；本文件只管代码长什么样。

版本下限：React 19、TypeScript 7、Vite 8。`tsconfig.json` 的 `lib` 为 ES2023，`verbatimModuleSyntax` 开启，构建 `target` 为 `es2023`。`toSorted` / `toReversed` / `with` / `at` 可用。`Object.groupBy` 属于 ES2024，不使用。

## 1. 不重复、不冗余

- **单一实现**：同一逻辑只允许存在一份。写新功能前先搜是否已有等价实现（`engine/coordinates`、`engine/astronomy`、`engine/render/skyProjection.ts`、`shared/math`、`app/hooks`、`i18n`）。星历只在 `astronomyService.ts`。屏幕投影只在 `skyProjection.ts`（含 GLSL 片段）。地方时只在 `dateTimeLocal.ts`。
- **相似代码超过 3 处才抽象**；2 处相似允许重复，宁要两段直白代码也不要一个牵强的抽象。
- **不留临时代码**：调试用 `console.log`、注释掉的旧代码、`TODO`/`FIXME` 残留、只为先跑通的绕路逻辑，提交前必须清掉或转成正式实现。`logAppError` 是正式错误日志，不是调试残留。
- **不留死代码**：未被引用的函数、类型、常量、图层、文案 key、样式一并删除。需要时从 git 历史找回。
- **不加无用防御**：不为不可能发生的情况写分支。信任项目内的类型契约。星表字节、Worker 消息和用户输入仍要校验。

## 2. 现代语言风格

**TypeScript / React**

- `const` 优先、箭头函数、模板字符串、可选链 `?.` 与空值合并 `??`；`async/await` 而非 `.then` 链。
- 无分号、单引号，与现有文件一致。一次改动内风格跟所在文件走。
- 类型从使用处推导，避免冗余显式标注。导出的数据结构用 `type` 或 `interface`，与周围文件一致。联合字面量优于 `enum`：错误码是 `AppErrorCode`，图层是 `LayerState`。
- `verbatimModuleSyntax`：类型导入写成 `import type`。值与类型混在一条语句时，类型成员标 `type`。
- 不用 `any`。确需逃逸时用 `unknown` 再收窄。不写 `!` 非空断言，除非紧邻的代码已经证明非空。
- 固定字面量用 `as const`。既要校验形状、又要保留字面量时用 `satisfies`（见 `defaultLayers satisfies LayerState`）。缺省填充用 `??=`。`catch` 的错误不用就省略绑定。
- 数组处理用 `map` / `filter` / `find` / `some` / `flatMap`。查找不要写 `filter(...)[0]`。建索引用 `new Map` 或 `Object.fromEntries`。不可变更新用 `toSorted` / `toReversed` / `with` / `at`，不直接改入参。分组用 `Map` 或 `reduce`。
- 组件是函数组件，默认导出。不新写 `React.FC`。类组件只保留错误边界这种生命周期需要。可复用逻辑放 `use*` hook；纯计算放 `engine/` 或 `shared/`，里面不调用 `setState`。
- 跨目录引用写 `@/`。同一目录及其子文件用 `./`。Node 内置模块和第三方包仍用包名。
- 样式放同目录 `*.module.css`，颜色和字号走 `src/styles/tokens.css` 的变量。不在组件里另写一套硬编码主题色。
- 文案不写进组件字符串。用户可见文字走 `useT()`，中英词典一起改。
- 热路径（`startSkyRenderLoop`、插值、投影）不在每帧 `new` 向量、不在循环里创建闭包。结果写入已有槽位。

**脚本（`scripts/**/*.mjs`）**

- ESM，`node:` 前缀引入内置模块。与现有打包脚本一样用普通函数，不引入 TypeScript 编译步骤。

## 3. 简练、优雅

- **先想清楚再写**：能用一段直白代码解决的，不引入基类、回调参数或配置项。
- **禁止过度设计**：不为以后可能预留参数、钩子、泛型。本仓库没有账号、没有路由、没有全局 store，不要顺手加上。
- **早返回**：先处理边界与错误，主逻辑不留缩进金字塔。嵌套不超过 2–3 层。
- **命名表意**：名字说清是什么、做什么。函数名用动词，布尔用 `is` / `has` 或 `retryable` 这类已有词。避免 `data2`、`tmp`、`flag`。
- **注释只写为什么**：文件头一句话说明职责可以留。解释坐标约定、采样窗口、许可门禁的注释才值得留。代码已经表达的步骤不要再注释一遍。
- **删比加好**：修改时优先考虑能否删掉代码达到目的。

## 4. 规模控制

| 对象 | 上限 | 超限处理 |
|------|------|----------|
| 单文件 | 约 300 行 | 按职责拆到同目录。`SkyViewController.ts` 已接近上限，新交互先抽纯函数 |
| 单函数 | 约 50 行 | 抽出内聚的私有函数，命名即注释 |
| 单个组件 | 约 250 行 | 计算放 hook 或 `engine/`，面板拆子组件。`App.tsx` 只做装配 |
| 函数参数 | ≤ 4 个 | 更多则收成参数对象 |
| 嵌套深度 | ≤ 3 层 | 早返回、提取函数 |

- 拆分标准是职责单一，不是机械行数。一个函数做一件事。
- 渲染循环可以长，但每一步应是一次具名调用，不把新图层的创建过程内联进循环体。

## 5. 改动边界

- 只改与任务相关的代码。发现邻近问题可以修，但保持 diff 聚焦，不做无谓的重排、重命名、重格式化。
- 触碰到的旧代码若违反本规范，鼓励小范围顺手修正。大规模重写应当是独立任务。
- 新增功能先遵循 [adastra skill](../adastra/SKILL.md) 的修改导航。风格规范不覆盖分层和数据契约。
- 不手改 `public/data/v1/` 的生成物。改星表源或打包脚本后重新跑 `pnpm catalog:fixture`。
- `public/data/dev/` 是本地银河纹理，不要为了生产构建去依赖它。

## 6. 测试代码

测试与业务代码遵守同一套规范，另有：

- **测行为和契约**：矩阵、角度、UTC、错误码、图层顺序、uniform 数值。不把生产算法复述一遍再比对，也不做截图像素对比。
- **不测渲染**：Three.js 场景和 React 组件不进测试。想测的行为先抽成纯函数。
- **涉及时钟用假计时器**，结束时 `vi.useRealTimers()`，参照 `tests/simulationClock.test.ts`。
- **不留过时测试**：行为变更时同步改断言。不允许改生产代码去迁就旧断言。
- **不留僵尸用例**：`it.skip` 必须写明原因。永远为真的断言视为死代码。
- **位置与命令**：只放 `tests/**/*.test.ts`。见 [testing.md](../adastra/references/testing.md) 和 [AGENTS.md](../../AGENTS.md)。
- **命名表意**：`it` 的句子说清场景和期望。文件名对齐被测模块，如 `dateTimeLocal.test.ts`。
- **黄金样例**：改 `astronomy-engine` 的调用方式时更新 `scripts/astronomy/golden.json` 要有明确的数值来源，不能为了让门禁变绿而放宽 0.02° 阈值。

## 7. 提交前自检

- [ ] 没有复制出来的第二份实现；`console.log` 已清除
- [ ] 没有注释掉的代码块、未引用的死代码
- [ ] 没有为假设性需求预留的参数、分支、抽象
- [ ] 新代码用的是项目当前的风格（无分号、`import type`、函数组件）
- [ ] 文件和函数规模在限额内
- [ ] 中英文字典 key 一致
- [ ] 测试与本次改动同步，并按 [AGENTS.md](../../AGENTS.md) 真正执行过 `pnpm verify`
