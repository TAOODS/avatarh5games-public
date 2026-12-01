/** 与角编 DataStorage 单 key 上限一致。 */
export const H5_GAME_SAVE_MAX_BYTES = 64 * 1024;

function containsMap(value: unknown, seen: WeakSet<object>): boolean {
  if (typeof Map !== "undefined" && value instanceof Map) return true;
  if (typeof value !== "object" || value === null) return false;
  if (seen.has(value)) return false;
  seen.add(value);
  if (Array.isArray(value)) return value.some((item) => containsMap(item, seen));
  const record = value as Record<string, unknown>;
  return Object.keys(record).some((key) => containsMap(record[key], seen));
}

/**
 * 拒绝角编存不下的整档。通过则返回 UTF-8 字节长度。
 * 嵌套 Map、循环引用、超过 64KB 都会抛错。
 */
export function assertH5GameSavePayload(payload: unknown): number {
  if (payload === undefined) throw new Error("存档 payload 必填");
  if (typeof payload === "function") throw new Error("存档 payload 不能是函数");
  if (containsMap(payload, new WeakSet())) throw new Error("存档 payload 不能包含 Map");

  let json = "";
  try {
    json = JSON.stringify(payload);
  } catch (error) {
    console.error("[avatarH5] 存档 payload 不可序列化", error);
    throw new Error("存档 payload 不可序列化");
  }
  if (json === undefined) throw new Error("存档 payload 不可序列化");

  const bytes = new TextEncoder().encode(json).length;
  if (bytes > H5_GAME_SAVE_MAX_BYTES) {
    throw new Error(`存档超过 ${H5_GAME_SAVE_MAX_BYTES} 字节`);
  }
  return bytes;
}
