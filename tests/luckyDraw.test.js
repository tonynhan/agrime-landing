jest.mock("axios");
const request = require("supertest");

const ENV_KEYS = ["TRUST_PROXY", "TRUST_PROXY_HOPS", "LUCKY_DRAW_API_URL"];
let saved;
let axios;

// Nạp lại app với env mong muốn (mỗi test một bản app/axios mock mới)
function loadApp(env = {}) {
  jest.resetModules();
  jest.doMock("axios");
  for (const k of ENV_KEYS) delete process.env[k];
  Object.assign(process.env, { LUCKY_DRAW_API_URL: "http://backend.test" }, env);
  axios = require("axios");
  axios.post.mockResolvedValue({ data: { statusCode: 0, isError: false } });
  return require("../app");
}

const validBody = {
  phone: "+85512300001", name: "Test", province: "P", district: "D", precinct: "W",
  code: "T1-OK-0100", emoney: "0123456789", storeName: "Shop", recaptcha: "tok",
  agreeTerms: true, termsVersion: "a".repeat(64), rewardChannel: "EWALLET",
};

beforeEach(() => { saved = {}; for (const k of ENV_KEYS) saved[k] = process.env[k]; });
afterEach(() => {
  for (const k of ENV_KEYS) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; }
});

describe("số ví giữ dạng chuỗi và chuẩn hoá", () => {
  let app;
  beforeEach(() => { app = loadApp(); });

  test("giữ nguyên số 0 đầu, không parseFloat", async () => {
    await request(app).post("/lucky-draw/scan").send(validBody).expect(200);
    const sent = axios.post.mock.calls[0][1];
    expect(sent.emoney).toBe("0123456789");
    expect(typeof sent.emoney).toBe("string");
  });

  test.each([["+855 12 300 001", "+85512300001"], ["012.300-001", "012300001"], [" 012 300 001 ", "012300001"]])(
    "chuẩn hoá %p -> %p", async (input, expected) => {
      await request(app).post("/lucky-draw/scan").send({ ...validBody, emoney: input }).expect(200);
      expect(axios.post.mock.calls[0][1].emoney).toBe(expected);
    });

  test.each(["abc", "1e5000000", "", "  ", "-5", "1234567", "123456789012345", "++85512300001", 1500, null])(
    "từ chối %p và không gọi backend", async (emoney) => {
      const res = await request(app).post("/lucky-draw/scan").send({ ...validBody, emoney }).expect(400);
      expect(res.body.code).toBe("VALIDATION");
      expect(axios.post).not.toHaveBeenCalled();
    });
});

describe("cấu hình trust proxy", () => {
  const { resolveTrustProxy } = require("../app");
  test("mặc định loopback", () => expect(resolveTrustProxy({})).toBe("loopback"));
  test("rỗng -> loopback", () => expect(resolveTrustProxy({ TRUST_PROXY: "" })).toBe("loopback"));
  test("số hop", () => expect(resolveTrustProxy({ TRUST_PROXY_HOPS: "2" })).toBe(2));
  test("TRUST_PROXY ưu tiên hơn HOPS", () => expect(resolveTrustProxy({ TRUST_PROXY: "1", TRUST_PROXY_HOPS: "3" })).toBe(1));
  test("danh sách IP", () => expect(resolveTrustProxy({ TRUST_PROXY: "10.0.0.1, 10.0.0.0/8" })).toEqual(["10.0.0.1", "10.0.0.0/8"]));
  test("'true' không được tin vô điều kiện", () => expect(resolveTrustProxy({ TRUST_PROXY: "true" })).toBe("loopback"));
});

describe("chuyển IP thật sang backend", () => {
  const hdr = () => axios.post.mock.calls[0][2].headers;

  test("proxy loopback tin cậy (mặc định): lấy IP client từ X-Forwarded-For", async () => {
    const app = loadApp();
    await request(app).post("/lucky-draw/scan").set("X-Forwarded-For", "203.0.113.7").send(validBody);
    expect(hdr()["X-Forwarded-For"]).toBe("203.0.113.7");
    expect(hdr()["X-Real-IP"]).toBe("203.0.113.7");
  });

  test("client giả thêm IP phía trước: chỉ lấy IP do proxy tin cậy ghi", async () => {
    const app = loadApp();
    await request(app).post("/lucky-draw/scan").set("X-Forwarded-For", "1.2.3.4, 203.0.113.7").send(validBody);
    expect(hdr()["X-Forwarded-For"]).toBe("203.0.113.7");
  });

  test("không có proxy tin cậy (TRUST_PROXY_HOPS=0): XFF giả bị bỏ qua, dùng IP socket", async () => {
    const app = loadApp({ TRUST_PROXY_HOPS: "0" });
    await request(app).post("/lucky-draw/scan").set("X-Forwarded-For", "6.6.6.6").send(validBody);
    expect(hdr()["X-Forwarded-For"]).not.toBe("6.6.6.6");
    expect(hdr()["X-Forwarded-For"]).toMatch(/^(127\.0\.0\.1|::1|::ffff:127\.0\.0\.1)$/);
  });

  test("proxy không thuộc danh sách tin cậy: XFF giả bị bỏ qua", async () => {
    const app = loadApp({ TRUST_PROXY: "10.9.9.9" });
    await request(app).post("/lucky-draw/scan").set("X-Forwarded-For", "6.6.6.6").send(validBody);
    expect(hdr()["X-Forwarded-For"]).not.toBe("6.6.6.6");
  });

  test("giá trị không phải IP: không gửi header", async () => {
    const app = loadApp();
    await request(app).post("/lucky-draw/scan").set("X-Forwarded-For", "not-an-ip").send(validBody);
    expect(hdr()["X-Forwarded-For"]).toBeUndefined();
    expect(hdr()["X-Real-IP"]).toBeUndefined();
  });

  test("confirm-otp và resend-otp cũng chuyển IP", async () => {
    const app = loadApp();
    await request(app).post("/lucky-draw/confirm-otp").set("X-Forwarded-For", "203.0.113.9").send({ phone: "1", otp: "123456" });
    await request(app).post("/lucky-draw/resend-otp").set("X-Forwarded-For", "203.0.113.9").send({ phone: "1" });
    expect(axios.post.mock.calls[0][2].headers["X-Forwarded-For"]).toBe("203.0.113.9");
    expect(axios.post.mock.calls[1][2].headers["X-Forwarded-For"]).toBe("203.0.113.9");
  });

  test("forwardHeaders chỉ nhận IP hợp lệ", () => {
    loadApp();
    const { forwardHeaders } = require("../services/apiService");
    expect(forwardHeaders(undefined)).toEqual({ "Content-Type": "application/json" });
    expect(forwardHeaders("evil, 1.1.1.1")["X-Forwarded-For"]).toBeUndefined();
    expect(forwardHeaders("2001:db8::1")["X-Real-IP"]).toBe("2001:db8::1");
  });
});
