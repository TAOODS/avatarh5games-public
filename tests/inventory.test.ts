import assert from "node:assert/strict";
import test from "node:test";
import { InventoryError } from "../src/inventory/errors.ts";
import { readInventory, withInventory } from "../src/inventory/document.ts";
import { applyAdReward } from "../src/inventory/mall.ts";
import { addItem, emptyInventory, findItem } from "../src/inventory/state.ts";
import type { CatalogItem } from "../src/inventory/types.ts";

const theme: CatalogItem = {
  itemId: "theme-a",
  itemType: "unique",
  name: "主题 A",
  coinPrice: 100,
  purchaseLimit: 1,
  countLimit: 1,
  adViewsRequired: 2,
};

const sticker: CatalogItem = {
  itemId: "sticker-a",
  itemType: "stack",
  name: "贴纸 A",
  coinPrice: 16,
  purchaseLimit: 9,
  countLimit: 9,
};

test("增加物品时记下类型、数量、上限和首次获得时间", () => {
  const first = addItem(emptyInventory(), sticker, 2, "purchase", 1000);
  const again = addItem(first, sticker, 1, "ad", 2000);
  const held = findItem(again, "sticker-a");
  assert.equal(held?.itemType, "stack");
  assert.equal(held?.count, 3);
  assert.equal(held?.countLimit, 9);
  assert.equal(held?.purchaseCount, 2);
  assert.equal(held?.acquiredAt, 1000);
});

test("超过可购买次数或数量上限时不增加", () => {
  const once = addItem(emptyInventory(), { ...sticker, purchaseLimit: 2, countLimit: 3 }, 2, "purchase", 1000);
  assert.throws(
    () => addItem(once, { ...sticker, purchaseLimit: 2, countLimit: 3 }, 1, "purchase", 2000),
    (error: unknown) => error instanceof InventoryError && error.code === "purchase-limit",
  );
  assert.throws(
    () => addItem(once, { ...sticker, purchaseLimit: 9, countLimit: 2 }, 1, "ad", 2000),
    (error: unknown) => error instanceof InventoryError && error.code === "count-limit",
  );
  assert.equal(findItem(once, "sticker-a")?.count, 2);
});

test("看广告按次数累计，达到次数后发货并清掉进度", () => {
  const once = applyAdReward(theme, emptyInventory(), 1000);
  assert.equal(once.granted, false);
  assert.deepEqual(once.inventory.adViews, { "theme-a": 1 });
  assert.equal(findItem(once.inventory, "theme-a"), undefined);

  const twice = applyAdReward(theme, once.inventory, 2000);
  assert.equal(twice.granted, true);
  assert.equal(findItem(twice.inventory, "theme-a")?.acquiredAt, 2000);
  assert.equal(findItem(twice.inventory, "theme-a")?.purchaseCount, 0);
  assert.deepEqual(twice.inventory.adViews, {});
});

test("叠加道具不能靠广告发货", () => {
  assert.throws(
    () => applyAdReward(sticker, emptyInventory(), 1000),
    (error: unknown) => error instanceof InventoryError && error.code === "ad-unavailable",
  );
});

test("写入背包时保留整档里的其他字段", () => {
  const document = { version: 1, quest: { step: 2 } };
  const next = withInventory(document, addItem(emptyInventory(), theme, 1, "purchase", 1000));
  assert.deepEqual(next.quest, { step: 2 });
  assert.equal(findItem(readInventory(next), "theme-a")?.itemId, "theme-a");
  assert.deepEqual(readInventory({}).items, []);
});

test("背包字段损坏时拒绝读取，避免之后写成空档", () => {
  assert.throws(
    () => readInventory({ inventory: { items: "theme-a" } }),
    (error: unknown) => error instanceof InventoryError && error.code === "invalid-save",
  );
});
