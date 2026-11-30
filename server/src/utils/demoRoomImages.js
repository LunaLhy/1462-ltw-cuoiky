const manifest = require("../../scripts/room-image-mapping.demo.json");

const DEMO_ROOM_IMAGES_BY_ID = new Map(
  manifest.rooms.map((room) => [room.roomId, room.images]),
);

const applyDemoRoomImages = (room) => {
  const value = room?.toObject ? room.toObject() : { ...room };
  const roomId = String(value?._id ?? value?.id ?? "");
  const images = DEMO_ROOM_IMAGES_BY_ID.get(roomId);
  if (!images) return value;
  return { ...value, image: images[0], images: [...images] };
};

module.exports = { applyDemoRoomImages, DEMO_ROOM_IMAGES_BY_ID };
