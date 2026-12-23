// A-8 (QC vòng 2): /areas gửi lang=km; ?lang=km chuẩn hoá thành kh; dự phòng EN -> KH (contact, static-html); <title> lucky-draw theo bản dịch.
jest.mock("axios");
const fs = require("fs");
const path = require("path");
const request = require("supertest");

const read = (p) => fs.readFileSync(path.join(__dirname, "..", p), "utf8");
let axios;
function load() {
  jest.resetModules();
  jest.doMock("axios");
  process.env.LUCKY_DRAW_API_URL = "http://backend.test";
  axios = require("axios");
  axios.get.mockImplementation(async (url) => (url.endsWith("/lucky-draw/active") ? { data: { data: { image: null, fields: [] } } } : { data: { data: { result: [] } } }));
  return require("../app");
}

// Nạp script ES của trình duyệt trong môi trường thử: bỏ import, gỡ export, chèn bảng dịch/DOM giả.
function loadClient(file, translations, storage = {}) {
  const src = read(file)
    .replace(/^import .*$/m, "")
    .replace(/^export \{[^}]*\};?\s*$/m, "")
    .replace(/^export /gm, "");
  const listeners = {};
  const doc = { addEventListener: (e, f) => (listeners[e] = f), querySelectorAll: () => [], querySelector: () => null, getElementById: () => null, dispatchEvent() {} };
  const ls = { getItem: (k) => (k in storage ? storage[k] : null), setItem: (k, v) => (storage[k] = String(v)) };
  const names = ["translate", "normalizeLanguage", "DEFAULT_LANGUAGE", "changeLanguage"].filter((n) => new RegExp(`(function|const) ${n}\\b`).test(src));
  const fn = new Function("translations", "document", "localStorage", "window", "URLSearchParams", "URL", "console", `${src}\nreturn { ${names.join(", ")} };`);
  return { api: fn(translations, doc, ls, { location: { search: "", href: "http://x/" } }, URLSearchParams, URL, { error() {}, log() {} }), listeners, storage, doc };
}

describe("apiService /areas", () => {
  test("3 lệnh gọi /areas gửi header lang=km", async () => {
    load();
    const api = require("../services/apiService");
    await api.getProvinces();
    await api.getDistricts("01");
    await api.getWards("0101");
    const calls = axios.get.mock.calls.filter(([url]) => url.endsWith("/api/v1/areas"));
    expect(calls).toHaveLength(3);
    for (const [, opts] of calls) expect(opts.headers).toEqual({ lang: "km" });
    expect(read("services/apiService.js")).not.toContain('lang: "vi"');
  });
});

describe("mainTranslation: chuẩn hoá mã ngôn ngữ", () => {
  const T = { vi: { a: "vi-a" }, en: { a: "en-a", b: "en-b" }, kh: { a: "kh-a", b: "kh-b", c: "kh-c" } };
  test("km -> kh, hoa thường, mã lạ/thiếu -> kh", () => {
    const { normalizeLanguage } = loadClient("public/assets/js/mainTranslation.js", T).api;
    expect(normalizeLanguage("km")).toBe("kh");
    expect(normalizeLanguage("KM")).toBe("kh");
    expect(normalizeLanguage(" EN ")).toBe("en");
    expect(normalizeLanguage("lo")).toBe("lo");
    expect(normalizeLanguage("fr")).toBe("kh");
    expect(normalizeLanguage(null)).toBe("kh");
  });

  test("changeLanguage('km') lưu localStorage = kh; giá trị cũ 'km' trong localStorage cũng được chuẩn hoá", () => {
    const c1 = loadClient("public/assets/js/mainTranslation.js", T);
    c1.api.changeLanguage("km");
    expect(c1.storage.selectedLanguage).toBe("kh");
    const c2 = loadClient("public/assets/js/mainTranslation.js", T, { selectedLanguage: "km" });
    c2.listeners.DOMContentLoaded();
    expect(c2.storage.selectedLanguage).toBe("kh");
  });
});

describe("dự phòng thiếu bản dịch EN -> KH", () => {
  test("contact.ejs không còn chữ cứng tiếng Việt làm dự phòng, dùng translate()", () => {
    const html = read("views/pages/contact.ejs");
    expect(html).not.toContain('|| "Huyện"');
    expect(html).not.toContain('|| "Danh sách đại lý"');
    expect(html).not.toMatch(/translations\[currentLanguage\]/);
    expect(html).toContain("import { translate } from '/assets/js/mainTranslation.js'");
  });

  test("static-html mainTranslation: vi -> en -> kh", () => {
    const { translate } = loadClient("static-html/src/assets/js/mainTranslation.js", { vi: { a: "vi-a" }, en: { b: "en-b" }, kh: { b: "kh-b", c: "kh-c" } }).api;
    expect(translate("vi", "a")).toBe("vi-a");
    expect(translate("vi", "b")).toBe("en-b");
    expect(translate("vi", "c")).toBe("kh-c");
  });
});

describe("<title> trang lucky-draw theo bản dịch", () => {
  const title = (html) => (html.match(/<title[^>]*>([^<]*)<\/title>/) || [])[1];
  test("không có ?lang => tiếng Khmer, có t=\"lucky-draw\" để trình duyệt dịch lại", async () => {
    const html = (await request(load()).get("/lucky-draw").expect(200)).text;
    expect(title(html)).toBe("រង្វាន់ឆ្នោត");
    expect(html).toContain('<title t="lucky-draw">');
  });
  test.each([["vi", "Quay Số May Mắn"], ["en", "Lucky Draw"], ["kh", "រង្វាន់ឆ្នោត"], ["lo", "Lucky Draw"]])("?lang=%s", async (l, t) => {
    const html = (await request(load()).get(`/lucky-draw?lang=${l}`).expect(200)).text;
    expect(title(html)).toBe(t);
  });
  test("trang khác không có thuộc tính t trên <title>", async () => {
    const html = (await request(load()).get("/product/1").expect(200)).text;
    expect(html).toMatch(/<title>/);
  });
});
