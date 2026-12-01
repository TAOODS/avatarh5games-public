/**
 * 原生桥：Android 用 MetaX.exec，iOS 用 webkit.messageHandlers.MetaX.postMessage。
 * 对齐猜价格 H5；webTransToMw 两端共用，关闭页 Android 用 closeWebView、iOS 用 closeAll。
 * iOS 通过 WebKit 注入 MetaX。
 */

export type MetaXBridge = {
  exec: (payload: string) => unknown;
};

export type IOSMetaXBridge = {
  postMessage: (payload: string) => unknown;
};

export type MetaXBridgeKind = "android" | "ios" | "unavailable";

declare global {
  interface Window {
    MetaX?: MetaXBridge;
    webkit?: {
      messageHandlers?: {
        MetaX?: IOSMetaXBridge;
      };
    };
    /** index.html 经典脚本注入，保证 JNI 调用不在 ES module 栈里。 */
    __roleeditorMetaXExec?: (payload: string) => unknown;
    /** iOS MetaX 命令必填回调名；业务 Reply 仍走 mwTransToWeb。 */
    __roleeditorMetaXCallback?: (...args: unknown[]) => void;
  }
}

const IOS_CALLBACK_NAME = "__roleeditorMetaXCallback";

/**
 * 以实际注入的桥判断端，不单靠 UA（App 可能改 UA）。
 * @returns ios / android / unavailable
 */
export function getMetaXBridgeKind(): MetaXBridgeKind {
  if (typeof window.webkit?.messageHandlers?.MetaX?.postMessage === "function") {
    return "ios";
  }
  if (typeof window.MetaX?.exec === "function") {
    return "android";
  }
  return "unavailable";
}

/**
 * 安卓 exec 或 iOS postMessage 任一可用即为有桥。
 * @returns 能否发 webTransToMw
 */
export function isMetaXAvailable(): boolean {
  return getMetaXBridgeKind() !== "unavailable";
}

function hasIOSUserAgent(): boolean {
  const userAgent = typeof navigator === "undefined" ? "" : navigator.userAgent;
  const touchPoints = typeof navigator === "undefined" ? 0 : navigator.maxTouchPoints;
  return /iPhone|iPad|iPod/i.test(userAgent)
    || (/Macintosh/i.test(userAgent) && touchPoints > 1);
}

/** iOS App 可能改 UA，同时看 WKScriptMessageHandler 与 UA。 */
export function isIOSPlatform(): boolean {
  return getMetaXBridgeKind() === "ios" || hasIOSUserAgent();
}

let lastExecError: string | undefined;

export function getLastMetaXExecError(): string | undefined {
  return lastExecError;
}

/**
 * 把信封送到原生。iOS 补 callback；Ask/Reply 仍靠 reqId + mwTransToWeb。
 * @param payload webTransToMw / closeWebView / closeAll
 * @returns 原生调用是否发出
 */
function exec(payload: Record<string, unknown>): boolean {
  lastExecError = undefined;
  const bridgeKind = getMetaXBridgeKind();
  if (bridgeKind === "unavailable") {
    lastExecError = "MetaX unavailable";
    console.warn("[roleeditor-h5] MetaX unavailable, skip exec", payload);
    return false;
  }
  try {
    let nativePayload = payload;
    if (bridgeKind === "ios") {
      if (typeof window.__roleeditorMetaXCallback !== "function") {
        window.__roleeditorMetaXCallback = (): void => {
          console.log("[roleeditor-h5] ios MetaX callback");
        };
      }
      nativePayload = {
        ...payload,
        callback: IOS_CALLBACK_NAME,
      };
    }
    const json = JSON.stringify(nativePayload);
    if (bridgeKind === "ios") {
      window.webkit!.messageHandlers!.MetaX!.postMessage(json);
    } else {
      const classicExec = window.__roleeditorMetaXExec;
      if (typeof classicExec === "function") {
        classicExec(json);
      } else {
        window.MetaX!.exec(json);
      }
    }
    return true;
  } catch (error) {
    lastExecError = error instanceof Error ? error.message : String(error);
    console.error("[roleeditor-h5] MetaX call failed", bridgeKind, error);
    return false;
  }
}

/**
 * H5 → MW（App 只转发）。信封：
 * `{ method: "webTransToMw", param: [{ data: { key, content } }] }`
 */
export function webTransToMw(data: unknown): boolean {
  let nativeData = data;
  if (typeof data === "string") {
    try {
      nativeData = JSON.parse(data) as unknown;
    } catch {
      // Keep non-JSON strings for legacy callers.
    }
  }
  return exec({
    method: "webTransToMw",
    param: [{ data: nativeData }],
  });
}

/**
 * 关闭 / 隐藏 WebView（App 原生能力，非 roleeditor msgType）。
 * Android 沿用 closeWebView；iOS 的对应指令为 closeAll，且不接收 remove。
 * @param remove Android：false=藏页可再 jump 回来；true=卸页。iOS 会忽略该参数。
 * iOS 解码器按参数数组读取 param。
 */
export function closeWebView(remove = false): boolean {
  if (getMetaXBridgeKind() === "ios") {
    return exec({
      method: "closeAll",
      param: [],
    });
  }
  return exec({
    method: "closeWebView",
    param: [{ remove }],
  });
}
