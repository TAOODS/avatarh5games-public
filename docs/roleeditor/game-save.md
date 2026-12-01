# H5 游戏存档（任意活动）

日期：2026-10-13。给所有角编 WebView 活动 H5。


实现：[`src/save/gameSave.ts`](../../src/save/gameSave.ts)。不要把本能力写进 `capabilities.ts`（当前仍是 draft）。

## 原则

角编代存**一份整档** JSON。H5 只调 `loadH5GameSave` / `saveH5GameSave`（或 `createH5GameSaveBuffer`）。

**地址上有 `h5GameId` 就尽量传，不要传 `userId`。** 宿主按当前用户和游戏保存数据。将游戏 ID 与 `payload` 放在同级。

结构版本写在自己的 `payload.version`（从 1 起）。key 里没有版本号。

本能力当前是 **draft**，未进 catalog `open`。正式当生产能力前等 catalog 标 open。不要自造 `msgType`，不要自己拼 `MetaX.exec`。

不切 WebView。一用户一 H5 游戏只有这一份档，Set 是覆盖写。

## 前置

1. 页面须经角编 `jumpToWebByGameId` 打开。裸 URL 打开没有游戏 Id，Get/Set 为 `result=4`。
2. 只在当前这次 jump 打开的本场 H5 里调。同会话若再打开另一个 H5，旧页再写可能写到新游戏的 key。
3. **验收以真机永久存为准。** 角编 PIE 是临时本地库。`?devBridge=1` 只能验通道，且角编侧仍要有 `lastJumpData`。
4. 无桥时 `load` / `save` 抛错，不会假装已写入。

## 调用

```ts
import {
  createH5GameSaveBuffer,
  loadH5GameSave,
  saveH5GameSave,
} from "../save/gameSave";

type SaveData = {
  version: number;
  itemCounts: Record<string, number>;
};

const loaded = await loadH5GameSave<SaveData>();
const save: SaveData = loaded.exists && loaded.payload
  ? loaded.payload
  : { version: 1, itemCounts: { coin: 0 } };

save.itemCounts.coin += 1;
await saveH5GameSave(save);
```

道具数量这类字段放在 `payload` 里，角编不解析内部字段。

频繁改动用缓冲，避免每秒打存储。用了 buffer 就不要再直接 `saveH5GameSave`，否则排队中的旧档可能盖掉刚才的立刻写。

```ts
const buffer = createH5GameSaveBuffer();

buffer.update(save);          // 普通变化：合并，默认至少隔 6 秒才真正 Set
await buffer.writeNow(save);  // 发奖、过关、扣费：立刻写这一份
await buffer.flush();          // 退出 / 切后台：把还没发出的最新档立刻写出去
```

`update` 只保留最新整档。`writeNow` 不等间隔，并清掉还在等的那次定时写。`saveH5GameSave` 也是立刻写，适合没有 buffer 的单次保存。

## 限制

| 项 | 约定 |
|----|------|
| 大小 | 编码后 ≤ **64KB**。不要塞截图、长 base64 |
| 写频率 | 进页 Get 一次；关键节点再 Set，或用 buffer。不要每帧存。过密时角编 `result=4`，拉长间隔，不要死循环重试 |
| 类型 | plain object / array / 字符串 / 数字 / 布尔 / null。禁止 Map（含嵌套）、function、循环引用 |
| 无档 | 只有 `exists===false` 是无档。`{}` / `[]` / `0` / `""` 仍是有档 |
| 并发 | 整档覆盖，无合并。以本页内存为准，改完再写 |
| 清空 | 无删除接口。需要清空时 Set 一份约定的空档，例如 `{ version: 1 }` |
| 安全 | 不要存 token、cookie、`Authorization` |

## 结果

成功只看角编 `result===0`。封装函数在非 0 时抛 `Error`，`message` 来自 Reply。

| result | 含义 | H5 |
|--------|------|-----|
| 0 | Get 已读（看 `exists`）；Set 已覆盖 | 当成功 |
| 1 | 本能力不用 | — |
| 2 | Set 的 payload 非法或超过 64KB | 缩小后再发。本地 `assertH5GameSavePayload` 会先拦住 |
| 3 | 角编还不认识该 Ask | 停调，等开放 |
| 4 | 无用户 / 无本场游戏 Id / 频率超限 / 存储失败 | 不要改字段狂重试；把 `message` 交给角编 |

## 和玩法文档

各玩法的 `payload` 字段写在自己的 `docs/<玩法名>/`，不要改本文件去塞某一个活动的道具表。
