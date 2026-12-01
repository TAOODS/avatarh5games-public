import { InventoryError } from "./errors.ts";
import type { CatalogItem, GainSource, InventoryState } from "./types.ts";

export function emptyInventory(): InventoryState {
  return { version: 1, items: [], adViews: {} };
}

export function cloneInventory(inventory: InventoryState): InventoryState {
  return {
    version: 1,
    items: inventory.items.map((item) => ({ ...item })),
    adViews: { ...inventory.adViews },
  };
}

export function findItem(inventory: InventoryState, itemId: string) {
  return inventory.items.find((item) => item.itemId === itemId);
}

function assertGain(item: CatalogItem, count: number): void {
  if (item.itemId.trim() === "") {
    throw new InventoryError("bad-quantity", "道具 id 不能为空");
  }
  if (!Number.isInteger(item.purchaseLimit) || item.purchaseLimit < 1) {
    throw new InventoryError("not-purchasable", "可购买次数无效");
  }
  if (!Number.isInteger(item.countLimit) || item.countLimit < 1) {
    throw new InventoryError("count-limit", "数量上限无效");
  }
  if (item.itemType === "unique" && (count !== 1 || item.countLimit !== 1 || item.purchaseLimit !== 1)) {
    throw new InventoryError("bad-quantity", "唯一道具的数量、购买次数和上限都是 1");
  }
  if (!Number.isInteger(count) || count < 1) {
    throw new InventoryError("bad-quantity", "增加数量必须是正整数");
  }
}

/** 按商品定义增加背包物品。不修改传入的背包。首次获得记下时间，再次增加只加数量。 */
export function addItem(
  inventory: InventoryState,
  item: CatalogItem,
  count: number,
  source: GainSource,
  acquiredAt: number,
): InventoryState {
  assertGain(item, count);
  if (!Number.isFinite(acquiredAt)) {
    throw new InventoryError("bad-quantity", "获得时间无效");
  }
  const next = cloneInventory(inventory);
  const current = next.items.find((entry) => entry.itemId === item.itemId);
  const held = current?.count ?? 0;
  const purchased = current?.purchaseCount ?? 0;
  if (source === "purchase" && purchased + count > item.purchaseLimit) {
    throw new InventoryError("purchase-limit", "已达到可购买次数");
  }
  if (held + count > item.countLimit || (current && held + count > current.countLimit)) {
    throw new InventoryError("count-limit", "已达到数量上限");
  }
  if (!current) {
    next.items.push({
      itemId: item.itemId,
      itemType: item.itemType,
      count,
      countLimit: item.countLimit,
      acquiredAt,
      purchaseCount: source === "purchase" ? count : 0,
    });
    return next;
  }
  current.count = held + count;
  if (source === "purchase") current.purchaseCount = purchased + count;
  return next;
}
