export const ROOM_CATEGORY = Object.freeze({
  ALL: "all",
  LODGING: "lodging",
  SERVICE_APARTMENT: "service-apartment",
});

const APARTMENT_TITLE_PATTERN = /căn hộ|chung cư/i;

export const normalizeRoomCategory = (room = {}) => {
  const category = String(room.category || room.type || "").trim().toLocaleLowerCase("vi");
  const title = String(room.title || "").trim();

  if (["căn hộ dịch vụ", "căn hộ mini", "chung cư mini", "căn hộ", "apartment"].includes(category) || /^(căn hộ|chung cư)(\s|$)/.test(category)) {
    return ROOM_CATEGORY.SERVICE_APARTMENT;
  }
  if (["phòng trọ", "trọ", "ktx", "dormitory", "lodging"].includes(category) || /^phòng trọ(\s|$)/.test(category)) {
    if (category === "phòng trọ" && APARTMENT_TITLE_PATTERN.test(title)) {
      return ROOM_CATEGORY.SERVICE_APARTMENT;
    }
    return ROOM_CATEGORY.LODGING;
  }
  if (["nhà nguyên căn", "house"].includes(category)) return "house";
  if (APARTMENT_TITLE_PATTERN.test(title)) return ROOM_CATEGORY.SERVICE_APARTMENT;
  return ROOM_CATEGORY.LODGING;
};
