/*
 * Read-only by default. Production writes require BOTH --apply and
 * --approved-demo-mapping, plus typing APPLY in the terminal.
 * MONGO_URI is requested with terminal echo disabled and never persisted.
 */
const fs = require("node:fs");
const path = require("node:path");
const readline = require("node:readline");
const mongoose = require("mongoose");

const repoRoot = path.resolve(__dirname, "../..");
const mapFile = path.join(__dirname, "room-image-mapping.demo.json");
const privateDir = path.join(__dirname, "..", ".room-image-private");
const mapping = JSON.parse(fs.readFileSync(mapFile, "utf8"));

function fail(message) {
  throw new Error(message);
}

function hiddenInput(prompt) {
  if (!process.stdin.isTTY || typeof process.stdin.setRawMode !== "function") {
    return Promise.reject(new Error("Run this command in an interactive Terminal so MONGO_URI can be entered without echo."));
  }
  const input = process.stdin;
  const wasRaw = input.isRaw;
  input.setRawMode(true);
  input.resume();
  input.setEncoding("utf8");
  process.stdout.write(prompt);
  return new Promise((resolve, reject) => {
    let value = "";
    const finish = (error) => {
      input.removeListener("data", onData);
      input.setRawMode(Boolean(wasRaw));
      process.stdout.write("\n");
      if (error) reject(error);
      else resolve(value.trim());
    };
    const onData = (chunk) => {
      for (const char of chunk) {
        if (char === "\u0003") return finish(new Error("Cancelled."));
        if (char === "\r" || char === "\n") return finish();
        if (char === "\u007f" || char === "\b") value = value.slice(0, -1);
        else value += char;
      }
    };
    input.on("data", onData);
  });
}

function parseTarget(uri) {
  const parsed = new URL(uri);
  return {
    host: parsed.hostname,
    database: decodeURIComponent(parsed.pathname.replace(/^\//, "").split("/", 1)[0] || "(default database)"),
  };
}

function validateMapping() {
  if (mapping.count !== 300 || mapping.rooms.length !== 300) fail("Mapping must contain exactly 300 demo rooms.");
  const ids = new Set(mapping.rooms.map((room) => room.roomId));
  const groups = new Set(mapping.rooms.map((room) => room.groupId));
  if (ids.size !== 300 || groups.size !== 300) fail("Mapping room IDs and group IDs must be one-to-one.");
  for (const room of mapping.rooms) {
    if (room.images.length !== 4 || room.images[0] !== `/images/rooms/room-${String(room.groupId).padStart(3, "0")}/01.webp`) {
      fail(`Invalid image list for demo room ${room.roomId}.`);
    }
    for (const url of room.images) {
      const diskPath = path.join(repoRoot, "client/public", url.replace(/^\//, ""));
      if (!fs.existsSync(diskPath)) fail(`Missing static asset: ${url}`);
    }
  }
  return ids;
}

async function main() {
  const args = process.argv.slice(2);
  const mode = args.includes("--inspect") ? "inspect" : args.includes("--dry-run") ? "dry-run" : args.includes("--apply") ? "apply" : args.includes("--rollback") ? "rollback" : "inspect";
  const backupArg = args[args.indexOf("--rollback") + 1];
  if (mode === "rollback" && (!backupArg || backupArg.startsWith("--"))) fail("Pass the backup JSON path after --rollback.");
  if (mode === "apply" && !args.includes("--approved-demo-mapping")) {
    fail("Production apply is gated. First confirm the demo mapping in chat, then pass --approved-demo-mapping.");
  }
  const fixtureIds = validateMapping();
  if (args.includes("--validate")) {
    console.log(`Static validation passed: ${mapping.rooms.length} unique room IDs, ${mapping.rooms.reduce((n, room) => n + room.images.length, 0)} existing image URLs.`);
    return;
  }
  const uri = await hiddenInput("MONGO_URI (hidden input): ");
  if (!/^mongodb(?:\+srv)?:\/\//i.test(uri)) fail("MONGO_URI must use mongodb:// or mongodb+srv://.");
  let target;
  try {
    target = parseTarget(uri);
  } catch {
    fail("MONGO_URI is invalid; its value was not displayed.");
  }
  try {
    try {
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000 });
    } catch (error) {
      fail(`MongoDB connection failed (${error.code || error.name || "unknown error"}); MONGO_URI was not displayed.`);
    }
    const collection = mongoose.connection.db.collection("rooms");
    const docs = await collection.find({}, {
      projection: { _id: 1, title: 1, roomNumber: 1, code: 1, blockId: 1, buildingId: 1, image: 1, images: 1 },
    }).toArray();
    const liveIds = new Set(docs.map((doc) => String(doc._id)));
    const overlap = [...fixtureIds].filter((id) => liveIds.has(id)).length;
    const exactSetMatch = docs.length === 300 && liveIds.size === 300 && overlap === 300;
    console.log(`Target: ${target.host}/${target.database}`);
    console.log(`Live rooms: ${docs.length}; demo fixture rooms: 300; matching fixture IDs: ${overlap}; exact ID set: ${exactSetMatch}`);
    console.log(`Collection: rooms; schema fields: image, images; mode: ${mode}`);

    if (mode === "inspect") {
      const inventory = docs.map(({ _id, title, roomNumber, code, blockId, buildingId, image, images }) => ({
        _id: String(_id), title, roomNumber, code,
        blockId: blockId ? String(blockId) : null,
        buildingId: buildingId ? String(buildingId) : null,
        image: image ?? null,
        images: Array.isArray(images) ? images : [],
      }));
      fs.mkdirSync(privateDir, { recursive: true });
      const inventoryPath = path.join(privateDir, "live-room-inventory.json");
      fs.writeFileSync(inventoryPath, `${JSON.stringify({ target, count: docs.length, exactDemoFixtureIds: exactSetMatch, rooms: inventory }, null, 2)}\n`, { mode: 0o600 });
      console.log(`Sanitized inventory saved locally (ignored by Git): ${inventoryPath}`);
      console.log(`Mapping basis: ${mapping.mappingMethod}`);
      return;
    }

    if (mode === "dry-run") {
      if (!exactSetMatch) fail("Live room IDs/count do not exactly match the demo fixture; refusing migration.");
      console.log("Dry run passed: 300 existing documents resolve one-to-one by _id; no writes performed.");
      return;
    }

    if (mode === "rollback") {
      const backupPath = path.resolve(backupArg);
      const backup = JSON.parse(fs.readFileSync(backupPath, "utf8"));
      if (backup.collection !== "rooms" || !Array.isArray(backup.entries)) fail("Invalid rollback backup.");
      if (backup.target?.host !== target.host || backup.target?.database !== target.database) {
        fail("Rollback target does not match the MongoDB host and database recorded in the backup.");
      }
      let restored = 0;
      let skipped = 0;
      for (const entry of backup.entries) {
        const current = await collection.findOne({ _id: new mongoose.Types.ObjectId(entry._id) }, { projection: { image: 1, images: 1 } });
        if (!current || JSON.stringify(current.image ?? null) !== JSON.stringify(entry.after.image ?? null) || JSON.stringify(current.images ?? null) !== JSON.stringify(entry.after.images ?? null)) {
          skipped += 1;
          continue;
        }
        const update = { $set: {}, $unset: {} };
        for (const key of ["image", "images"]) {
          if (Object.prototype.hasOwnProperty.call(entry.before, key)) update.$set[key] = entry.before[key];
          else update.$unset[key] = "";
        }
        if (!Object.keys(update.$set).length) delete update.$set;
        if (!Object.keys(update.$unset).length) delete update.$unset;
        await collection.updateOne({ _id: new mongoose.Types.ObjectId(entry._id) }, update);
        restored += 1;
      }
      console.log(`Rollback complete: restored ${restored}; skipped ${skipped} documents whose images changed after migration.`);
      return;
    }

    if (!exactSetMatch) fail("Live room IDs/count do not exactly match the demo fixture; refusing migration.");

    const confirmed = await hiddenInput("Type APPLY to update the 300 verified demo documents (hidden): ");
    if (confirmed !== "APPLY") fail("Confirmation did not match; no changes made.");
    fs.mkdirSync(path.join(privateDir, "backups"), { recursive: true });
    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
    const backupPath = path.join(privateDir, "backups", `room-image-fields-${timestamp}.json`);
    const byId = new Map(docs.map((doc) => [String(doc._id), doc]));
    const entries = mapping.rooms.map((room) => {
      const doc = byId.get(room.roomId);
      const before = {};
      if (Object.prototype.hasOwnProperty.call(doc, "image")) before.image = doc.image;
      if (Object.prototype.hasOwnProperty.call(doc, "images")) before.images = doc.images;
      return { _id: room.roomId, before, after: { image: room.images[0], images: room.images } };
    });
    const backup = { createdAt: new Date().toISOString(), target, collection: "rooms", count: entries.length, entries };
    fs.writeFileSync(backupPath, `${JSON.stringify(backup, null, 2)}\n`, { mode: 0o600 });
    const operations = entries.map((entry) => ({
      updateOne: {
        filter: { _id: new mongoose.Types.ObjectId(entry._id) },
        update: { $set: entry.after },
      },
    }));
    try {
      const result = await collection.bulkWrite(operations, { ordered: true });
      console.log(`Applied: matched ${result.matchedCount}, modified ${result.modifiedCount}; backup: ${backupPath}`);
    } catch (error) {
      console.error(`Bulk write stopped. Field backup retained at ${backupPath}. Error code: ${error.code || "unknown"}`);
      throw new Error("Migration may be partial; use the retained backup with --rollback after verifying current fields.");
    }
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((error) => {
  console.error(error.message || "Room image migration failed.");
  process.exitCode = 1;
});
