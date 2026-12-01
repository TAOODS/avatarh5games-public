import { saveIdentityFields } from "../bridge/openContext.ts";
import { isMetaXAvailable } from "../bridge/metax.snippet";
import { request } from "../bridge/web-router.snippet";
import { assertH5GameSavePayload, H5_GAME_SAVE_MAX_BYTES } from "./payload.ts";

export { assertH5GameSavePayload, H5_GAME_SAVE_MAX_BYTES };

/** 建议的两次成功 Set 最小间隔。角编不做硬限流，引擎侧过密会失败。 */
export const H5_GAME_SAVE_MIN_INTERVAL_MS = 6_000;

const SAVE_TIMEOUT_MS = 15_000;

export type H5GameSaveLoadResult<T> = {
  exists: boolean;
  payload?: T;
};

type SaveBuffer = {
  /** 记下最新整档。短时间多次调用只保留最后一份，并按最小间隔发出。 */
  update: (payload: unknown) => void;
  /**
   * 立刻覆盖写入这一份，不等待最小间隔。
   * 发奖、过关、退出前用这个，避免还在排队的旧档稍后盖掉。
   */
  writeNow: (payload: unknown) => Promise<void>;
  /** 立刻发出尚未写出的最新整档。页面退出前调用。 */
  flush: () => Promise<void>;
};

function assertBridge(): void {
  if (!isMetaXAvailable()) {
    throw new Error("当前没有角编桥，无法读写存档");
  }
}

/**
 * 读取当前用户、当前这场 H5 的整档。
 * 地址上有游戏 Id 时作为 msgInfo.h5GameId 同级发送，不写入 payload。没有则由角编用打开记录。
 * exists=false 表示尚无存档。无桥、result≠0、回包缺 exists 时抛错。
 * 2026-10-23 14:52:00 原因：重启后的角编靠这个字段认出存档。
 */
export async function loadH5GameSave<T = unknown>(): Promise<H5GameSaveLoadResult<T>> {
  assertBridge();
  const reply = await request<{ exists?: boolean; payload?: T }>(
    "H5GameSaveGet_Ask",
    { ...saveIdentityFields() },
    SAVE_TIMEOUT_MS,
  );
  if (reply.result !== 0) {
    throw new Error(reply.message ?? `H5GameSaveGet failed: ${reply.result}`);
  }
  if (typeof reply.data?.exists !== "boolean") {
    throw new Error("H5GameSaveGet reply data invalid");
  }
  if (!reply.data.exists) return { exists: false };
  return { exists: true, payload: reply.data.payload };
}

/**
 * 覆盖写入整档。调用方自己控制频率；频繁改动用 createH5GameSaveBuffer。
 * 地址上有游戏 Id 时作为 msgInfo.h5GameId 与 payload 同级发送，不写入 payload。
 * 2026-10-23 14:52:00 原因：重启后的角编靠这个字段认出存档。
 */
export async function saveH5GameSave(payload: unknown): Promise<void> {
  assertBridge();
  assertH5GameSavePayload(payload);
  const reply = await request(
    "H5GameSaveSet_Ask",
    { payload, ...saveIdentityFields() } as Record<string, unknown>,
    SAVE_TIMEOUT_MS,
  );
  if (reply.result !== 0) {
    throw new Error(reply.message ?? `H5GameSaveSet failed: ${reply.result}`);
  }
}

/**
 * 会话内合并写入。update 只留最新档，成功 Set 之间默认至少间隔 6 秒。
 * 发奖、过关用 writeNow 立刻写。退出、切后台前调用 flush。
 */
export function createH5GameSaveBuffer(
  minIntervalMs: number = H5_GAME_SAVE_MIN_INTERVAL_MS,
): SaveBuffer {
  if (!Number.isFinite(minIntervalMs) || minIntervalMs < 0) {
    throw new Error("存档写入间隔必须是非负数字");
  }

  let latest: unknown;
  let dirty = false;
  let revision = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let lastSentAt = 0;
  let chain: Promise<void> = Promise.resolve();

  function arm(delayMs: number): void {
    if (timer !== undefined || !dirty) return;
    timer = setTimeout(() => {
      timer = undefined;
      void flush();
    }, delayMs);
  }

  function update(payload: unknown): void {
    assertH5GameSavePayload(payload);
    latest = payload;
    dirty = true;
    revision += 1;
    const elapsed = lastSentAt === 0 ? minIntervalMs : Date.now() - lastSentAt;
    arm(Math.max(0, minIntervalMs - elapsed));
  }

  function writeNow(payload: unknown): Promise<void> {
    update(payload);
    return flush();
  }

  function flush(): Promise<void> {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
    if (!dirty) return chain;

    const payload = latest;
    const seen = revision;
    dirty = false;
    const task = chain.then(async () => {
      try {
        await saveH5GameSave(payload);
        lastSentAt = Date.now();
      } catch (error) {
        if (revision === seen) {
          latest = payload;
          dirty = true;
        }
        throw error;
      }
    });
    chain = task.then(
      () => undefined,
      () => undefined,
    );
    return task.finally(() => {
      if (dirty && revision !== seen) {
        const elapsed = lastSentAt === 0 ? minIntervalMs : Date.now() - lastSentAt;
        arm(Math.max(0, minIntervalMs - elapsed));
      }
    });
  }

  return { update, writeNow, flush };
}
