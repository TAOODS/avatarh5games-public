# 还原 query 契约

日期：2026-10-09。任意玩法共用。角编二次 `jump_web` 与 H5 读 URL 都按这张表。

周期阶段见 [lifecycle.md](lifecycle.md)。

## 底包键（所有玩法）

| 键 | 必带 | 谁写 | 规则 |
|----|------|------|------|
| `activityId` | 首次打开必带 | 角编底 url | 数字活动 id；玩法若无活动 id，使用玩法约定的稳定 id，不要省略 |
| `source` | 叠层回来必带 | **仅 App** jump 回包 | 真回来为 `mw`。H5 用来区分「真 jump」与「关页失败文档复活」。H5 **禁止**自己写入或持久化后再当回来 |

## 还原键（需要回到离开前的页时）

H5 在 Ask `extra` 里带当前页快照；角编原样拼进二次 jump 的 query。**禁止**新造 `returnTo` / `from` / 完整 H5 url。

| 键 | 必带 | 规则 |
|----|------|------|
| `view` | 需要还原页时必带 | 玩法自定枚举。常见：`home` / `detail` / `ranking` / `podium`。只有 `activityId`、没有 `view` 时，按玩法落到默认入口，不要白屏死等 |
| `itemId` | 仅详情类页 | 作品 / 商品 id。比较时统一转字符串 |
| `tab` | 列表建议带 | 玩法自定。服装活动：`all` / `mine` / `top` |
| `keyword` | 有搜索才带 | 搜索进详情再离开时透传。日志里只记「有没有」，不要打印原文 |
| `scroll` | 需要保留列表位置时 | 非负整数像素或玩法约定单位；URL 有值时优先于本地快照 |

## 开发专用（禁止打进真机正式 URL）

| 键 | 规则 |
|----|------|
| `devBridge` | 仅 Windows PIE：`1`。手机 WebView **不要**带 |
| `devBridgePort` | 可选，默认 `17865` |
| `useMock` / `live` / `debugApi` / `mockPhase` / `bound` | 本地预览与排障；投放包入口不要依赖它们 |

## 玩法扩展

新键必须：

1. 写进该玩法的活动文档（键名、类型、谁透传）。  
2. 角编二次 jump **原样透传**，不要改名、不要把 `?` 粘成第二个 `?`。  
3. 不与上表同名键抢语义。

例：服装活动的列表位置用已有键 `scroll`，不要再造 `listTop`。

## H5 读取约定

- 启动时用 `reportBoot()`（`src/bridge/boot.ts`）打一条诊断：桥类型、是否假桥、`activityId`、`view`、是否 `source=mw`。`keyword` 只记布尔。  
- `source=mw` 只在**当次 URL** 上判断；写进 `sessionStorage` 后再读出来的不算真回来。  
- 消费完还原意图后，玩法可清掉 `view` / `itemId` / `source`（`replaceState`），避免刷新误进详情。清掉前先完成恢复。

## 错误示例

```text
...?activityId=103?view=detail&itemId=10086&source=mw
```

第二个 `?` 会让 `activityId` 解析失败。正确：

```text
...?activityId=103&view=detail&itemId=10086&tab=top&scroll=840&source=mw
```
