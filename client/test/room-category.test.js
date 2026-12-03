import test from "node:test";
import assert from "node:assert/strict";
import { normalizeRoomCategory, ROOM_CATEGORY } from "../src/utils/roomCategory.js";

test("category normalization maps legacy generic category by known subtype title", () => {
  assert.equal(normalizeRoomCategory({ category: "Phòng trọ", title: "Phòng trọ tiện nghi T1-103" }), ROOM_CATEGORY.LODGING);
  assert.equal(normalizeRoomCategory({ category: "Phòng trọ", title: "Căn hộ mini T1-102" }), ROOM_CATEGORY.SERVICE_APARTMENT);
  assert.equal(normalizeRoomCategory({ category: "Phòng trọ", title: "Căn hộ mini T1-106" }), ROOM_CATEGORY.SERVICE_APARTMENT);
  assert.equal(normalizeRoomCategory({ category: "Phòng trọ tiện nghi", title: "Căn hộ mini" }), ROOM_CATEGORY.LODGING);
});

test("explicit normalized category takes precedence over title", () => {
  assert.equal(normalizeRoomCategory({ category: "Căn hộ dịch vụ", title: "Phòng trọ T1-103" }), ROOM_CATEGORY.SERVICE_APARTMENT);
  assert.equal(normalizeRoomCategory({ category: "Phòng trọ tiện nghi", title: "Phòng T1-103" }), ROOM_CATEGORY.LODGING);
});
