import { InventoryError } from "./errors.ts";
import { addItem } from "./state.ts";
import type { CatalogItem, InventoryState } from "./types.ts";

export type AdReward = {
  inventory: InventoryState;
  granted: boolean;
};

/** 完整看完一次广告后累计进度。达到次数则获得道具并清掉进度。 */
export function applyAdReward(item: CatalogItem, inventory: InventoryState, now: number): AdReward {
  const required = item.adViewsRequired ?? 0;
  if (item.itemType !== "unique" || !Number.isInteger(required) || required < 1) {
    throw new InventoryError("ad-unavailable", "这个道具不能看广告获得");
  }
  const held = inventory.items.find((entry) => entry.itemId === item.itemId);
  if (held && held.count >= item.countLimit) {
    return { inventory, granted: false };
  }

  const completed = (inventory.adViews[item.itemId] ?? 0) + 1;
  if (completed < required) {
    return {
      granted: false,
      inventory: {
        version: 1,
        items: inventory.items.map((entry) => ({ ...entry })),
        adViews: { ...inventory.adViews, [item.itemId]: completed },
      },
    };
  }

  const owned = addItem(inventory, item, 1, "ad", now);
  const adViews = { ...owned.adViews };
  delete adViews[item.itemId];
  return { granted: true, inventory: { ...owned, adViews } };
}
