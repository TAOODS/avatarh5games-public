export class InventoryError extends Error {
  readonly code:
    | "already-owned"
    | "not-purchasable"
    | "bad-quantity"
    | "insufficient"
    | "ad-unavailable"
    | "invalid-save"
    | "purchase-limit"
    | "count-limit"
    | "pending"
    | "receipt-mismatch"
    | "save-failed";

  constructor(
    code: InventoryError["code"],
    message: string,
  ) {
    super(message);
    this.name = "InventoryError";
    this.code = code;
  }
}
