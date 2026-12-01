# H5 通用埋点（任意活动）

日期：2026-09-23。给所有角编 WebView 活动 H5。


## 原则

H5 **不接埋点 SDK**。只发一条 `H5GamePoint_Ask`，由宿主上报。

**地址上有 `h5GameId` 时传 `h5game_id`。** 角编优先用它。没有时，角编用 `jumpToWebByGameId` 记下的游戏 Id。埋点平台自带的是角编游戏 Id，不是本场活动 `activityId`。

本能力当前是 **draft**，未进 catalog `open`。调用按本文写；正式当生产能力前等 catalog 标 open。不要为此自造 `msgType` 或直连数据平台。

不切 WebView。

## 调用

走现有 `request()`。不要自己拼 `MetaX.exec`。`request()` 会生成 `extra.reqId` 和信封 `key: "channel/web2ugc"`。业务不要再传 `extra`。

```ts
import { request } from "./bridge/web-router.snippet";

/**
 * 提交一条 H5 通用埋点。
 * result=0 表示角编已提交，不表示数据平台已入库。
 */
export async function reportH5GamePoint(input: {
  source: string;
  code?: string;
  param_str?: string;
  param_num?: number;
}): Promise<void> {
  const reply = await request("H5GamePoint_Ask", {
    source: input.source,
    code: input.code,
    param_str: input.param_str,
    param_num: input.param_num,
  });
  if (reply.result !== 0) {
    throw new Error(reply.message ?? `H5GamePoint failed: ${reply.result}`);
  }
}
```

只有业务内容时只传 `source`：

```ts
await reportH5GamePoint({ source: "guess_price_submit" });
```

带结果时：

```ts
await reportH5GamePoint({
  source: "guess_price_submit",
  code: "200",
  param_str: "round_1",
  param_num: 1,
});
```

## 字段

角编实际上报表：

| 上报字段 | 类型 | 谁填 | 含义 |
|----------|------|------|------|
| `h5game_id` | `string` | H5 尽量传，没有则角编填 | 这次打开页的 H5 游戏 Id。地址上有 `h5GameId` 就传 |
| `source` | `string` | H5 | 埋点业务内容 |
| `code` | `string` | H5，可选 | 结果 code |
| `param_str` | `string` | H5，可选 | 字符参数 |
| `param_num` | `number` | H5，可选 | 数字参数，对应表里的 long |

H5 入参：

| 字段 | 类型 | 必填 | 约定 |
|------|------|------|------|
| `source` | `string` | 是 | trim 后不能为空。各活动自己定取值，角编原样上报 |
| `code` | `string` | 否 | 必须是字符串。成功一般用 `"200"`。不传或空白则该字段不报 |
| `param_str` | `string` | 否 | 必须是字符串。不传或空白则该字段不报 |
| `param_num` | `number` | 否 | 必须是整数。不传则该字段不报 |

地址上有 `h5GameId` 时尽量传 `h5game_id`。不要传：完整 URL、token、cookie、`Authorization`、`userId`。

`source` 由各活动与数据侧自定，角编原样上报。对表后保持稳定；改已上线的值，历史对不上。

## 结果

成功只看 `result === 0`。Reply 没有 `data`。`result=0` 只说明角编发出去了，不说明数据平台已入库。

| result | 含义 | H5 |
|--------|------|-----|
| 0 | 角编已提交 | 当成功 |
| 2 | `source` 空，或 `code` / `param_str` / `param_num` 类型不对 | 改参数再发 |
| 3 | 角编还不认识 `H5GamePoint_Ask` | 停调，等开放 |
| 4 | 地址和角编内存都没有游戏 Id | 不要改字段重试，把 `message` 交给角编 |

## 类型对错

```ts
// 对
await reportH5GamePoint({ source: "buy_click", code: "200", param_num: 2 });

// 错：code / param_str 用了数字
await reportH5GamePoint({ source: "buy_click", code: 200 as unknown as string });

// 错：param_num 用了小数或字符串
await reportH5GamePoint({ source: "buy_click", param_num: 1.5 });
```

## 和活动 id 的区别

| 概念 | 谁有 | H5 能不能当 `h5game_id` 传 |
|------|------|----------------------------|
| H5 游戏 Id | 地址查询 `h5GameId`，没有时才是角编 `lastJumpData.gameId` | 有就传 `h5game_id` |
| 本场 `activityId` | URL query | 不能当游戏 Id。若数据要活动维度，放 `param_str`（与数据侧约定后再写） |

无桥 / mock 页不要报（没有 `jumpToWebByGameId`，会 `result=4`）。
