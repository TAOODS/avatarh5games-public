import assert from "node:assert/strict";
import test from "node:test";
import { assertH5GameSavePayload, H5_GAME_SAVE_MAX_BYTES } from "../src/save/payload.ts";

const purchaseDocument = {
  inventory: {
    version: 1,
    items: [{
      itemId: "sticker-a",
      itemType: "stack",
      count: 3,
      countLimit: 99,
      acquiredAt: 1000,
      purchaseCount: 3,
    }],
    adViews: {},
  },
  purchase: {
    inflight: {
      clientOrderId: "orderid01",
      commodityId: "pay-token",
      payNumber: 48,
      grantQuantity: 3,
      item: {
        itemId: "sticker-a",
        itemType: "stack",
        name: "贴纸 A",
        coinPrice: 16,
        purchaseLimit: 99,
        countLimit: 99,
      },
    },
  },
};

test("购买整档可以写入角编存档，并返回字节长度", () => {
  const bytes = assertH5GameSavePayload(purchaseDocument);
  assert.equal(bytes, new TextEncoder().encode(JSON.stringify(purchaseDocument)).length);
  assert.ok(bytes < H5_GAME_SAVE_MAX_BYTES);
});

test("空档、函数、Map、循环引用和超限整档不能写入", () => {
  assert.throws(() => assertH5GameSavePayload(undefined), /必填/);
  assert.throws(() => assertH5GameSavePayload(() => undefined), /函数/);
  assert.throws(() => assertH5GameSavePayload({ bag: new Map([["sticker-a", 1]]) }), /Map/);
  const cycle: { self?: unknown } = {};
  cycle.self = cycle;
  assert.throws(() => assertH5GameSavePayload(cycle), /不可序列化/);
  assert.throws(
    () => assertH5GameSavePayload({ note: "x".repeat(H5_GAME_SAVE_MAX_BYTES) }),
    /超过/,
  );
});
