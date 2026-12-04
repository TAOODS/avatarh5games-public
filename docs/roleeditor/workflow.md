# 角编 H5 桥接与宿主维护流程

H5 负责玩法页面，App 注入 MetaX 并转发消息，角编处理宿主能力。以下联调与真机检查供宿主维护人员使用。创作者在创作者中心发布游戏后，将游戏名称发给运营同学即可。详见[打包与发布](../packaging.md)。

H5 **不直连**服务端，不带 token，不自建 BFF。

## 固定顺序

```text
1. 阅读本目录的 bridge.md 和 rules.md
2. 只从 catalog.md 选 status=open 的能力
3. 使用模板自带的 src/bridge/
4. index.html 在 module 之前注入 __roleeditorMetaXExec（Android）
5. 启动顺序：installDevMetaXBridge() → install() → reportBoot()
6. capabilities.ts 只封装 open 的 msgType；视图不直接拼 msgType
7. 业务 HTTP 一律走 http() / proxyHttp()，path 无前导 /、无 host
8. 会切出 H5 的能力（试穿 / 创作者客态等）：Ask 成功后关 Web，不传 returnTo；需要回页时按协议传 restoreH5；客态/叠层由角编开；回来靠二次 jump_web 的还原 query（见 overlays.md）
9. Windows：角编 PIE 进游戏 + H5 ?devBridge=1
10. Android / iOS 真机：真 MetaX，禁止 ?devBridge=1
11. 缺能力：回角编 draft → Hub → 真机 → catalog open → 整包替换 Skill → 再写 H5
```

宿主缺少某项能力时，先跳过依赖它的功能，不要先在 H5 发明 `msgType` 或自建后端。详见 [rules.md](rules.md)。

## 脚手架

本模板已包含 Vite、React、TypeScript 和下列桥接模块。

| 文件 | 作用 |
|------|------|
| `metax.snippet.ts` | `webTransToMw` / `closeWebView`；Android 走经典脚本，iOS 走 `webkit.messageHandlers.MetaX` |
| `web-router.snippet.ts` | `install` / `request` / `http` / `subscribe` |
| `dev-metax-bridge.ts` | 仅 `?devBridge=1` 时假装 MetaX |

`index.html` 必须在 ES module 之前注入 `__roleeditorMetaXExec`，否则部分 Android WebView 的 JNI 不在 module 栈。

启动顺序（本仓 `src/main.tsx`）：

```ts
const fakeBridge = installDevMetaXBridge();
install();
reportBoot({ fakeBridge });
```

## 分层（不要打穿）

```text
页面 / 组件
  → 本活动 api/ 或 capabilities.ts
    → web-router request() / http()
      → MetaX webTransToMw
        → App 只转发
          → 角编 WebMessageHub
```

- `open` 能力：写进 `capabilities.ts`（或等价模块）。  
- catalog 仍是 `draft` 的叠层：单独放（本仓是 `src/native/overlays.ts`），**不要**写进 `capabilities.ts`。  
- 视图层禁止手写 `msgType`、禁止自己拼 `MetaX.exec`。

## 角编侧对应步骤（H5 作者要知道，但不在本仓做）

```text
协议 draft → Hub handler → Android 真机 → catalog 标 open
→ Skill 整包替换（不要混版本）→ H5 再接
```

Banner / 第一次打开：角编 `jump_web`（`preUnique` + `activityId`）。  
H5 Boot / 回来 / 退出整段周期：[lifecycle.md](lifecycle.md)。  
从试穿 / 创作者客态等回来：同一 `preUnique`，url **必须带还原 query**。详见 [overlays.md](overlays.md)。

## 发布

本仓打包细则：[../packaging.md](../packaging.md)。

```text
在玩法版本上：npm run build → dist/
推荐交付：npm run pack → dist.zip（仅 dist，无套娃）
```

角编与 H5 **分别发布**。不要把 `node_modules` / 本仓 `dist` 打进角编正式包。  
DevBridge / 裸浏览器通过 **不算** 上线验收，必须 App 真机 WebView。

## 新活动检查清单

- [ ] 已复用模板的运输三件套、启动顺序正确  
- [ ] `capabilities.ts` 只有 catalog `open`  
- [ ] HTTP 只有相对 path，无 token / 完整 URL  
- [ ] 叠层不传 `returnTo`；Ask 推不出还原页时 `extra` 带 `view` / `tab` / `itemId`  
- [ ] Ask 成功后关 Web（Android `closeWebView(remove:true)`，iOS `closeAll`）；客态由角编开，不藏页  
- [ ] 需要回 H5 的客态 Ask 按协议带 `restoreH5`（见 [overlays.md](overlays.md)）  
- [ ] 周期：首次拉起 / `source=mw` 回来 / park 复活再关（见 [lifecycle.md](lifecycle.md)）  
- [ ] 二次 jump 验收看还原 query，不看 JS 实例还在不在  
- [ ] Windows 只当开发，Android / iOS 真机各走一遍  
- [ ] 通用埋点走 `H5GamePoint_Ask`。地址上有打开页参数时尽量传入  
