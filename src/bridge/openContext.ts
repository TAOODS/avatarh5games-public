/** 打开页写在地址上、角编重启后仍然还在的三项。空字符串表示这次没有。 */
export type H5OpenContext = {
  h5GameId: string;
  appVersionName: string;
  activityId: string;
};

/**
 * 从查询串读取打开页信息。有值就保留，只去掉首尾空白。
 * @param search `location.search`，可带或不带前导 ?。
 * @returns 三项都是 trim 后的字符串，缺失为空串。超长版本名和非法活动号也原样返回。
 * 2026-10-23 13:50:00 原因：角编重启后页面用地址上的打开信息回传。
 * 2026-10-23 14:52:00 原因：页面尽量传参，超长和非法由角编丢弃并退回内存。
 */
export function readH5OpenContextFromSearch(search: string): H5OpenContext {
  const query = search.startsWith("?") ? search.slice(1) : search;
  const params = new URLSearchParams(query);
  return {
    h5GameId: (params.get("h5GameId") ?? "").trim(),
    appVersionName: (params.get("appVersionName") ?? "").trim(),
    activityId: (params.get("activityId") ?? "").trim(),
  };
}

/**
 * 读取当前页地址上的打开信息。没有 window 时三项都为空。
 * @returns 当前文档的 h5GameId、appVersionName、activityId。
 * 2026-10-23 13:50:00 原因：存档和埋点发送前取同一份地址。
 */
export function readH5OpenContext(): H5OpenContext {
  if (typeof window === "undefined" || typeof window.location?.search !== "string") {
    return { h5GameId: "", appVersionName: "", activityId: "" };
  }
  return readH5OpenContextFromSearch(window.location.search);
}

/**
 * 存档和支付要带的游戏 Id。地址上有就传，空白才省略。
 * @returns 有游戏 Id 时为 `{ h5GameId }`，否则为 `{}`。
 * 2026-10-23 13:50:00 原因：旧角编忽略该字段，新角编优先采用。
 * 2026-10-23 14:52:00 原因：地址上的游戏 Id 尽量传出。
 */
export function saveIdentityFields(): { h5GameId?: string } {
  const h5GameId = readH5OpenContext().h5GameId;
  return h5GameId ? { h5GameId } : {};
}

/**
 * 通用埋点要带的游戏 Id。地址上有就传。
 * @returns 有游戏 Id 时为 `{ h5game_id }`，否则为 `{}`。
 * 2026-10-23 13:50:00 原因：与存档使用同一地址参数，字段名按埋点表。
 * 2026-10-23 14:52:00 原因：通用埋点协议只有游戏 Id 这一项打开页字段。
 */
export function gamePointIdentityFields(): { h5game_id?: string } {
  const h5GameId = readH5OpenContext().h5GameId;
  return h5GameId ? { h5game_id: h5GameId } : {};
}

/**
 * 内购埋点要带的打开页三项。地址上有的都传，空白的才省略。
 * @returns 含地址上已有的 h5game_id、app_version_name、activity_id。超长版本名和非法活动号也传。
 * 2026-10-23 13:50:00 原因：缺项仍由角编 lastJumpData 补。
 * 2026-10-23 14:52:00 原因：页面不先过滤，角编不用非法值时再退回内存。
 */
export function iapIdentityFields(): {
  h5game_id?: string;
  app_version_name?: string;
  activity_id?: string;
} {
  const context = readH5OpenContext();
  return {
    ...(context.h5GameId ? { h5game_id: context.h5GameId } : {}),
    ...(context.appVersionName ? { app_version_name: context.appVersionName } : {}),
    ...(context.activityId ? { activity_id: context.activityId } : {}),
  };
}
