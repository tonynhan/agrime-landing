jest.mock("axios");
const axios = require("axios");
const request = require("supertest");

process.env.LUCKY_DRAW_API_URL = "http://backend.test";
const app = require("../app");

const validBody = {
  phone: "+85512300001", name: "Test", province: "P", district: "D", precinct: "W",
  code: "T1-OK-0100", emoney: "0123456789", storeName: "Shop", recaptcha: "tok",
};

beforeEach(() => {
  axios.post.mockReset();
  axios.post.mockResolvedValue({ data: { statusCode: 0, isError: false } });
});

describe("số ví giữ dạng chuỗi", () => {
  test("giữ nguyên số 0 đầu, không parseFloat", async () => {
    await request(app).post("/lucky-draw/scan").send(validBody).expect(200);
    const sent = axios.post.mock.calls[0][1];
    expect(sent.emoney).toBe("0123456789");
    expect(typeof sent.emoney).toBe("string");
  });

  test("cho phép tiền tố +", async () => {
    await request(app).post("/lucky-draw/scan").send({ ...validBody, emoney: "+85512300001" }).expect(200);
    expect(axios.post.mock.calls[0][1].emoney).toBe("+85512300001");
  });

  test.each(["abc", "12.5", "1e5", "", "  ", "12 34", "-5", "1234567890123456", 1500, null])(
    "từ chối %p và không gọi backend", async (emoney) => {
      const res = await request(app).post("/lucky-draw/scan").send({ ...validBody, emoney }).expect(400);
      expect(res.body.code).toBe("VALIDATION");
      expect(axios.post).not.toHaveBeenCalled();
    });
});

describe("chuyển IP thật sang backend", () => {
  const hdr = () => axios.post.mock.calls[0][2].headers;

  test("qua proxy tin cậy: dùng IP client trong X-Forwarded-For", async () => {
    await request(app).post("/lucky-draw/scan").set("X-Forwarded-For", "203.0.113.7").send(validBody);
    expect(hdr()["X-Forwarded-For"]).toBe("203.0.113.7");
    expect(hdr()["X-Real-IP"]).toBe("203.0.113.7");
  });

  test("client giả thêm IP phía trước: chỉ lấy IP do proxy tin cậy ghi (hop cuối)", async () => {
    await request(app).post("/lucky-draw/scan").set("X-Forwarded-For", "1.2.3.4, 203.0.113.7").send(validBody);
    expect(hdr()["X-Forwarded-For"]).toBe("203.0.113.7");
  });

  test("confirm-otp và resend-otp cũng chuyển IP", async () => {
    await request(app).post("/lucky-draw/confirm-otp").set("X-Forwarded-For", "203.0.113.9").send({ phone: "1", otp: "123456" });
    await request(app).post("/lucky-draw/resend-otp").set("X-Forwarded-For", "203.0.113.9").send({ phone: "1" });
    expect(axios.post.mock.calls[0][2].headers["X-Forwarded-For"]).toBe("203.0.113.9");
    expect(axios.post.mock.calls[1][2].headers["X-Forwarded-For"]).toBe("203.0.113.9");
  });

  test("TRUST_PROXY_HOPS=0: bỏ qua header giả, dùng IP socket", () => {
    jest.resetModules();
    process.env.TRUST_PROXY_HOPS = "0";
    const app0 = require("../app");
    expect(app0.get("trust proxy")).toBe(0);
    delete process.env.TRUST_PROXY_HOPS;
  });

  test("forwardHeaders không có IP thì không gửi header IP", () => {
    const { forwardHeaders } = require("../services/apiService");
    expect(forwardHeaders(undefined)).toEqual({ "Content-Type": "application/json" });
  });
});
