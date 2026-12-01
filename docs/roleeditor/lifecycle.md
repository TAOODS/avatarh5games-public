# 角编 ↔ H5 周期协议

日期：2026-10-09。任意玩法共用。本文写 **H5 侧怎么认周期、何时算拉起成功、各出口怎么走**。

叠层离开 / 客态 / `restoreH5` 细节见 [overlays.md](overlays.md)。运输与关页指令见 [bridge.md](bridge.md)。

## 总览

```text
角编 jump_web 打开 H5
  → WebView 加载文档 + 注入 MetaX
  → H5 boot：假桥(可选) → install 运输层 → 业务首屏
  →（活动中）叠层 Ask → 关 Web → 角编 3D/客态
  → 角编再 jump_web（同 preUnique + 还原 query + source=mw）
  → 或：玩家关页 / 新建 ugc / 退出活动 → 不还原
```

现网**每次** `jump_web` 都重载文档。不要假设 JS 实例、内存、未持久化的 UI 状态还在。

## 阶段表

| 阶段 | 谁触发 | H5 侧表现 | 角编侧要点 |
|------|--------|-----------|------------|
| A. 投放就绪 | H5 包发布 | `dist` 可访问 | Banner / GM 配好入口 URL |
| B. 首次拉起 | 角编 `jump_web` | 新文档；query 至少 `activityId` | 同一玩法固定 `preUnique` |
| C. Boot 成功 | H5 自己 | 见下方「拉起成功」 | 无需等 H5 回包也能开页；有桥后 Ask 才通 |
| D. 活动中 | 玩家 | 页面内导航；HTTP / Ask | Hub 处理 open/draft Ask |
| E. 切出叠层 | H5 Ask 成功后关 Web | 文档应被卸掉 | 开试穿 / 客态 / 编辑器 |
| F. 叠层回来 | 角编再 `jump_web` | 新文档 + 还原 query + `source=mw` | 同一 `preUnique`；透传 extra 快照 |
| G. 终态退出 | 关 Web 且不还原 | 无二次 jump | 新建 ugc、玩家关页、活动结束出口 |

## H5「拉起成功」判定（Boot）

**没有**单独的 `H5Ready_Ask`（除非角编日后 catalog 增加）。H5 侧约定：

```text
1. index.html 已注入 __roleeditorMetaXExec / __roleeditorMetaXPost
2. installDevMetaXBridge()（仅 ?devBridge=1 且非手机）
3. install() 挂上 mwTransToWeb 与 request/http
4. React 根挂载；首屏不因缺桥而白屏崩溃
5. （有桥时）可完成至少一次 open 能力探测，例如 UserProfile 或业务首包 HTTP
```

| 环境 | 「成功」最低标准 |
|------|------------------|
| 真机 / 模拟器 WebView | MetaX 可用 + `install()` 完成 + 首屏可交互；业务数据来自 HttpProxy |
| Windows DevBridge | 假桥连上 + `install()` 完成；**不算上线验收** |
| 裸浏览器 | 仅 UI / mock；无 MetaX 时不得假装联调通过 |

启动顺序（本仓 `src/main.tsx`）：

```ts
const fakeBridge = installDevMetaXBridge(); // 无 ?devBridge=1 或手机 WebView 时跳过
install();
reportBoot({ fakeBridge }); // 一条诊断，不打印 keyword 原文 / 完整 URL
// 再挂业务 React
```

- 有桥时失败不要悄悄切 mock；无桥才允许 mock（见 [debug.md](debug.md)）。  
- **不要**发明私有 `H5Launched_Ask`；需要角编感知「页已就绪」时，回角编补协议后再做。

## 首次打开 vs 叠层回来

| | 首次打开 | 叠层回来 |
|--|----------|----------|
| 触发 | Banner / GM `jump_web` | 叠层结束角编再 `jump_web` |
| `preUnique` | 新建会话键 | **必须相同** |
| query | 底 url：`activityId` + 玩法参数 | 底 url + 还原键（`view`/`tab`/`itemId`/…） |
| `source` | 通常无，或 App 策略而定 | App 回包加 **`source=mw`** |
| H5 行为 | 进默认首页 / 玩法入口 | 按还原 query（+ 可选一次性快照）恢复页 |

还原 query 只用活动已有键，**禁止** `returnTo` / 完整 H5 url。共用键表：[query.md](query.md)。玩法扩展键写进该 feature 文档并让角编透传。

## 切出与关页

叠层 Ask（试穿、客态、新建等）成功或叠层忙 `result=1` 后：

1. H5 **立刻**关 Web：Android `closeWebView(remove:true)`，iOS `closeAll`。  
2. 不要等 3D / 客态「画完」；`opened=true` 只表示收下。  
3. 不要 `remove:false` 藏页；现网二次 jump 必重载。  
4. 需要回来时：Ask 带 `extra` 页快照；客态类按协议带 `restoreH5: true`（见 [overlays.md](overlays.md)）。

### park / 文档复活

部分机型关页失败会导致**旧文档又活着**：

| 现象 | H5 应做 |
|------|---------|
| 仍带「叠层占用」标记，且 URL **没有** `source=mw` | 视为关页失败复活 → **再关一次**，禁止再发同一 Ask |
| URL 带 `source=mw` | 真·jump 回来 → 清占用标记，允许再试穿 / 再开客态 |

`source=mw` 只由 App jump 回包添加；H5 **不要**自己写入或持久化后再当成「真回来」。

## 终态（不还原）

| 出口 | H5 | 角编 |
|------|----|------|
| 玩家点关闭 / 返回游戏 | `closeWebView(true)` / `closeAll` | 不 jump 回本活动 |
| 新建作品进 ugc 编辑器 | Ask 成功后关 Web | 进 ugcV2；发布后通常停在编辑器，靠 Banner 再进 H5 |
| 活动结束仅浏览 | 可留在 H5 内切换「已结束」态 | 按玩法规则处理，避免误带旧还原 query |

## 职责边界（周期相关）

| 事项 | H5 | 角编 | App |
|------|----|------|-----|
| 决定何时 `jump_web` | 否 | 是 | 执行打开 |
| 拼还原 URL | 通过 Ask `extra` 提供快照字段 | **负责拼进二次 jump** | 可加 `source=mw` |
| 关 Web | Ask 成功后主动关 | 也可在策略上 hide | 执行 close |
| 开 3D / 平台客态 | 只发 Ask | Hub 打开 | — |
| 业务 HTTP | `http()` 相对 path | HttpProxy 转发 | — |

## 联调检查清单（周期）

- [ ] 真机首次打开：有 MetaX；`activityId` 正确；首屏可交互  
- [ ] DevBridge：假桥 connected；手机 URL **无** `devBridge=1`  
- [ ] 试穿 / 客态：Ask 成功后 Web 消失；回来 URL 含还原键 + `source=mw`；同 `preUnique`  
- [ ] 关页失败复活：无 `source=mw` 时会再关且不重复 Ask  
- [ ] 新建 / 退出：关 Web 后不会错误还原到详情  
- [ ] 二次 jump 只有 `activityId`、缺 `view`（若业务需要）→ 按玩法失败态处理，不白屏死等  

## 与其它文档

| 文档 | 关系 |
|------|------|
| [overlays.md](overlays.md) | 叠层 Ask、`restoreH5`、客态 |
| [query.md](query.md) | 还原 query 共用键 |
| [bridge.md](bridge.md) | 运输、catalog、关页指令 |
| [debug.md](debug.md) | URL 参数、三端怎么联调 |
| [workflow.md](workflow.md) | 从零到上线顺序 |
| 角编 `webview-lifecycle.md` / `jump-web.md` | 字段与 App 行为真相源 |
