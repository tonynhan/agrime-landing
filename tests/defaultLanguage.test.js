// A-8: khách chưa chọn ngôn ngữ => tiếng Khmer; thiếu bản dịch => ngôn ngữ khách -> EN -> KM.
jest.mock("axios");
const fs = require("fs");
const path = require("path");
const request = require("supertest");

let axios;
function load() {
  jest.resetModules();
  jest.doMock("axios");
  process.env.LUCKY_DRAW_API_URL = "http://backend.test";
  axios = require("axios");
  axios.get.mockImplementation(async (url) => (url.endsWith("/lucky-draw/active") ? { data: { data: { image: null, fields: [] } } } : { data: { data: { result: [] } } }));
  return require("../app");
}
const activeCall = () => axios.get.mock.calls.find(([url]) => url.endsWith("/lucky-draw/active"));
const read = (p) => fs.readFileSync(path.join(__dirname, "..", p), "utf8");

describe("landing dự thưởng", () => {
  test("không có ?lang => gọi backend lang=km", async () => {
    await request(load()).get("/lucky-draw").expect(200);
    expect(activeCall()[1]).toEqual({ params: { lang: "km" } });
  });

  test("?lang không hợp lệ => km; ngôn ngữ đã chọn được giữ", async () => {
    await request(load()).get("/lucky-draw?lang=fr").expect(200);
    expect(activeCall()[1]).toEqual({ params: { lang: "km" } });
    for (const l of ["vi", "en", "lo"]) {
      await request(load()).get(`/lucky-draw?lang=${l}`).expect(200);
      expect(activeCall()[1]).toEqual({ params: { lang: l } });
    }
  });

  test("pageLang và apiService mặc định km", async () => {
    const { pageLang } = require("../controllers/pageController");
    expect(pageLang(undefined)).toBe("km");
    expect(pageLang("kh")).toBe("km");
    load();
    const api = require("../services/apiService");
    await api.getLuckyDrawActive();
    expect(activeCall()[1]).toEqual({ params: { lang: "km" } });
  });

  test("script trang: localStorage chưa có => 'kh', thông báo lỗi dự phòng EN -> KM", () => {
    const html = read("views/pages/lucky-draw.ejs");
    expect(html).not.toMatch(/selectedLanguage'\) \|\| '(vi|en)'/);
    expect(html.match(/selectedLanguage'\) \|\| 'kh'/g)).toHaveLength(3);
    expect(html).toContain("for (const l of [lang, 'en', 'kh'])");
  });
});

describe("trang chi tiết sản phẩm", () => {
  test("không có ?lang => nội dung tiếng Khmer", async () => {
    const products = require("../public/assets/js/fakeDataDeails");
    const kh = products.kh.find((p) => p.id === 1);
    const vi = products.vi.find((p) => p.id === 1);
    const html = (await request(load()).get("/product/1").expect(200)).text;
    expect(html).toContain(kh.nutrients[0].name);
    expect(html).not.toContain(vi.nutrients[0].name);
  });
});

describe("mainTranslation (client)", () => {
  // Nạp module ES trong môi trường thử: bỏ import, gỡ export, chèn bảng dịch giả.
  const loadTranslate = (translations) => {
    const src = read("public/assets/js/mainTranslation.js")
      .replace(/^import .*$/m, "")
      .replace(/^export \{[^}]*\};?\s*$/m, "")
      .replace(/^export /gm, "");
    const fn = new Function("translations", "document", "localStorage", "window", `${src}\nreturn { translate, DEFAULT_LANGUAGE };`);
    return fn(translations, { addEventListener() {}, querySelectorAll: () => [] }, {}, {});
  };

  test("mặc định 'kh' khi chưa chọn", () => {
    expect(loadTranslate({}).DEFAULT_LANGUAGE).toBe("kh");
    expect(read("public/assets/js/mainTranslation.js")).toContain('localStorage.getItem("selectedLanguage") || DEFAULT_LANGUAGE');
    expect(read("static-html/src/assets/js/mainTranslation.js")).toContain('localStorage.getItem("selectedLanguage") || "kh"');
  });

  test("thiếu bản dịch: ngôn ngữ khách -> EN -> KM", () => {
    const { translate } = loadTranslate({ vi: { a: "vi-a" }, en: { a: "en-a", b: "en-b" }, kh: { a: "kh-a", b: "kh-b", c: "kh-c" } });
    expect(translate("vi", "a")).toBe("vi-a");
    expect(translate("vi", "b")).toBe("en-b");
    expect(translate("lo", "c")).toBe("kh-c");
    expect(translate("vi", "zzz")).toBeUndefined();
  });
});
