import { gamePointIdentityFields } from "../bridge/openContext.ts";
import { isMetaXAvailable } from "../bridge/metax.snippet";
import { request } from "../bridge/web-router.snippet";

export type H5GamePointInput = {
  source: string;
  code?: string;
  paramStr?: string;
  paramNum?: number;
};

/**
 * 通过角编统一桥上报 H5 埋点。无原生桥时直接跳过。
 * 地址上有 h5GameId 时一并传 h5game_id，没有则由角编用打开记录。
 * 2026-10-23 13:50:00 原因：角编重启后内存里的游戏 Id 会丢。
 */
export async function reportH5GamePoint(input: H5GamePointInput): Promise<void> {
  if (!isMetaXAvailable()) return;

  const source = input.source.trim();
  if (!source) throw new Error("埋点 source 不能为空");
  if (input.paramNum !== undefined && !Number.isInteger(input.paramNum)) {
    throw new Error("埋点 param_num 必须是整数");
  }

  const code = input.code?.trim();
  const paramStr = input.paramStr?.trim();
  const reply = await request("H5GamePoint_Ask", {
    source,
    ...gamePointIdentityFields(),
    ...(code ? { code } : {}),
    ...(paramStr ? { param_str: paramStr } : {}),
    ...(input.paramNum !== undefined ? { param_num: input.paramNum } : {}),
  }, 5_000);

  if (reply.result !== 0) {
    throw new Error(reply.message ?? `H5GamePoint failed: ${reply.result}`);
  }
}

/** 非阻塞上报，埋点失败不影响业务流程。 */
export function trackH5GamePoint(input: H5GamePointInput): void {
  void reportH5GamePoint(input).catch((error: unknown) => {
    console.warn(`[avatarH5] 埋点上报失败 source=${input.source}`, error);
  });
}
