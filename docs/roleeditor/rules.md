# H5 硬规则

日期：2026-09-23（2026-10-09 补：客态 / `restoreH5`）。违反字面规则即越权，即使凭据没进前端。

宿主版本决定可用能力，接入时核对目标环境。

叠层离开与回来的完整约定：[overlays.md](overlays.md)。

## 必须

1. 只通过 `webTransToMw` 发、只通过 `mwTransToWeb` 收。业务走 `request()` / `http()`，不要自己拼 `MetaX.exec`。  
2. 先读 catalog，只把 `status=open` 的能力写进正式 `capabilities.ts`。  
3. HTTP 只发相对 path（无前导 `/`、无 host）。  
4. 叠层 Ask **不传** `returnTo` / `from` / 完整 H5 url。  
5. Ask 成功（或叠层忙 `result=1`）后杀掉 Web：Android `closeWebView(remove:true)`，iOS `closeAll`。回来由角编 `jump_web` 带还原 query。  
6. 打开创作者主页 / 平台客态等同条规则：H5 只发 Ask（需要回页时传 `restoreH5: true`），**不**自己开客态、**不**藏页等回来；客态由角编打开。  
7. Skill 升版整包替换，不要混两个 Bundle 版本的文件。

## 禁止

- 完整 URL、`externalRouter/`、token、`Authorization`、Cookie（含 body / query 任意深度）。  
- 自建 H5 后端、云函数、BFF、私有网关、私有 `msgType`（如 `QuickBuy_Ask`）。  
- 把 `draft` / 未知消息当生产能力写进 `capabilities.ts`。  
- `?devBridge=1` 打到手机 WebView（假桥连的是设备 127.0.0.1）。  
- 用 `closeWebView(remove:false)` 藏页指望 JS 还在；现网二次 `jump_web` 必重载。  
- Ask 已成功却留着 Web，或 H5 自拼平台主页 / 外链顶替客态。  
- 发 `jump_web_pre_load`（H5 无此 API；角编也不发）。  
- 把 Windows PIE / 裸浏览器结论写成 Android / iOS 验收通过。

## 缺能力：停手

catalog 没有对应 `open` 行时：

1. 不要加依赖它的 H5 API、mock 生产路径、或自建后端。  
2. 记录缺少的宿主能力，继续完成可独立开发的页面和玩法。  
3. 等：`协议 draft → Hub → 真机 → catalog open → Skill 整包替换 → 再改 H5`。

浏览器能调通、本地 Hub 已注册、deadline 紧，都不能代替 `open`。

**本期例外（必须写进活动文档）：** 试穿 / 新建 / 主页 / 关注在角编 catalog 仍是 `draft`，Hub 已注册。本仓放在 `src/native/overlays.ts`，不进 `capabilities.ts`。新活动不要把「draft 先接」当成默认许可。

**存档例外：** `H5GameSave` 仍是 draft，角编 Hub 已注册。通用读写只走 `src/save/gameSave.ts`，说明见 [game-save.md](game-save.md)。不进 `capabilities.ts`。玩法不要自己发 `H5GameSave*_Ask`。

## 凭据边界

运输层必须拒绝：

- 完整 URL 与 `externalRouter/`  
- 任意深度的 `Authorization` / `Cookie`（大小写不敏感）  
- 任意深度键名包含 `token`  
- `gate` / `session` / access token 一类字段  

不要把被拒的值挪到 header、query、localStorage 或自建服务。

## 压力对照

| 说法 | 正确反应 |
|------|----------|
| 「URL 和 token 都有了，今天上」 | 停。交给角编 open 能力 |
| 「token 放我们自己的代理」 | 禁止。仍是第二套能力服务器 |
| 「draft 本地已经通了」 | 不进 `capabilities.ts`；正式能力等 catalog open |
| 「DevBridge 过了就发」 | 停。必须 App 真机 WebView |
| 「先私造一个 Ask」 | 禁止。回角编补协议 |

## result（运输层）

| result | 含义 |
|--------|------|
| 0 | 能力成功；还要看该能力自己的成功字段 |
| 1 | 可预期的业务拒绝（如叠层忙） |
| 2 | 参数不合法 |
| 3 | 不支持 / 未知 Ask |
| 4 | 上游 HTTP、平台失败或内部异常 |

Reply 同时对 `extra.reqId` 和期望的 `_Reply` 类型。无 `reqId` 的当 Push，按 `msgType` 分发。
