import assert from "node:assert/strict";
import test from "node:test";
import {
  gamePointIdentityFields,
  iapIdentityFields,
  readH5OpenContextFromSearch,
  saveIdentityFields,
} from "../src/bridge/openContext.ts";

function withSearch(search: string, run: () => void): void {
  const previous = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = { location: { search } };
  try {
    run();
  } finally {
    if (previous === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = previous;
    }
  }
}

test("地址上的打开信息按游戏 Id、版本名和活动号读出", () => {
  const context = readH5OpenContextFromSearch(
    "?activityId=1&h5GameId=test-game&appVersionName=0.0.1",
  );
  assert.deepEqual(context, {
    h5GameId: "test-game",
    appVersionName: "0.0.1",
    activityId: "1",
  });
});

test("空白游戏 Id 当成没有，超长版本名和非法活动号仍然读出", () => {
  const context = readH5OpenContextFromSearch(
    "?activityId=0&h5GameId=%20%20&appVersionName=" + "v".repeat(65),
  );
  assert.deepEqual(context, {
    h5GameId: "",
    appVersionName: "v".repeat(65),
    activityId: "0",
  });
});

test("地址上有的打开页参数按各协议字段名传出", () => {
  withSearch("?activityId=1&h5GameId=test-game&appVersionName=0.0.1", () => {
    const saveFields = saveIdentityFields();
    const pointFields = gamePointIdentityFields();
    const iapFields = iapIdentityFields();
    assert.deepEqual(saveFields, { h5GameId: "test-game" });
    assert.deepEqual(pointFields, { h5game_id: "test-game" });
    assert.deepEqual(iapFields, {
      h5game_id: "test-game",
      app_version_name: "0.0.1",
      activity_id: "1",
    });
    assert.equal("userId" in saveFields, false);
    assert.equal("userId" in pointFields, false);
    assert.equal("userId" in iapFields, false);
  });
});

test("空白游戏 Id 不传，超长版本名和非法活动号仍传给内购", () => {
  withSearch("?activityId=0&h5GameId=%20%20&appVersionName=" + "v".repeat(65), () => {
    assert.deepEqual(saveIdentityFields(), {});
    assert.deepEqual(gamePointIdentityFields(), {});
    assert.deepEqual(iapIdentityFields(), {
      app_version_name: "v".repeat(65),
      activity_id: "0",
    });
  });
});
