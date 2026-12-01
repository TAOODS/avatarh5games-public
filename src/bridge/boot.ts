/**
 * 首屏启动诊断。字段对齐 docs/roleeditor/query.md。
 * 不打印完整 URL、搜索词原文、token。
 */
import { getMetaXBridgeKind, isMetaXAvailable } from "./metax.snippet";

export type BootReport = {
  bridgeKind: string;
  metaX: boolean;
  fakeBridge: boolean;
  activityId: string;
  view: string;
  itemId: string;
  tab: string;
  scroll: string;
  keyword: boolean;
  jumpReturn: boolean;
};

/**
 * 从当前（或给定）query 读启动快照。
 * @param fakeBridge 本次是否装上了 DevBridge 假桥
 */
export function readBootReport(fakeBridge: boolean, search = window.location.search): BootReport {
  const params = new URLSearchParams(search);
  return {
    bridgeKind: getMetaXBridgeKind(),
    metaX: isMetaXAvailable(),
    fakeBridge,
    activityId: params.get("activityId") ?? "",
    view: params.get("view") ?? "",
    itemId: params.get("itemId") ?? "",
    tab: params.get("tab") ?? "",
    scroll: params.get("scroll") ?? "",
    keyword: Boolean(params.get("keyword")?.trim()),
    jumpReturn: params.get("source") === "mw",
  };
}

/**
 * 打一条 `[avatarH5] boot` 日志并返回快照。
 * 在 installDevMetaXBridge / install 之后、挂 React 之前调用。
 */
export function reportBoot(options: { fakeBridge?: boolean } = {}): BootReport {
  const report = readBootReport(options.fakeBridge === true);
  console.info("[avatarH5] boot", report);
  return report;
}
