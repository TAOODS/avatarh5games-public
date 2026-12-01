// 2026-08-11：提供可独立复制的 RoleEditor H5 运输实现，避免 H5 自造桥接、代理或私有协议。

import { getLastMetaXExecError, isMetaXAvailable, webTransToMw } from "./metax.snippet";

export type HttpMethod = "GET" | "POST";

export type ReplyInfo<T = unknown> = {
  result: number;
  message?: string;
  statusCode?: number;
  data?: T;
  extra?: { reqId?: string };
};

export type HttpOptions = {
  method?: HttpMethod;
  body?: Record<string, unknown>;
  query?: Record<string, unknown>;
  timeoutMs?: number;
};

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

type PendingRequest = {
  replyType: string;
  resolve: (reply: ReplyInfo) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
};

type InboundMessage = {
  msgType: string;
  msgInfo: unknown;
};

const CHANNEL = "channel/web2ugc";
const DEFAULT_TIMEOUT_MS = 30_000;
const ASK_SUFFIX = "_Ask";
const REPLY_SUFFIX = "_Reply";
const HTTP_PROXY_ASK = "WebHttpProxy_Ask";
const EXTERNAL_ROUTER_PREFIX = "externalRouter/";
const TOKEN_KEY_FRAGMENT = "token";
const URL_SCHEME_PATTERN = /^[a-z][a-z\d+.-]*:\/\//i;
const FORBIDDEN_CREDENTIAL_KEYS = new Set([
  "authorization",
  "cookie",
  "gate",
  "session",
]);
const pending = new Map<string, {
  replyType: string;
  resolve: (reply: ReplyInfo) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}>();
const listeners = new Map<string, Set<(info: unknown) => void>>();

let installed = false;
let previousMwTransToWeb: MwTransToWebCallback | undefined;
let fallbackRequestSequence = 0;

/**
 * 判断未知值是否为可读取键值的非数组对象。
 * @param value 待检查的运行时值。
 * @returns 值可作为字符串键对象读取时返回 true。
 * 2026-08-11：RoleEditor H5 运输需要在不信任 App 入站值的情况下安全读取字段。
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * 生成每次 Ask 使用的非空关联 ID。
 * @returns 浏览器支持时返回 UUID，否则返回包含时间与本地序号的唯一候选值。
 * 2026-08-11：RoleEditor Ask/Reply 必须按 reqId 关联，且示例不能依赖仓库外工具。
 */
function createRequestId(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }

  fallbackRequestSequence += 1;
  return `roleeditor-h5-${Date.now()}-${fallbackRequestSequence}`;
}

/**
 * 将 Ask 类型转换为唯一允许的同名前缀 Reply 类型。
 * @param askType 必须以 `_Ask` 结尾的消息类型。
 * @returns 对应的 `_Reply` 消息类型。
 * 2026-08-11：避免请求方手写 Reply 类型造成串单或接受错误消息。
 */
function deriveReplyType(askType: string): string {
  return `${askType.slice(0, -ASK_SUFFIX.length)}${REPLY_SUFFIX}`;
}

/**
 * 解析一层 JSON 字符串；Android App `loadJs` 会把载荷包成 `"{...}"`（非法 JSON）。
 * @param raw 当前层的字符串。
 * @returns 解包后的值。
 * @throws 既不是合法 JSON、也不是首尾多余双引号包装时抛出 SyntaxError。
 */
function parseJsonLayer(raw: string): unknown {
  const trimmed = raw.trim();
  try {
    return JSON.parse(trimmed) as unknown;
  } catch {
    // App 实际调用：mwTransToWeb('"{\"msgType\":...}"')，JS 求值后变成 "{"msgType":...}"
    if (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) {
      return JSON.parse(trimmed.slice(1, -1)) as unknown;
    }
    throw new SyntaxError("invalid mwTransToWeb JSON payload");
  }
}

/**
 * 最多解析两层 JSON 字符串，兼容 App 重复序列化与 Android 额外引号包装。
 * @param value App 传给 `mwTransToWeb` 的原始参数。
 * @returns 解包后的对象或原始非字符串值。
 * @throws 任一 JSON 字符串层无法解析时抛出 SyntaxError。
 * 2026-08-11：不同 Android WebView 链路可能额外包一层 JSON 字符串。
 */
function unwrapJson(value: unknown): unknown {
  let currentValue = value;
  const maximumJsonLayers = 2;

  for (let layerIndex = 0; layerIndex < maximumJsonLayers; layerIndex += 1) {
    if (typeof currentValue !== "string") {
      return currentValue;
    }
    currentValue = parseJsonLayer(currentValue);
  }

  return currentValue;
}

/**
 * 校验并提取固定的 MW→H5 消息外形。
 * @param value 最多两层 JSON 解包后的未知值。
 * @returns 合法消息；字段不合法时返回 undefined 并记录诊断日志。
 * 2026-08-11：阻止缺少 msgType 或 msgInfo 的入站值进入关联和广播流程。
 */
function toInboundMessage(value: unknown): InboundMessage | undefined {
  if (!isRecord(value)) {
    console.error("[roleeditor-h5] inbound message must be an object");
    return undefined;
  }

  const payload =
    typeof value.msgType !== "string" && isRecord(value.content) ? value.content : value;

  if (typeof payload.msgType !== "string" || payload.msgType.length === 0) {
    return undefined;
  }

  if (!Object.prototype.hasOwnProperty.call(payload, "msgInfo")) {
    console.error("[roleeditor-h5] inbound message is missing msgInfo");
    return undefined;
  }

  return {
    msgType: payload.msgType,
    msgInfo: payload.msgInfo,
  };
}

/**
 * 从 Reply 候选的 msgInfo 中读取非空 reqId。
 * @param msgInfo Reply 或 Push 的消息体。
 * @returns 合法 reqId；不存在或非法时返回 undefined。
 * 2026-08-11：只有非空字符串 reqId 才能参与 Ask/Reply 关联。
 */
function readRequestId(msgInfo: unknown): string | undefined {
  if (!isRecord(msgInfo) || !isRecord(msgInfo.extra)) {
    return undefined;
  }

  const requestId = msgInfo.extra.reqId;
  if (typeof requestId !== "string" || requestId.length === 0) {
    return undefined;
  }

  return requestId;
}

/**
 * 校验 Reply 基本结构，确保 resolve 收到 result 与匹配的 reqId。
 * @param msgInfo 待校验的 Reply 消息体。
 * @param expectedRequestId pending 中登记的关联 ID。
 * @returns 满足公共 ReplyInfo 契约时返回 true。
 * 2026-08-11：拒绝结构残缺的 App 入站值，避免业务误把畸形消息当成功响应。
 */
function isReplyInfo(
  msgInfo: unknown,
  expectedRequestId: string,
): msgInfo is ReplyInfo {
  if (!isRecord(msgInfo) || typeof msgInfo.result !== "number") {
    return false;
  }
  return readRequestId(msgInfo) === expectedRequestId;
}

/**
 * 向 exact msgType 的订阅者广播 Push，并隔离单个监听器异常。
 * @param message 已完成外形校验且不带 reqId 的 Push。
 * @returns 无返回值；监听器异常仅记录日志，不中断其他监听器。
 * 2026-08-11：Push 没有 reqId，只能按 msgType 分发且不能影响 Reply 处理。
 */
function dispatchPush(message: InboundMessage): void {
  const messageListeners = listeners.get(message.msgType);
  if (!messageListeners) {
    return;
  }

  for (const listener of messageListeners) {
    try {
      listener(message.msgInfo);
    } catch (error) {
      console.error(
        `[roleeditor-h5] listener failed for ${message.msgType}`,
        error,
      );
    }
  }
}

/**
 * 按 reqId 与预期 Reply 类型完成 pending 请求，否则记录并忽略。
 * @param message 已完成外形校验且带非空 reqId 的 Reply 候选。
 * @param requestId 从 msgInfo.extra 读取的关联 ID。
 * @returns 无返回值；成功匹配时清理超时器和 pending 条目。
 * 2026-08-11：双重匹配可防止并发请求串单或同 reqId 错类型响应。
 */
function dispatchReply(message: InboundMessage, requestId: string): void {
  const pendingRequest = pending.get(requestId);
  if (!pendingRequest) {
    console.warn(`[roleeditor-h5] no pending request for reqId ${requestId}`);
    return;
  }

  if (message.msgType !== pendingRequest.replyType) {
    console.error(
      `[roleeditor-h5] reply type mismatch: expected ${pendingRequest.replyType}, received ${message.msgType}`,
    );
    return;
  }

  if (!isReplyInfo(message.msgInfo, requestId)) {
    console.error(`[roleeditor-h5] invalid ReplyInfo for reqId ${requestId}`);
    return;
  }

  pending.delete(requestId);
  clearTimeout(pendingRequest.timer);
  pendingRequest.resolve(message.msgInfo);
}

/**
 * 安全调用安装前已有的 mwTransToWeb hook。
 * @param params App 传入的原始参数，保持不变交给旧 hook。
 * @returns 无返回值；旧 hook 异常会被记录且不会破坏新运输层。
 * 2026-08-11：Skill 必须与宿主页既有回调链式共存，并保留依赖 this 的 window receiver。
 */
function invokePreviousHook(params: unknown): void {
  if (!previousMwTransToWeb || previousMwTransToWeb === handleMwTransToWeb) {
    return;
  }

  try {
    previousMwTransToWeb.call(window, params);
  } catch (error) {
    console.error("[roleeditor-h5] previous mwTransToWeb hook failed", error);
  }
}

/**
 * 解析并分发 App 入站消息，最后始终安全调用旧 hook。
 * @param params App 传入的对象、JSON 字符串或双层 JSON 字符串。
 * @returns 无返回值；非法消息被记录并忽略。
 * 2026-08-11：集中实现两层解包、Reply 双重匹配、Push 广播和旧 hook 兼容。
 */
function handleMwTransToWeb(params: unknown): void {
  try {
    const unwrappedValue = unwrapJson(params);
    const message = toInboundMessage(unwrappedValue);
    if (!message) {
      return;
    }

    const requestId = readRequestId(message.msgInfo);
    if (requestId) {
      dispatchReply(message, requestId);
      return;
    }

    dispatchPush(message);
  } catch (error) {
    console.error("[roleeditor-h5] failed to parse inbound message", error);
  } finally {
    invokePreviousHook(params);
  }
}

/**
 * 安装 RoleEditor 入站回调；重复调用不会覆盖已保存的旧 hook。
 * @returns 无返回值；安装后 window.mwTransToWeb 负责新消息并链式调用旧 hook。
 * 2026-08-11：为独立下发的 H5 提供幂等且不破坏宿主页的安装入口。
 */
export function install(): void {
  if (installed) {
    return;
  }

  previousMwTransToWeb = window.mwTransToWeb;
  window.mwTransToWeb = handleMwTransToWeb;
  installed = true;
}

/**
 * 发送 RoleEditor Ask 并等待 reqId 与类型都匹配的 Reply。
 * @param msgType catalog 中已 open 且以 `_Ask` 结尾的消息类型。
 * @param msgInfo 能力字段；本函数会合并并覆盖 extra.reqId。
 * @param timeoutMs 正数超时毫秒数，默认 30000。
 * @returns 匹配 Reply 的 Promise；超时、桥不存在或 exec 抛错时拒绝。
 * 2026-08-11：统一 pending 先登记、固定 MetaX 信封及失败清理，防止业务层自造运输。
 */
export function request<T = unknown>(
  msgType: `${string}_Ask`,
  msgInfo: Record<string, unknown> = {},
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): Promise<ReplyInfo<T>> {
  if (typeof msgType !== "string" || !msgType.endsWith(ASK_SUFFIX)) {
    console.error("[roleeditor-h5] msgType must end with _Ask", msgType);
    return Promise.reject(new Error("msgType must end with _Ask"));
  }

  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    console.error("[roleeditor-h5] timeoutMs must be a positive number");
    return Promise.reject(new Error("timeoutMs must be a positive number"));
  }

  if (!isRecord(msgInfo)) {
    console.error("[roleeditor-h5] msgInfo must be an object");
    return Promise.reject(new Error("msgInfo must be an object"));
  }

  install();
  const requestId = createRequestId();
  const replyType = deriveReplyType(msgType);
  const existingExtra = isRecord(msgInfo.extra) ? msgInfo.extra : {};

  /**
   * 登记请求后调用 MetaX，并将所有同步失败转换为带清理的 Promise rejection。
   * @param resolve 完成匹配 Reply 的 Promise 回调。
   * @param reject 拒绝运输失败或超时的 Promise 回调。
   * @returns 无返回值；pending 生命周期由 Reply、超时或发送失败结束。
   * 2026-08-11：必须先登记 pending 再发送，避免同步回包竞态。
   */
  function executeRequest(
    resolve: (reply: ReplyInfo<T>) => void,
    reject: (error: Error) => void,
  ): void {
    /**
     * 超时后删除对应 pending 并拒绝 Promise。
     * @returns 无返回值；仅处理当前 requestId。
     * 2026-08-11：防止无 Reply 的请求永久占用 pending。
     */
    function handleTimeout(): void {
      pending.delete(requestId);
      reject(new Error(`RoleEditor request timed out: ${msgType}`));
    }

    const timer = setTimeout(handleTimeout, timeoutMs);
    const pendingRequest: PendingRequest = {
      replyType,
      /**
       * 将公共 ReplyInfo 转回当前请求的泛型数据类型。
       * @param reply 已由入站校验确认结构与 requestId 的 Reply。
       * @returns 无返回值；完成当前 Promise。
       * 2026-08-11：pending Map 需要统一存储不同泛型请求的完成函数。
       */
      resolve: (reply: ReplyInfo): void => {
        resolve(reply as ReplyInfo<T>);
      },
      reject,
      timer,
    };
    pending.set(requestId, pendingRequest);

    const payload = {
      key: CHANNEL,
      content: {
        msgType,
        msgInfo: {
          ...msgInfo,
          extra: {
            ...existingExtra,
            reqId: requestId,
          },
        },
      },
    };

    const ok = webTransToMw(payload);
    if (!ok) {
      clearTimeout(timer);
      pending.delete(requestId);
      const message = getLastMetaXExecError() || "webTransToMw 调用失败";
      console.error(`[roleeditor-h5] ${message}`);
      reject(new Error(message));
    }
  }

  /**
   * MetaX 已注入时必须在当前同步栈里 exec（与 WebGame 一致）。
   * 不能 waitForMetaX().then(...)：微任务里调原生 exec，Java 进不去。
   */
  return new Promise<ReplyInfo<T>>((resolve, reject) => {
    const run = (): void => {
      executeRequest(resolve, reject);
    };

    if (isMetaXAvailable()) {
      run();
      return;
    }

    const startedAt = Date.now();
    const poll = window.setInterval(() => {
      if (isMetaXAvailable()) {
        window.clearInterval(poll);
        run();
        return;
      }
      if (Date.now() - startedAt >= 8_000) {
        window.clearInterval(poll);
        console.error("[roleeditor-h5] MetaX bridge is unavailable");
        reject(new Error("MetaX bridge is unavailable"));
      }
    }, 100);
  });
}

/**
 * 判断 body/query 任意深度是否存在禁止的凭据键。
 * @param value 当前递归节点，可为对象、数组或原始值。
 * @param visited 已检查对象集合，用于安全处理循环引用。
 * @returns 命中大小写无关 token 子串、Authorization、Cookie、gate 或 session 键时返回 true。
 * 2026-08-11：与协议真相源保持一致，在 H5 发送前阻断所有层级和数组对象中的凭据。
 */
function containsForbiddenCredential(
  value: unknown,
  visited: WeakSet<object>,
): boolean {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  if (visited.has(value)) {
    return false;
  }
  visited.add(value);

  if (Array.isArray(value)) {
    for (const arrayItem of value) {
      if (containsForbiddenCredential(arrayItem, visited)) {
        return true;
      }
    }
    return false;
  }

  for (const [key, nestedValue] of Object.entries(value)) {
    const normalizedKey = key.toLowerCase();
    if (
      normalizedKey.includes(TOKEN_KEY_FRAGMENT)
      || FORBIDDEN_CREDENTIAL_KEYS.has(normalizedKey)
    ) {
      return true;
    }

    if (containsForbiddenCredential(nestedValue, visited)) {
      return true;
    }
  }

  return false;
}

/**
 * 检查相对路径是否包含当前目录或父目录点路径段。
 * @param pathSegments 已按 `/` 分隔的路径片段。
 * @returns 任一片段为 `.` 或 `..` 时返回 true。
 * 2026-08-11：显式阻断可改变目标资源解释的路径穿越片段。
 */
function containsDotPathSegment(pathSegments: string[]): boolean {
  for (const pathSegment of pathSegments) {
    if (pathSegment === "." || pathSegment === "..") {
      return true;
    }
  }
  return false;
}

/**
 * 规范化并校验 RoleEditor HttpProxy 相对路径。
 * @param path 调用方提供的相对路径候选。
 * @returns 与输入逐字一致的合法相对路径。
 * @throws 完整 URL、空路径、externalRouter、查询片段、反斜杠或点路径段会抛错。
 * 2026-08-18：阻止 H5 通过完整 URL 或 `externalRouter/` 绕过角编相对路径边界。
 */
function normalizeHttpPath(path: string): string {
  if (typeof path !== "string" || path.trim() !== path || path.length === 0) {
    console.error("[roleeditor-h5] HttpProxy path must be a non-empty string");
    throw new Error("HttpProxy path must be a non-empty string");
  }

  if (path.startsWith("/")) {
    console.error("[roleeditor-h5] HttpProxy path must not start with slash");
    throw new Error("HttpProxy accepts relative paths without a leading slash");
  }

  const lowerPath = path.toLowerCase();
  if (
    URL_SCHEME_PATTERN.test(path)
    || lowerPath.startsWith("http://")
    || lowerPath.startsWith("https://")
  ) {
    console.error("[roleeditor-h5] complete URLs are forbidden");
    throw new Error("HttpProxy accepts relative paths only");
  }

  const pathSegments = path.split("/");
  if (
    URL_SCHEME_PATTERN.test(path)
    || path.toLowerCase().startsWith("http://")
    || path.toLowerCase().startsWith("https://")
    || path.includes(EXTERNAL_ROUTER_PREFIX)
    || path.includes("?")
    || path.includes("#")
    || path.includes("\\")
    || containsDotPathSegment(pathSegments)
  ) {
    console.error("[roleeditor-h5] invalid HttpProxy relative path", path);
    throw new Error("Invalid HttpProxy relative path");
  }

  return path;
}

/**
 * 通过唯一 RoleEditor HttpProxy 能力请求 HTTP 数据。
 * @param path RoleEditor 相对路径；开头 `/` 与完整 URL 都会直接拒绝。
 * @param options GET/POST、body、query 与可选超时设置。
 * @returns `result=0` 时返回 Reply data；否则拒绝并携带诊断 message。
 * @throws 路径、body/query 结构或任意层级凭据键违规时在发送前抛错。
 * 2026-08-11：提供受控 HTTP 入口并阻断 token、Authorization、Cookie 和 H5 自建代理绕过。
 */
export async function http<T = unknown>(
  path: string,
  options: HttpOptions = {},
): Promise<T> {
  const normalizedPath = normalizeHttpPath(path);
  const method = options.method ?? "GET";

  if (method !== "GET" && method !== "POST") {
    console.error("[roleeditor-h5] HttpProxy method must be GET or POST");
    throw new Error("HttpProxy method must be GET or POST");
  }

  if (options.body !== undefined && !isRecord(options.body)) {
    console.error("[roleeditor-h5] HttpProxy body must be an object");
    throw new Error("HttpProxy body must be an object");
  }

  if (options.query !== undefined && !isRecord(options.query)) {
    console.error("[roleeditor-h5] HttpProxy query must be an object");
    throw new Error("HttpProxy query must be an object");
  }

  if (
    containsForbiddenCredential(options.body, new WeakSet<object>())
    || containsForbiddenCredential(options.query, new WeakSet<object>())
  ) {
    console.error(
      "[roleeditor-h5] HttpProxy body/query contains forbidden credentials",
    );
    throw new Error("HttpProxy body/query contains forbidden credentials");
  }

  const reply = await request<T>(
    HTTP_PROXY_ASK,
    {
      path: normalizedPath,
      method,
      body: options.body,
      query: options.query,
    },
    options.timeoutMs,
  );

  if (reply.result !== 0) {
    const failMessage = reply.message ?? `HttpProxy failed with result=${reply.result}`;
    console.error(
      `[roleeditor-h5] HttpProxy failed with result=${reply.result}`,
      failMessage,
      normalizedPath,
      options.query ?? options.body,
    );
    throw new Error(failMessage);
  }

  return reply.data as T;
}

/**
 * 订阅不带 reqId 的 exact msgType Push。
 * @param msgType catalog 中已 open 的 Push 消息类型。
 * @param listener 每次 Push 到达时接收 msgInfo 的同步监听器。
 * @returns 幂等解除订阅函数；页面销毁时必须调用。
 * 2026-08-11：统一 Push 生命周期，避免页面卸载后残留监听器。
 */
export function subscribe<T = unknown>(
  msgType: string,
  listener: (msgInfo: T) => void,
): () => void {
  if (typeof msgType !== "string" || msgType.length === 0) {
    console.error("[roleeditor-h5] subscribe msgType must be non-empty");
    throw new Error("subscribe msgType must be non-empty");
  }

  if (typeof listener !== "function") {
    console.error("[roleeditor-h5] subscribe listener must be a function");
    throw new Error("subscribe listener must be a function");
  }

  install();
  const untypedListener = listener as (info: unknown) => void;
  const messageListeners = listeners.get(msgType) ?? new Set();
  messageListeners.add(untypedListener);
  listeners.set(msgType, messageListeners);

  /**
   * 从当前 msgType 集合移除监听器，并在集合为空时清理 Map。
   * @returns 无返回值；重复调用保持幂等。
   * 2026-08-11：页面销毁必须可彻底释放 Push 监听器引用。
   */
  function unsubscribe(): void {
    const currentListeners = listeners.get(msgType);
    if (!currentListeners) {
      return;
    }

    currentListeners.delete(untypedListener);
    if (currentListeners.size === 0) {
      listeners.delete(msgType);
    }
  }

  return unsubscribe;
}
