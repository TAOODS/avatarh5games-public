/** 商品定义。获取时间不在这里，记在背包条目上。标价是一件自定义商品的派对币。 */
export type CatalogItem = {
  itemId: string;
  itemType: "unique" | "stack";
  name: string;
  /** 一件的标价，单位派对币。支付件数等于标价乘获得件数。 */
  coinPrice: number;
  /** 通过购买最多获得的件数。唯一道具为 1。 */
  purchaseLimit: number;
  /** 背包中该道具的数量上限。唯一道具为 1。 */
  countLimit: number;
  /** 仅 unique。看完这么多次广告后获得。未填或小于 1 表示不能看广告获得。 */
  adViewsRequired?: number;
};

/** 背包中的一条物品。数量上限在首次获得时从商品定义抄下来。 */
export type BagItem = {
  itemId: string;
  itemType: "unique" | "stack";
  count: number;
  countLimit: number;
  /** 首次获得时间，毫秒时间戳。之后再增加不改。 */
  acquiredAt: number;
  /** 已经通过购买获得的件数。广告获得不计入。 */
  purchaseCount: number;
};

export type GainSource = "purchase" | "ad";

/** 角编整档中的背包。店面等玩法字段不要放进这里。 */
export type InventoryState = {
  version: 1;
  items: BagItem[];
  adViews: Record<string, number>;
};
