const ROOM_CATEGORY = Object.freeze({
  ALL: "all",
  LODGING: "lodging",
  SERVICE_APARTMENT: "service-apartment",
});

const APARTMENT_TITLE_PATTERN = /căn hộ|chung cư/i;

const normalizeRoomCategory = (room = {}) => {
  const category = String(room.category || room.type || "").trim().toLocaleLowerCase("vi");
  const title = String(room.title || "").trim();

  if (["căn hộ dịch vụ", "căn hộ mini", "chung cư mini", "căn hộ", "apartment"].includes(category) || /^(căn hộ|chung cư)(\s|$)/.test(category)) {
    return ROOM_CATEGORY.SERVICE_APARTMENT;
  }
  if (["phòng trọ", "trọ", "ktx", "dormitory", "lodging"].includes(category) || /^phòng trọ(\s|$)/.test(category)) {
    // Legacy demo records incorrectly label every room as "Phòng trọ".
    // Their explicit subtype in title is the only available discriminator.
    if (category === "phòng trọ" && APARTMENT_TITLE_PATTERN.test(title)) {
      return ROOM_CATEGORY.SERVICE_APARTMENT;
    }
    return ROOM_CATEGORY.LODGING;
  }
  if (["nhà nguyên căn", "house"].includes(category)) return "house";
  if (APARTMENT_TITLE_PATTERN.test(title)) return ROOM_CATEGORY.SERVICE_APARTMENT;
  return ROOM_CATEGORY.LODGING;
};

const roomCategoryMongoFilter = (selectedCategory) => {
  if (selectedCategory === ROOM_CATEGORY.SERVICE_APARTMENT) {
    return {
      $or: [
        { category: { $in: ["Căn hộ dịch vụ", "Căn hộ mini", "Chung cư mini", "Căn hộ", "apartment"] } },
        { category: { $regex: /^(căn hộ|chung cư)(\s|$)/i } },
        { category: "Phòng trọ", title: { $regex: APARTMENT_TITLE_PATTERN } },
      ],
    };
  }
  if (selectedCategory === ROOM_CATEGORY.LODGING) {
    return {
      $and: [
        {
          $or: [
            { category: { $in: ["Trọ", "KTX", "dormitory", "lodging"] } },
            { category: { $regex: /^phòng trọ(\s|$)/i, $ne: "Phòng trọ" } },
            { category: "Phòng trọ", title: { $not: APARTMENT_TITLE_PATTERN } },
          ],
        },
      ],
    };
  }
  return null;
};

module.exports = { ROOM_CATEGORY, normalizeRoomCategory, roomCategoryMongoFilter };
