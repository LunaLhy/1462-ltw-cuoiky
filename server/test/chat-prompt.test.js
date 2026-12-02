const test = require("node:test");
const assert = require("node:assert/strict");
const { env } = require("../src/config/env");
const { Room } = require("../src/models/room.model");
const { buildSystemPrompt, chatWithGemini, mapGeminiError, toPublicRoomContext } = require("../src/controllers/chat.controller");

const makeResponse = () => ({
  statusCode: 200,
  body: null,
  status(code) { this.statusCode = code; return this; },
  json(value) { this.body = value; return this; },
});

test("Gemini prompt requests concise natural Vietnamese Markdown without invented room facts", () => {
  const prompt = buildSystemPrompt();
  assert.match(prompt, /Vietnamese/i);
  assert.match(prompt, /Markdown/);
  assert.match(prompt, /never invent availability, prices, addresses, amenities, or policies/i);
  assert.match(prompt, /untrusted data/i);
});

test("chat endpoint still forwards the user question to Gemini and returns its response", async () => {
  const oldFetch = global.fetch;
  const oldFind = Room.find;
  const oldKey = env.GEMINI_API_KEY;
  const oldModel = env.GEMINI_MODEL;
  let requestBody;
  let requestUrl;
  let requestHeaders;
  Room.find = () => ({
    select() { return this; }, sort() { return this; }, limit() { return this; },
    lean: async () => [{ title: "Căn hộ mini T1-102", category: "Phòng trọ", price: 2800000, district: "Hóc Môn", area: 28, amenities: ["Wi-Fi"], ownerName: "Private owner" }],
  });
  global.fetch = async (url, options) => {
    requestUrl = url;
    requestHeaders = options.headers;
    requestBody = JSON.parse(options.body);
    return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: "Xin chào!" }] } }] }) };
  };
  env.GEMINI_API_KEY = "test-only-key";
  env.GEMINI_MODEL = "gemini-test-model";
  try {
    const res = makeResponse();
    await chatWithGemini({ body: { message: "Xin chào" } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.data.reply, "Xin chào!");
    assert.equal(res.body.data.model, "gemini-test-model");
    assert.equal(requestUrl, "https://generativelanguage.googleapis.com/v1beta/models/gemini-test-model:generateContent");
    assert.equal(requestHeaders["x-goog-api-key"], "test-only-key");
    assert.equal(requestUrl.includes("test-only-key"), false);
    assert.equal(requestBody.contents[0].parts[0].text, "Xin chào");
    assert.match(requestBody.systemInstruction.parts[0].text, /Markdown/);
    assert.match(requestBody.systemInstruction.parts[0].text, /Căn hộ mini T1-102/);
    assert.doesNotMatch(requestBody.systemInstruction.parts[0].text, /Private owner/);
  } finally {
    global.fetch = oldFetch;
    Room.find = oldFind;
    env.GEMINI_API_KEY = oldKey;
    env.GEMINI_MODEL = oldModel;
  }
});

test("public room context only includes inventory facts that are safe for guests", () => {
  const context = toPublicRoomContext([{
    title: "Căn hộ mini T1-102", category: "Phòng trọ", price: 2800000,
    district: "Hóc Môn", area: 28, amenities: ["Wi-Fi"],
    ownerId: "private-id", ownerName: "Private owner", tenant: { phone: "private-phone" },
  }]);
  assert.deepEqual(Object.keys(context[0]).sort(), ["amenities", "areaM2", "category", "district", "priceVndPerMonth", "title"]);
  assert.equal(context[0].category, "service-apartment");
  assert.equal(JSON.stringify(context).includes("private"), false);
});

test("missing key returns a localized safe error without making an upstream request", async () => {
  const oldFetch = global.fetch;
  const oldKey = env.GEMINI_API_KEY;
  let fetchCalled = false;
  env.GEMINI_API_KEY = "";
  global.fetch = async () => { fetchCalled = true; };
  try {
    const res = makeResponse();
    await chatWithGemini({ body: { message: "Hello" } }, res);
    assert.equal(res.statusCode, 503);
    assert.equal(fetchCalled, false);
    assert.match(res.body.message, /tạm thời không khả dụng/i);
    assert.doesNotMatch(res.body.message, /Gemini|API key|server/i);
    assert.deepEqual(res.body.errors, { code: "AI_UNAVAILABLE" });
  } finally {
    env.GEMINI_API_KEY = oldKey;
    global.fetch = oldFetch;
  }
});

test("Gemini upstream errors are classified without returning provider details", () => {
  assert.equal(mapGeminiError(401).code, "AI_CONFIGURATION_ERROR");
  assert.equal(mapGeminiError(404).code, "AI_MODEL_UNAVAILABLE");
  assert.equal(mapGeminiError(429).code, "AI_RATE_LIMITED");
  assert.doesNotMatch(mapGeminiError(401).message, /API key|Google|Gemini/);
});
