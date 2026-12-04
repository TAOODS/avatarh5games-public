# 宿主维护人员的联调与验收

本页供具备角编联调环境的宿主维护人员使用。外部创作者请按[打包与发布](../packaging.md)完成游戏交接。

日期：2026-09-23。周期阶段与「拉起成功」判定见 [lifecycle.md](lifecycle.md)。

## 本仓 URL 参数

| 参数 | 作用 |
|------|------|
| `activityId` | 数字活动 id（角编 `jump_web` 必带） |
| `devBridge=1` | Windows 连角编 PIE 假桥 |
| `devBridgePort` | 可选，默认 `17865` |
| `live=1` | 强制真接口 |
| `useMock=1` | 强制内存 mock |
| `debugApi=1` | 页底打印每条 path |
| `mockPhase=1\|2\|3` | 仅 mock 阶段 |
| `bound=0` | mock 未绑手机 |
| `ugcTagIds` | 投稿宫格 pmid（本活动） |
| `view` / `tab` / `itemId` / `keyword` | 还原 / 本地预览 |

有 MetaX 或 DevBridge 时**默认打真接口**，失败不要悄悄回 mock。无桥才用内存 mock。

本地：

```text
npm install
npm run dev
http://localhost:5173/?activityId=123&devBridge=1&debugApi=1
```

## Windows DevBridge（不算验收）

1. Application 打开角编，**PIE 进游戏**（`WebMessageHub.install` 后自动起 `ws://127.0.0.1:17865`）。  
2. 浏览器打开 H5 并带 `?devBridge=1`。  
3. 无真 MetaX 时假桥才生效。  

Android / iOS **不要**带 `devBridge=1`。

## Android

1. H5 部署到可访问 URL，或模拟器 `http://10.0.2.2:5173`。  
2. 游戏内 Banner / GM `jump_web` 打开。  
3. 用 App 注入的 `MetaX.exec` + `mwTransToWeb`。  
4. 验收叠层：关 3D 后应落到离开前的 `view` / `itemId`，不要只看到首页。

## iOS

1. 无 `window.MetaX.exec`，必须走 `webkit.messageHandlers.MetaX.postMessage`。  
2. 关页用 `closeAll`，不是 `closeWebView`。  
3. 试穿 / 退出 / 奖品预览必须在真机各走一遍；Windows 过了不算。

## 发布前

- 运输：并发 Ask 不串 `reqId`；超时清 pending。  
- HttpProxy：相对 path；凭据键被拒。  
- 叠层：连点不重复 Ask；`result=1` 叠层忙也要关 Web 让出 3D。  
- 二次 jump 只有 `activityId`、没有 `view` → 失败。  
