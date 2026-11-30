const { Room } = require("../models/room.model");
const { RentalHistory } = require("../models/rentalHistory.model");
const { sendSuccess, sendError } = require("../utils/response");
const cloudinary = require("../config/cloudinary");
const mongoose = require("mongoose");
const { MotelBlock } = require("../models/motelBlock.model");
const { applyDemoRoomImages } = require("../utils/demoRoomImages");
const { normalizeRoomCategory, roomCategoryMongoFilter } = require("../utils/roomCategory");

const isNonNegativeNumber = (value) => (typeof value === "number" || (typeof value === "string" && value.trim() !== "")) && Number.isFinite(Number(value)) && Number(value) >= 0;
const sanitizeRoomForPublic = (room, req) => {
  const result = applyDemoRoomImages(room);
  result.categoryGroup = normalizeRoomCategory(result);
  if (req.user?.role === "admin" || (req.user?.role === "landlord" && room.ownerId?.toString() === req.user._id.toString())) return result;
  delete result.tenant;
  delete result.ownerId;
  delete result.currentElectricity;
  delete result.currentWater;
  return result;
};

const canManageRoom = (user, room) => {
  if (!user) return false;
  if (user.role === "admin") return true;
  return room.ownerId && room.ownerId.toString() === user._id.toString();
};

const getRooms = async (req, res) => {
  try {
    const {
      search,
      category,
      minPrice,
      maxPrice,
      minArea,
      maxArea,
      district,
      ownerId,
      blockId,
      status,
      amenities,
      page,
      limit,
    } = req.query;
    const query = { status: { $ne: "deleted" } }; // Exclude deleted rooms

    if (req.user?.role === "landlord") {
      query.ownerId = req.user._id;
    } else if (req.user?.role === "admin") {
      if (ownerId) query.ownerId = ownerId;
    } else {
      // Public and tenant listings must never expose occupied/hidden rooms through query params.
      query.status = "available";
    }
    if (["landlord", "admin"].includes(req.user?.role) && status && status !== "all") query.status = status;

    if (search) {
      query.$or = [
        { title: { $regex: search, $options: "i" } },
        { district: { $regex: search, $options: "i" } },
        { roomNumber: { $regex: search, $options: "i" } },
      ];
    }
    if (category && category !== "all") {
      const categoryFilter = roomCategoryMongoFilter(category);
      if (categoryFilter) query.$and = [...(query.$and || []), categoryFilter];
      else query.category = category;
    }
    if (district) query.district = { $regex: district, $options: "i" };
    if (blockId && blockId !== "all") query.blockId = blockId;

    if ((minPrice !== undefined && minPrice !== "") || (maxPrice !== undefined && maxPrice !== "")) {
      if ((minPrice !== undefined && minPrice !== "" && !isNonNegativeNumber(minPrice)) || (maxPrice !== undefined && maxPrice !== "" && !isNonNegativeNumber(maxPrice))) {
        return sendError(res, "Khoảng giá không hợp lệ", null, 400);
      }
      query.price = {};
      if (minPrice !== undefined && minPrice !== "") query.price.$gte = Number(minPrice);
      if (maxPrice !== undefined && maxPrice !== "") query.price.$lte = Number(maxPrice);
    }

    if ((minArea !== undefined && minArea !== "") || (maxArea !== undefined && maxArea !== "")) {
      if ((minArea !== undefined && minArea !== "" && !isNonNegativeNumber(minArea)) || (maxArea !== undefined && maxArea !== "" && !isNonNegativeNumber(maxArea))) {
        return sendError(res, "Khoảng diện tích không hợp lệ", null, 400);
      }
      query.area = {};
      if (minArea !== undefined && minArea !== "") query.area.$gte = Number(minArea);
      if (maxArea !== undefined && maxArea !== "") query.area.$lte = Number(maxArea);
    }

    if (amenities) {
      const amenitiesArr = Array.isArray(amenities)
        ? amenities
        : amenities.split(",").map((a) => a.trim()).filter(Boolean);
      if (amenitiesArr.length > 0) {
        query.amenities = { $in: amenitiesArr };
      }
    }

    if (page && limit) {
      if (!Number.isInteger(Number(page)) || !Number.isInteger(Number(limit)) || Number(page) < 1 || Number(limit) < 1) {
        return sendError(res, "Phân trang không hợp lệ", null, 400);
      }
      const pageNum = Number(page);
      const limitNum = Math.min(100, Number(limit));
      const skip = (pageNum - 1) * limitNum;

      const [rooms, total] = await Promise.all([
        Room.find(query)
          .populate("blockId", "name address")
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limitNum),
        Room.countDocuments(query),
      ]);

      return sendSuccess(res, "Rooms fetched successfully", {
          rooms: rooms.map((room) => sanitizeRoomForPublic(room, req)),
        pagination: {
          page: pageNum,
          limit: limitNum,
          total,
          totalPages: Math.ceil(total / limitNum) || 1,
        },
      });
    }

    const rooms = await Room.find(query).populate("blockId", "name address").sort({ createdAt: -1 });
    return sendSuccess(res, "Rooms fetched successfully", { rooms: rooms.map((room) => sanitizeRoomForPublic(room, req)) });
  } catch (error) {
    console.error("Get rooms error:", error);
    return sendError(res, "Server error while fetching rooms", null, 500);
  }
};

const getRoomById = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return sendError(res, "Invalid room id", null, 400);
    }

    const room = await Room.findById(req.params.id);
    if (!room || room.status === "deleted") {
      return sendError(res, "Room not found", null, 404);
    }

    const isManager = req.user?.role === "admin" || (req.user?.role === "landlord" && room.ownerId?.toString() === req.user._id.toString());
    if (!isManager && room.status !== "available") return sendError(res, "Room not found", null, 404);

    return sendSuccess(res, "Room fetched successfully", { room: sanitizeRoomForPublic(room, req) });
  } catch (error) {
    console.error("Get room by id error:", error);
    return sendError(res, "Server error while fetching room", null, 500);
  }
};

const createRoom = async (req, res) => {
  try {
    const {
      title,
      category,
      price,
      district,
      description,
      amenities,
      area,
      roomNumber,
      blockId,
      electricityPrice,
      waterPrice,
      serviceFee,
      currentElectricity,
      currentWater,
      status,
      image,
      mainImageIndex,
    } = req.body;

    if (typeof title !== "string" || !title.trim() || price === undefined || typeof district !== "string" || !district.trim()) {
      return sendError(res, "Tên phòng, giá thuê và khu vực là bắt buộc", null, 400);
    }
    const numericFields = { price, area, electricityPrice, waterPrice, serviceFee, currentElectricity, currentWater };
    if (Object.entries(numericFields).some(([key, value]) => value !== undefined && !isNonNegativeNumber(value))) {
      return sendError(res, "Giá, diện tích, đơn giá và chỉ số phải là số không âm hợp lệ", null, 400);
    }
    if (blockId) {
      if (!mongoose.isValidObjectId(blockId)) return sendError(res, "Mã dãy trọ không hợp lệ", null, 400);
      const block = await MotelBlock.findOne({ _id: blockId, ownerId: req.user._id });
      if (!block) return sendError(res, "Dãy trọ không tồn tại hoặc không thuộc quyền quản lý của bạn", null, 403);
    }
    if (status !== undefined && !["available", "maintenance", "hidden"].includes(status)) {
      return sendError(res, "Trạng thái phòng tạo mới không hợp lệ", null, 400);
    }
    let normalizedAmenities = amenities || [];
    if (typeof amenities === "string") {
      try { normalizedAmenities = JSON.parse(amenities); } catch { return sendError(res, "Danh sách tiện ích không hợp lệ", null, 400); }
    }
    if (!Array.isArray(normalizedAmenities)) return sendError(res, "Danh sách tiện ích phải là một mảng", null, 400);

    let imageUrls = [];

    // Upload multiple images to Cloudinary if provided
    if (req.files && req.files.length > 0) {
      console.log(`Uploading ${req.files.length} images to Cloudinary...`);

      try {
        const uploadPromises = req.files.map((file, index) => {
          return new Promise((resolve, reject) => {
            console.log(`Uploading image ${index + 1}: ${file.originalname}, size: ${(file.size / 1024).toFixed(2)}KB`);

            const uploadStream = cloudinary.uploader.upload_stream(
              {
                folder: "rooms",
                resource_type: "image",
              },
              (error, result) => {
                if (error) {
                  console.error(`Upload error for image ${index + 1}:`, error);
                  reject(error);
                } else {
                  console.log(`Successfully uploaded image ${index + 1}: ${result.secure_url}`);
                  resolve(result.secure_url);
                }
              }
            );
            uploadStream.end(file.buffer);
          });
        });

        imageUrls = await Promise.all(uploadPromises);
        console.log(`All ${imageUrls.length} images uploaded successfully`);
      } catch (uploadError) {
        console.error("Cloudinary upload error:", uploadError);
        return sendError(res, "Failed to upload images to Cloudinary", null, 500);
      }
    } else {
      console.log("No images provided in request");
    }

    const room = await Room.create({
      title,
      category: "Phòng trọ",
      price: Number(price),
      district,
      image: imageUrls[Number(mainImageIndex)] || imageUrls[0] || image || "",
      images: imageUrls.length > 0 ? imageUrls : image ? [image] : [],
      description,
      amenities: normalizedAmenities,
      area: area !== undefined ? Number(area) : 25,
      roomNumber: roomNumber || "",
      blockId: blockId || null,
      electricityPrice: electricityPrice !== undefined ? Number(electricityPrice) : 3500,
      waterPrice: waterPrice !== undefined ? Number(waterPrice) : 15000,
      serviceFee: serviceFee !== undefined ? Number(serviceFee) : 100000,
      currentElectricity: currentElectricity !== undefined ? Number(currentElectricity) : 0,
      currentWater: currentWater !== undefined ? Number(currentWater) : 0,
      ownerId: req.user ? req.user._id : undefined,
      ownerName: req.user ? req.user.name : undefined,
      status: status && ["available", "maintenance", "hidden"].includes(status) ? status : "available",
    });

    return sendSuccess(res, "Tạo phòng thành công", { room }, 201);
  } catch (error) {
    console.error("Create room error:", error);
    return sendError(res, "Server error while creating room", null, 500);
  }
};

const updateRoom = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return sendError(res, "Invalid room id", null, 400);
    }

    const room = await Room.findById(req.params.id);
    if (!room || room.status === "deleted") {
      return sendError(res, "Room not found", null, 404);
    }

    if (!canManageRoom(req.user, room)) {
      return sendError(res, "You do not have permission to update this room", null, 403);
    }

    const {
      title,
      category,
      price,
      district,
      description,
      amenities,
      area,
      roomNumber,
      blockId,
      electricityPrice,
      waterPrice,
      serviceFee,
      currentElectricity,
      currentWater,
      status,
      image,
      mainImageIndex,
      mainImage,
      removeImages,
    } = req.body;

    if ([title, category, district].some((value) => value !== undefined && (typeof value !== "string" || !value.trim()))) {
      return sendError(res, "Tên phòng, loại phòng và quận/huyện không được để trống", null, 400);
    }
    const numericFields = { price, area, electricityPrice, waterPrice, serviceFee };
    if (Object.entries(numericFields).some(([key, value]) => value !== undefined && !isNonNegativeNumber(value))) {
      return sendError(res, "Giá, diện tích, đơn giá và chỉ số phải là số không âm hợp lệ", null, 400);
    }
    if (blockId) {
      if (!mongoose.isValidObjectId(blockId)) return sendError(res, "Mã dãy trọ không hợp lệ", null, 400);
      const block = await MotelBlock.findOne({ _id: blockId, ownerId: room.ownerId });
      if (!block) return sendError(res, "Dãy trọ không tồn tại hoặc không thuộc quyền quản lý của bạn", null, 403);
    }
    if (status !== undefined && !["available", "rented", "maintenance", "hidden"].includes(status)) {
      return sendError(res, "Trạng thái phòng không hợp lệ", null, 400);
    }
    if (amenities !== undefined) {
      let normalizedAmenities = amenities;
      if (typeof amenities === "string") {
        try { normalizedAmenities = JSON.parse(amenities); } catch { return sendError(res, "Danh sách tiện ích không hợp lệ", null, 400); }
      }
      if (!Array.isArray(normalizedAmenities)) return sendError(res, "Danh sách tiện ích phải là một mảng", null, 400);
    }
    if (status && status !== room.status) {
      const { Contract } = require("../models/contract.model");
      const activeContract = await Contract.findOne({ roomId: room._id, status: "active" });
      if (activeContract && status !== "rented") {
        return sendError(res, "Không thể đổi trạng thái phòng khi còn hợp đồng hiệu lực", null, 409);
      }
      if (!activeContract && status === "rented") {
        return sendError(res, "Chỉ tạo trạng thái đang thuê thông qua hợp đồng hiệu lực", null, 409);
      }
    }

    const existingImages = [...new Set([room.image, ...(room.images || [])].filter(Boolean))];
    let removeImageList = removeImages || [];
    if (typeof removeImageList === "string") {
      try { removeImageList = JSON.parse(removeImageList); } catch { return sendError(res, "Danh sách ảnh cần xóa không hợp lệ", null, 400); }
    }
    if (!Array.isArray(removeImageList) || removeImageList.some((url) => !existingImages.includes(url))) {
      return sendError(res, "Ảnh cần xóa không thuộc phòng này", null, 400);
    }
    const retainedImages = existingImages.filter((url) => !removeImageList.includes(url));
    if (retainedImages.length + (req.files?.length || 0) > 8) {
      return sendError(res, "Mỗi phòng được lưu tối đa 8 ảnh", null, 400);
    }
    let newImageUrls = [];
    if (req.files?.length) {
      try {
        newImageUrls = await Promise.all(req.files.map((file) => new Promise((resolve, reject) => {
          const stream = cloudinary.uploader.upload_stream({ folder: "rooms", resource_type: "image" }, (error, result) => error ? reject(error) : resolve(result.secure_url));
          stream.end(file.buffer);
        })));
      } catch {
        return sendError(res, "Không tải được ảnh lên bộ lưu trữ", null, 502);
      }
    }
    const allImages = [...retainedImages, ...newImageUrls];
    if (mainImage && !allImages.includes(mainImage)) return sendError(res, "Ảnh đại diện không thuộc danh sách ảnh phòng", null, 400);
    const indexedNewMain = Number.isInteger(Number(mainImageIndex)) ? newImageUrls[Number(mainImageIndex)] : null;
    room.images = allImages;
    room.image = mainImage || indexedNewMain || (retainedImages.includes(room.image) ? room.image : allImages[0] || "");

    if (title) room.title = title;
    if (category) room.category = category;
    if (price !== undefined) room.price = Number(price);
    if (district) room.district = district;
    if (description !== undefined) room.description = description;
    if (area !== undefined) room.area = Number(area);
    if (roomNumber !== undefined) room.roomNumber = roomNumber;
    if (blockId !== undefined) room.blockId = blockId || null;
    if (electricityPrice !== undefined) room.electricityPrice = Number(electricityPrice);
    if (waterPrice !== undefined) room.waterPrice = Number(waterPrice);
    if (serviceFee !== undefined) room.serviceFee = Number(serviceFee);
    // Meter counters are updated only by the validated meter-reading workflow.
    if (status && ["available", "rented", "maintenance", "hidden"].includes(status)) {
      room.status = status;
    }
    if (image && (!req.files || req.files.length === 0)) {
      room.image = image;
      if (!room.images.includes(image)) room.images = [image, ...room.images];
    }
    if (amenities) {
      room.amenities = Array.isArray(amenities) ? amenities : JSON.parse(amenities);
    }

    await room.save();

    return sendSuccess(res, "Room updated successfully", { room });
  } catch (error) {
    console.error("Update room error:", error);
    return sendError(res, "Server error while updating room", null, 500);
  }
};

const deleteRoom = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return sendError(res, "Invalid room id", null, 400);
    }

    const room = await Room.findById(req.params.id);
    if (!room) {
      return sendError(res, "Room not found", null, 404);
    }

    if (!canManageRoom(req.user, room)) {
      return sendError(res, "You do not have permission to delete this room", null, 403);
    }

    if (room.status === "rented") {
      return sendError(res, "Không thể xóa phòng đang thuê; hãy kết thúc hợp đồng trước", null, 409);
    }

    room.status = "deleted";
    await room.save();

    return sendSuccess(res, "Room deleted successfully", { room });
  } catch (error) {
    console.error("Delete room error:", error);
    return sendError(res, "Server error while deleting room", null, 500);
  }
};

const seedRooms = async (req, res) => {
  try {
    const count = await Room.countDocuments();
    if (count > 0) {
      return sendError(res, "Rooms collection is not empty", null, 400);
    }

    const categories = ["KTX", "Phòng trọ", "Chung cư mini", "Nhà nguyên căn"];
    const districts = ["Quận 1", "Quận 3", "Quận 7", "Bình Thạnh", "Gò Vấp", "Thủ Đức"];
    const amenitiesList = ["Wifi", "Máy lạnh", "Tủ lạnh", "Máy giặt", "Chỗ để xe", "Bảo vệ 24/7"];
    const roomsToInsert = [];

    for (let i = 1; i <= 40; i++) {
      const category = categories[i % categories.length];
      const district = districts[i % districts.length];
      const randomAmenities = [...amenitiesList].sort(() => 0.5 - Math.random()).slice(0, 3);

      roomsToInsert.push({
        title: `Phòng ${category} cao cấp ${i} tại ${district}`,
        category,
        price: Math.floor(Math.random() * 3000000) + 1000000,
        district,
        image: `https://picsum.photos/seed/room${i}/800/600`,
        description: `Đây là một ${category} tuyệt vời tại ${district}.`,
        amenities: randomAmenities,
        ownerId: req.user ? req.user._id : undefined,
        ownerName: req.user ? req.user.name : undefined,
        status: "available",
      });
    }

    const insertedRooms = await Room.insertMany(roomsToInsert);
    return sendSuccess(res, "Rooms seeded successfully", { count: insertedRooms.length }, 201);
  } catch (error) {
    console.error("Seed rooms error:", error);
    return sendError(res, "Server error while seeding rooms", null, 500);
  }
};

const getSearchSuggestions = async (req, res) => {
  try {
    const { q } = req.query;

    if (!q || q.length < 2) {
      return sendSuccess(res, "Query too short", { suggestions: [] });
    }

    const searchRegex = new RegExp(q, "i");

    // Get room titles
    const roomTitles = await Room.find({
      status: "available",
      title: searchRegex
    })
      .select("title district")
      .limit(3)
      .lean();

    // Get unique districts
    const districts = await Room.distinct("district", {
      status: "available",
      district: searchRegex
    });

    const suggestions = [];

    // Add room suggestions
    roomTitles.forEach(room => {
      suggestions.push({
        type: "room",
        text: room.title,
        subtitle: room.district,
        icon: "house-door"
      });
    });

    // Add district suggestions
    districts.slice(0, 2).forEach(district => {
      suggestions.push({
        type: "location",
        text: district,
        subtitle: "Khu vực",
        icon: "geo-alt"
      });
    });

    return sendSuccess(res, "Suggestions fetched successfully", {
      suggestions: suggestions.slice(0, 5)
    });
  } catch (error) {
    console.error("Get search suggestions error:", error);
    return sendError(res, "Server error while fetching suggestions", null, 500);
  }
};

// Add tenant to room
const addTenant = async (req, res, next) => {
  // Keep the legacy route compatible while routing the operation through the
  // canonical contract workflow so Room, Contract and RentalHistory stay aligned.
  req.body = {
    ...req.body,
    roomId: req.params.id,
    tenantName: req.body.name,
    tenantId: req.body.userId,
    identityCard: req.body.identityCard || req.body.idCard,
  };
  return require("./contract.controller").createContract(req, res, next);
};

// Remove tenant from room
const removeTenant = async (req, res) => {
  try {
    const room = await Room.findById(req.params.id);
    if (!room || room.status === "deleted") {
      return sendError(res, "Room not found", null, 404);
    }

    if (!canManageRoom(req.user, room)) {
      return sendError(res, "You do not have permission to manage this room", null, 403);
    }

    const activeContract = await require("../models/contract.model").Contract.findOne({ roomId: room._id, status: "active" });
    if (activeContract) return sendError(res, "Kết thúc hợp đồng qua chức năng quản lý hợp đồng trước khi trả phòng", null, 409);

    // Update rental history to completed
    await RentalHistory.findOneAndUpdate(
      {
        roomId: room._id,
        status: "active",
      },
      {
        status: "completed",
        actualEndDate: new Date(),
      }
    );

    room.tenant = undefined;
    room.status = "available";

    await room.save();

    return sendSuccess(res, "Tenant removed successfully", { room });
  } catch (error) {
    console.error("Remove tenant error:", error);
    return sendError(res, "Server error while removing tenant", null, 500);
  }
};

module.exports = {
  getRooms,
  getRoomById,
  createRoom,
  updateRoom,
  deleteRoom,
  seedRooms,
  getSearchSuggestions,
  addTenant,
  removeTenant
};
