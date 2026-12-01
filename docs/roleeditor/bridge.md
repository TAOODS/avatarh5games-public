# 运输、能力与 WebView（H5 用法）

日期：2026-09-23（2026-10-09 补：创作者客态 / `restoreH5` 见 [overlays.md](overlays.md)）。

## 链路

```text
request() / http()
  → MetaX：Android window.MetaX.exec / iOS webkit.messageHandlers.MetaX.postMessage
  → App 只转发（或 Windows DevBridge 假装转发）
  → 角编 WebMessageHub
  → window.mwTransToWeb
  → web-router 按 reqId 对 Reply，按 msgType 广播 Push
```

信封 `key` 固定 `channel/web2ugc`。`request()` 会生成 `extra.reqId`，业务不要自己造。

iOS 没有 `window.MetaX.exec`。本仓 `metax.snippet.ts` 按实际注入的桥分流；iOS 关页发 `closeAll`，不传 `remove`。

## catalog（0.1.0，以角编当天为准）

**open（可进 `capabilities.ts`）：**

| msgType | 用途 |
|---------|------|
| `WebHttpProxy_Ask` | 相对 path HTTP |
| `UserProfile_Ask` | 只查「我」的昵称头像 |


**draft（角编有协议文件，未进 catalog open）：**

`ClothPreview_*`、`OpenUgcEditor_*`、`OpenUserHome_*`、`FollowUser_*`、`H5GamePoint_*`。

通用叠层（含打开创作者主页 / 平台客态）：[overlays.md](overlays.md)。通用埋点见 [game-point.md](game-point.md)。地址上有 `h5GameId` 时传给角编。玩法专属叠层字段写在对应玩法的活动文档。

## HttpProxy

- `path`：相对路径，不以 `/` 开头。  
- 下游网关 `code === 200` 才 `result=0`，此时 `data` 是**内层 data**。  
- 其它网关码现网常变成 `result=4`，不要靠拆 `result=4` 做业务码。  
- 业务使用目标宿主允许的相对路径。

## WebView 生命周期

不是 catalog 能力，没有 `msgType`。

**本仓完整周期（拉起成功 / jump / 回来 / 退出 / park）：** [lifecycle.md](lifecycle.md)。  
**叠层客态 / `restoreH5`：** [overlays.md](overlays.md)。

```text
第一次打开     角编 jump_web（preUnique + 底 url，至少 activityId）
H5 Boot        install 运输层 → 首屏可交互（见 lifecycle「拉起成功」）
叠层 Ask 成功  H5 立刻关 Web（不要等 3D / 客态就绪）
从叠层回来     角编再 jump_web，同一 preUnique，url 必须带还原 query + source=mw
新建 / 退出    关 Web，不还原（按该 Ask 协议）
```

现网**每次** `jump_web` 都重载。`reload:false`、同一 `preUnique` 都不能保住离开前的 JS。

还原 query 只用活动页已有键，禁止新造 `returnTo`。完整契约（底包 / 还原 / 开发专用 / 扩展规则）：[query.md](query.md)。

Ask 能推出离开前的页（试穿 → `view=detail` + `itemId`）由角编写。推不出的由 Ask `extra` 带**当前页快照**，字段名仍是已有还原键。

`sessionStorage` / `replaceState` 只防**同一次文档**。跨 `jump_web` 只认二次 jump 的 query。

## 关页

| 端 | 指令 |
|----|------|
| Android | `MetaX.closeWebView`，`remove: true` |
| iOS | `closeAll`（忽略 `remove`） |

`opened=true` 只表示叠层已收下，3D 可能还在加载。不要等 `*_Closed` Push（关页后收不到）。
