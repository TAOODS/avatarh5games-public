import { InventoryError } from "./errors.ts";
import { emptyInventory } from "./state.ts";
import type { BagItem, InventoryState } from "./types.ts";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseAdViews(value: unknown): Record<string, number> {
  if (value === undefined) return {};
  if (!isRecord(value)) throw new InventoryError("invalid-save", "广告进度无法读取");
  const adViews: Record<string, number> = {};
  Object.entries(value).forEach(([itemId, count]) => {
    if (itemId.trim() === "" || !Number.isInteger(count) || (count as number) < 0) {
      throw new InventoryError("invalid-save", "广告进度无法读取");
    }
    if (count !== 0) adViews[itemId] = count as number;
  });
  return adViews;
}

function parseBagItem(value: unknown): BagItem {
  if (!isRecord(value)) throw new InventoryError("invalid-save", "背包物品无法读取");
  const itemId = value.itemId;
  const itemType = value.itemType;
  const count = value.count;
  const countLimit = value.countLimit;
  const acquiredAt = value.acquiredAt;
  const purchaseCount = value.purchaseCount;
  if (
    typeof itemId !== "string"
    || itemId.trim() === ""
    || (itemType !== "unique" && itemType !== "stack")
    || !Number.isInteger(count)
    || (count as number) < 1
    || !Number.isInteger(countLimit)
    || (countLimit as number) < 1
    || (count as number) > (countLimit as number)
    || typeof acquiredAt !== "number"
    || !Number.isFinite(acquiredAt)
    || !Number.isInteger(purchaseCount)
    || (purchaseCount as number) < 0
    || (purchaseCount as number) > (count as number)
  ) {
    throw new InventoryError("invalid-save", "背包物品无法读取");
  }
  return {
    itemId,
    itemType,
    count: count as number,
    countLimit: countLimit as number,
    acquiredAt,
    purchaseCount: purchaseCount as number,
  };
}

/** 从整档读取背包。没有 inventory 字段时视为空背包。 */
export function readInventory(document: unknown): InventoryState {
  if (!isRecord(document)) throw new InventoryError("invalid-save", "存档不是对象");
  if (!Object.prototype.hasOwnProperty.call(document, "inventory") || document.inventory === undefined) {
    return emptyInventory();
  }
  const inventory = document.inventory;
  if (!isRecord(inventory) || !Array.isArray(inventory.items)) {
    throw new InventoryError("invalid-save", "背包无法读取");
  }
  const items = inventory.items.map(parseBagItem);
  const ids = new Set<string>();
  items.forEach((item) => {
    if (ids.has(item.itemId)) throw new InventoryError("invalid-save", "背包物品重复");
    ids.add(item.itemId);
  });
  return {
    version: 1,
    items,
    adViews: parseAdViews(inventory.adViews),
  };
}

/** 替换整档中的背包，保留其他字段。 */
export function withInventory(document: Record<string, unknown>, inventory: InventoryState): Record<string, unknown> {
  return {
    ...document,
    inventory: {
      version: 1,
      items: inventory.items.map((item) => ({ ...item })),
      adViews: { ...inventory.adViews },
    },
  };
}
