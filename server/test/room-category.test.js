const test = require("node:test");
const assert = require("node:assert/strict");
const { ROOM_CATEGORY, normalizeRoomCategory, roomCategoryMongoFilter } = require("../src/utils/roomCategory");

test("legacy demo room subtypes normalize into the intended public categories", () => {
  assert.equal(normalizeRoomCategory({ category: "Phòng trọ", title: "Phòng trọ tiện nghi T1-103" }), ROOM_CATEGORY.LODGING);
  assert.equal(normalizeRoomCategory({ category: "Phòng trọ", title: "Căn hộ mini T1-102" }), ROOM_CATEGORY.SERVICE_APARTMENT);
  assert.equal(normalizeRoomCategory({ category: "Phòng trọ", title: "Căn hộ mini T1-106" }), ROOM_CATEGORY.SERVICE_APARTMENT);
  assert.equal(normalizeRoomCategory({ category: "Phòng trọ tiện nghi", title: "Căn hộ mini" }), ROOM_CATEGORY.LODGING);
});

test("explicit category mapping is preferred and unrelated house category stays separate", () => {
  assert.equal(normalizeRoomCategory({ category: "Căn hộ dịch vụ", title: "Phòng T1-103" }), ROOM_CATEGORY.SERVICE_APARTMENT);
  assert.equal(normalizeRoomCategory({ category: "Nhà nguyên căn", title: "Căn hộ mini" }), "house");
});

test("API category filters include legacy category plus subtype compatibility", () => {
  const apartments = roomCategoryMongoFilter(ROOM_CATEGORY.SERVICE_APARTMENT);
  assert.ok(apartments.$or.some((clause) => clause.title?.$regex.test("Căn hộ mini T1-102")));
  assert.deepEqual(roomCategoryMongoFilter(ROOM_CATEGORY.ALL), null);
  const lodging = roomCategoryMongoFilter(ROOM_CATEGORY.LODGING);
  const genericLegacyRoomFilter = lodging.$and[0].$or.find((clause) => clause.category === "Phòng trọ");
  assert.equal(genericLegacyRoomFilter.title.$not.test("Căn hộ mini T1-102"), true);
});
