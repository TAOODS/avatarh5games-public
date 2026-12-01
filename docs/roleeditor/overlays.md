# 叠层 Ask：关 Web → 角编开客态 / 3D → 再 jump 回来

日期：2026-10-09。本页是**任意角编 H5**共用的底层约定，不限定服装活动。

运输与关页指令见 [bridge.md](bridge.md)、[rules.md](rules.md)。

## 一句话

```text
H5 只发 Ask（可带 restoreH5 / extra 页快照）
  → Ask 成功（或叠层忙 result=1）
  → H5 立刻杀掉 Web
  → 角编打开平台客态 / 试穿等叠层
  → 需要回 H5 时，角编 jump_web（同一 preUnique + 还原 query）
```

H5 **不**自己开平台客态、**不**用 `closeWebView(remove:false)` 藏页等回来、**不**传 `returnTo` / 完整 H5 url。

## 职责切分

| 谁 | 做什么 |
|----|--------|
| H5 | `request(…_Ask)`；成功或忙后关 Web；`extra` 带离开前页快照 |
| 角编 Hub | 收 Ask、开平台客态 / 3D 叠层；按协议决定是否 `restoreH5` 后再 `jump_web` |
| App WebView | 只转发 MetaX，不写业务 |

## 创作者主页（平台客态）示例

典型 msgType：`OpenUserHome_Ask`（catalog 仍可能是 **draft**，实现放玩法侧 `overlays`，**不进** `main` 的 `capabilities.ts`）。

正式接法：

1. Ask 带 `uuid` / `userNumber`（至少一个）。  
2. 需要回活动页时显式传 **`restoreH5: true`**（与角编开关对齐；以当天协议为准）。  
3. `extra` 用离开前快照（如 `view` / `tab` / `itemId` / `keyword` / `scroll`），字段名仍走已有还原 query，禁止新造 `returnTo`。  
4. Reply 表示叠层已收下后：**立刻**关 Web（Android `closeWebView(remove:true)`，iOS `closeAll`）。  
5. 角编：hide / 关 H5 → 打开平台客态 → resume 且上下文通过后 `jump_web` 回本页。

错误接法：

- Ask 成功却留着 Web 指望客态盖在上面  
- `remove:false` 藏页等 JS 还活着  
- H5 自己拼平台主页 URL / 外链  

## 与试穿等叠层同一条生命周期

```text
第一次打开     角编 jump_web（preUnique + 底 url）
叠层 Ask 成功  H5 立刻关 Web（不要等 3D / 客态就绪）
从叠层回来     角编再 jump_web，同一 preUnique，url 必须带还原 query
新建 / 退出    关 Web，不还原（按该 Ask 协议）
```

现网每次 `jump_web` 都重载文档。跨次返回只认二次 jump 的 query +（可选）H5 侧一次性返回快照；`sessionStorage` 保不住跨 Web 生命周期。

## catalog 状态

叠层类 Ask（如 `OpenUserHome_*`、`ClothPreview_*`）在 catalog 标 **`open` 之前**：

- 可以按活动文档做 draft 联调，代码放玩法分支的 `src/native/overlays.ts`（或等价目录）  
- **禁止**写进 `capabilities.ts` 当正式生产能力  
- 缺能力停手规则见 [rules.md](rules.md)

标 `open` 并 Skill 整包替换后，再视需要把薄封装收到玩法或（若真正跨玩法通用）提升到 `main`。
