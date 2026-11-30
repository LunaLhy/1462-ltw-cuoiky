const test = require("node:test");
const assert = require("node:assert/strict");
const manifest = require("../scripts/room-image-mapping.demo.json");
const { applyDemoRoomImages, DEMO_ROOM_IMAGES_BY_ID } = require("../src/utils/demoRoomImages");

test("300 demo room records receive their assigned four image paths", () => {
  assert.equal(manifest.rooms.length, 300);
  assert.equal(DEMO_ROOM_IMAGES_BY_ID.size, 300);
  for (const room of manifest.rooms) {
    assert.equal(room.images.length, 4, room.roomCode);
    assert.equal(new Set(room.images).size, 4, room.roomCode);
    assert.deepEqual(applyDemoRoomImages({ _id: room.roomId, image: "/images/room1.jpg", images: [] }), {
      _id: room.roomId,
      image: room.images[0],
      images: room.images,
    });
  }
});

test("room image enrichment leaves non-demo rooms unchanged", () => {
  const room = { _id: "unmapped-id", image: "/uploads/custom.jpg", images: ["/uploads/custom.jpg"] };
  assert.deepEqual(applyDemoRoomImages(room), room);
});
