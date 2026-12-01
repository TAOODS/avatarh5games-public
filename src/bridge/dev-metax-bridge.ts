/**
 * Windows 本地联调：用本机 WebSocket 模拟 Android MetaX / mwTransToWeb 转发。
 * 2026-08-11：仅开发旁路；不得记作 Android 验收。
 *
 * 信封与真机联调仓 WebGame `src/bridge/metax.ts` 对齐：
 * `MetaX.exec(JSON.stringify({ method:"webTransToMw", param:[{ data: channelEnvelope }] }))`
 * 假桥取出 `param[0].data` 交给角编 `WebMessageHub.handle`（等同 App 转发后的 rawData）。
 *
 * 用法（在调用 web-router 的 install/request 之前）：
 *   import { installDevMetaXBridge } from "./dev-metax-bridge";
 *   installDevMetaXBridge();
 *
 * 浏览器打开：http://localhost:<h5>/?devBridge=1
 * 可选端口：&devBridgePort=17865
 * 角编 PIE：进游戏后自动启 DevBridge（默认 17865）
 */

export type MetaXBridge = {
  exec(command: string): unknown;
};

export type MwTransToWebCallback = (params: unknown) => unknown;

declare global {
  interface Window {
    MetaX?: MetaXBridge;
    mwTransToWeb?: MwTransToWebCallback;
  }
}

type DevBridgeFrame =
  | { v: 1; dir: "h5_to_mw"; type: "webTransToMw"; data: unknown }
  | { v: 1; dir: "mw_to_h5"; type: "mwTransToWeb"; data: string }
  | { v: 1; dir: "sys"; type: "hello" | "ping" | "pong"; role: "h5" | "mw" };

const LOG_PREFIX = "[h5-dev-bridge]";
const FRAME_VERSION = 1;
const DEFAULT_PORT = 17865;
const MAX_RECONNECT = 20;
const RECONNECT_DELAY_MS = 1000;
const MAX_QUEUE = 32;

let installed = false;
let socket: WebSocket | undefined;
let intentionalClose = false;
let reconnectAttempts = 0;
let bridgePort = DEFAULT_PORT;
const outboundQueue: DevBridgeFrame[] = [];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function shouldInstallDevMetaXBridge(
  search: string,
  userAgent: string,
  hasRealMetaX: boolean,
): boolean {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  if (params.get("devBridge") !== "1") {
    return false;
  }
  // 模拟器/真机 WebView 必须走 App 真桥；假桥只会连 127.0.0.1:17865（设备自身，不是 PC）。
  if (/Android|iPhone|iPad|iPod/i.test(userAgent)) {
    return false;
  }
  if (hasRealMetaX) {
    return false;
  }
  return true;
}

function readQueryFlag(): { enabled: boolean; port: number } {
  if (typeof window === "undefined" || typeof window.location === "undefined") {
    return { enabled: false, port: DEFAULT_PORT };
  }
  const params = new URLSearchParams(window.location.search);
  const enabled = params.get("devBridge") === "1";
  const portRaw = params.get("devBridgePort");
  let port = DEFAULT_PORT;
  if (portRaw) {
    const parsed = Number(portRaw);
    if (Number.isInteger(parsed) && parsed > 0 && parsed <= 65535) {
      port = parsed;
    }
  }
  return { enabled, port };
}

function deliverToWeb(data: string): void {
  const callback = window.mwTransToWeb;
  if (typeof callback !== "function") {
    console.error(`${LOG_PREFIX} window.mwTransToWeb is unavailable`);
    return;
  }
  try {
    callback(data);
  } catch (error) {
    console.error(`${LOG_PREFIX} mwTransToWeb threw`, error);
  }
}

function handleSocketMessage(raw: string): void {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch (error) {
    console.error(`${LOG_PREFIX} invalid JSON from mw`, error);
    return;
  }
  if (!isRecord(parsed) || parsed.v !== FRAME_VERSION || typeof parsed.dir !== "string" || typeof parsed.type !== "string") {
    console.error(`${LOG_PREFIX} invalid frame`, parsed);
    return;
  }
  if (parsed.dir === "sys" && (parsed.type === "hello" || parsed.type === "pong")) {
    console.log(`${LOG_PREFIX} sys ${parsed.type}`, parsed.role);
    return;
  }
  if (parsed.dir === "mw_to_h5" && parsed.type === "mwTransToWeb" && typeof parsed.data === "string") {
    deliverToWeb(parsed.data);
    return;
  }
  console.error(`${LOG_PREFIX} unhandled frame`, parsed);
}

async function normalizeWsPayload(data: unknown): Promise<string | null> {
  if (typeof data === "string") {
    return data;
  }
  if (typeof ArrayBuffer !== "undefined" && data instanceof ArrayBuffer) {
    return new TextDecoder("utf-8").decode(data);
  }
  if (typeof Uint8Array !== "undefined" && data instanceof Uint8Array) {
    return new TextDecoder("utf-8").decode(data);
  }
  if (typeof Blob !== "undefined" && data instanceof Blob) {
    return data.text();
  }
  console.error(`${LOG_PREFIX} unsupported WS payload type`, data);
  return null;
}

function flushOutboundQueue(): void {
  if (!socket || socket.readyState !== WebSocket.OPEN) {
    return;
  }
  while (outboundQueue.length > 0) {
    const frame = outboundQueue.shift();
    if (!frame) {
      break;
    }
    socket.send(JSON.stringify(frame));
  }
}

function sendFrame(frame: DevBridgeFrame): void {
  if (socket?.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(frame));
    return;
  }
  if (outboundQueue.length >= MAX_QUEUE) {
    throw new Error(
      `DevBridge 未连接且队列已满：请确认角编 PIE 已进游戏（ws://127.0.0.1:${bridgePort}）`,
    );
  }
  outboundQueue.push(frame);
  console.warn(`${LOG_PREFIX} WS 未就绪，已排队 queue=${outboundQueue.length}`);
  if (!socket || socket.readyState === WebSocket.CLOSED || socket.readyState === WebSocket.CLOSING) {
    connect();
  }
}

function installFakeMetaX(): void {
  window.MetaX = {
    exec(command: string): unknown {
      let payload: unknown;
      try {
        payload = JSON.parse(command) as unknown;
      } catch (error) {
        console.error(`${LOG_PREFIX} MetaX.exec JSON parse failed`, error);
        throw new Error("window.MetaX.exec failed");
      }
      if (!isRecord(payload) || payload.method !== "webTransToMw") {
        console.error(`${LOG_PREFIX} unsupported MetaX method`, payload);
        throw new Error("window.MetaX.exec unsupported method");
      }
      const param = payload.param;
      if (!Array.isArray(param) || param.length === 0 || !isRecord(param[0])) {
        console.error(`${LOG_PREFIX} webTransToMw param invalid`, param);
        throw new Error("window.MetaX.exec invalid param");
      }
      sendFrame({
        v: FRAME_VERSION,
        dir: "h5_to_mw",
        type: "webTransToMw",
        data: param[0].data,
      });
      return undefined;
    },
  };
}

function connect(): void {
  if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) {
    return;
  }
  intentionalClose = false;
  const url = `ws://127.0.0.1:${bridgePort}`;
  console.log(`${LOG_PREFIX} connecting ${url}`);
  const next = new WebSocket(url);
  socket = next;

  next.onopen = () => {
    reconnectAttempts = 0;
    console.log(`${LOG_PREFIX} connected`);
    try {
      next.send(
        JSON.stringify({
          v: FRAME_VERSION,
          dir: "sys",
          type: "hello",
          role: "h5",
        } satisfies DevBridgeFrame),
      );
      flushOutboundQueue();
    } catch (error) {
      console.error(`${LOG_PREFIX} hello/flush failed`, error);
    }
  };

  next.onmessage = (event: MessageEvent) => {
    void (async () => {
      const text = await normalizeWsPayload(event.data);
      if (text == null) {
        return;
      }
      handleSocketMessage(text);
    })();
  };

  next.onerror = () => {
    console.error(`${LOG_PREFIX} socket error — 请确认角编 PIE 已进游戏并自动启桥`);
  };

  next.onclose = () => {
    if (socket === next) {
      socket = undefined;
    }
    if (intentionalClose) {
      return;
    }
    if (reconnectAttempts >= MAX_RECONNECT) {
      console.error(`${LOG_PREFIX} reconnect exhausted; 确认 PIE 已运行后刷新`);
      return;
    }
    reconnectAttempts += 1;
    const attempt = reconnectAttempts;
    window.setTimeout(() => {
      console.log(`${LOG_PREFIX} reconnect ${attempt}/${MAX_RECONNECT}`);
      connect();
    }, RECONNECT_DELAY_MS);
  };
}

/**
 * 在 URL 含 `?devBridge=1` 时安装假 MetaX 并连接角编 DevBridge。
 * @returns 已安装返回 true；未启用开关返回 false。
 */
export function installDevMetaXBridge(): boolean {
  if (installed) {
    return true;
  }
  const { port } = readQueryFlag();
  const userAgent = typeof navigator === "undefined" ? "" : navigator.userAgent;
  const search = typeof window === "undefined" ? "" : window.location.search;
  const hasRealMetaX = typeof window.MetaX?.exec === "function"
    || typeof window.webkit?.messageHandlers?.MetaX?.postMessage === "function";
  if (!shouldInstallDevMetaXBridge(search, userAgent, hasRealMetaX)) {
    if (/Android|iPhone|iPad|iPod/i.test(userAgent) && new URLSearchParams(search).get("devBridge") === "1") {
      console.warn(`${LOG_PREFIX} mobile WebView: skip fake MetaX; use App webTransToMw`);
    }
    return false;
  }

  bridgePort = port;
  installFakeMetaX();
  connect();
  installed = true;
  console.log(`${LOG_PREFIX} installed (port=${bridgePort})`);
  return true;
}

/**
 * 主动断开 DevBridge（测试用）。
 * @returns 无返回值。
 */
export function uninstallDevMetaXBridge(): void {
  intentionalClose = true;
  outboundQueue.length = 0;
  if (socket) {
    try {
      socket.close();
    } catch (error) {
      console.error(`${LOG_PREFIX} close failed`, error);
    }
    socket = undefined;
  }
  if (installed) {
    delete window.MetaX;
  }
  installed = false;
  reconnectAttempts = 0;
}
