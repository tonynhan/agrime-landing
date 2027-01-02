// A-7.1 (BG-7/BG-8): landing dựng form theo cấu hình field của chương trình.
jest.mock("axios");
const request = require("supertest");

const std = (key, label, over = {}) => ({ key, standard: true, type: "text", required: false, label, labels: { vi: label, en: `${key}-en`, km: `${key}-km`, lo: label }, options: [], ...over });
const custom = (key, label, over = {}) => ({ ...std(key, label), standard: false, ...over });

let axios;
function load(active) {
  jest.resetModules();
  jest.doMock("axios");
  process.env.LUCKY_DRAW_API_URL = "http://backend.test";
  axios = require("axios");
  axios.get.mockImplementation(async (url) => (url.endsWith("/lucky-draw/active") ? { data: { data: active } } : { data: { data: { result: [] } } }));
  axios.post.mockResolvedValue({ data: { statusCode: 1, isError: false, code: "SQ103" } });
  return require("../app");
}
const page = async (fields, query = "") => (await request(load(fields && { image: null, fields, termsHtml: "<p>Fixture terms</p>", termsVersion: "a".repeat(64), rewardChannels: ["TOPUP", "EWALLET"] })).get(`/lucky-draw${query}`).expect(200)).text;
const order = (html) => [...html.matchAll(/data-field="([^"<%]+)"/g)].map((m) => m[1]);
const tag = (html, id) => (html.match(new RegExp(`<(input|select|textarea)[^>]*id="${id}"[^>]*>`)) || [""])[0];

const FIELDS = [
  std("fullName", "Họ và tên", { required: true }), std("phone", "Số điện thoại", { required: true }),
  custom("crop", "Loại cây trồng", { type: "select", required: true, options: ["Lúa", "Cà phê"] }),
  std("code", "Mã dự thưởng", { required: true }), std("store", "Cửa hàng"), std("province", "Tỉnh", { required: true }),
  custom("area", "Diện tích", { type: "number" }), custom("ok", "Đồng ý", { type: "checkbox", required: true }),
];

test("chỉ hiện field đang bật, đúng thứ tự, đúng loại và bắt buộc", async () => {
  const html = await page(FIELDS);
  expect(order(html)).toEqual(["fullName", "phone", "crop", "code", "rewardChannel", "emoney", "store", "province", "area", "ok", "agreeTerms"]);
  for (const off of ["storePhone", "district", "precinct"]) expect(html).not.toContain(`id="${off}"`);
  expect(tag(html, "dyn_2")).toMatch(/^<select[^>]*required/);
  expect(html).toContain('<option value="Cà phê">Cà phê</option>');
  expect(tag(html, "store")).not.toContain("required");
  expect(tag(html, "dyn_6")).toContain('type="number"');
  expect(tag(html, "dyn_7")).toMatch(/type="checkbox".*required/);
  expect(html).toContain('data-field-label="2">Loại cây trồng</span> <span class="required-mark');
  expect(html).toContain('data-field-label="4">Cửa hàng</span> \n');
});

test("gọi backend theo ngôn ngữ trang (kh -> km)", async () => {
  await page(FIELDS, "?lang=kh");
  const call = axios.get.mock.calls.find(([url]) => url.endsWith("/lucky-draw/active"));
  expect(call[1]).toEqual({ params: { lang: "km" } });
});

test("nhãn do admin nhập không chèn được HTML/script", async () => {
  const evil = "</script><img src=x onerror=alert(1)>";
  const html = await page([std("fullName", evil), custom(evil, evil, { type: "select", options: [evil] })]);
  expect(html).not.toContain(evil);
});

test("backend cũ không trả fields: giữ form trước đây", async () => {
  const html = (await request(load({ image: null, extraData: [] })).get("/lucky-draw").expect(200)).text;
  expect(order(html)).toEqual(["phone", "fullName", "province", "district", "precinct", "code", "rewardChannel", "emoney", "store", "agreeTerms"]);
});

test("không có chương trình: không dựng form", async () => {
  const html = await page(null);
  expect(html).not.toContain('id="luckyDrawForm"');
});

test("script nhúng trong trang đúng cú pháp", async () => {
  const html = await page(FIELDS);
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  expect(scripts.length).toBeGreaterThan(0);
  for (const s of scripts) expect(() => new Function(s)).not.toThrow();
});

test("POST /scan chuyển storeName, storePhone, fields sang backend và trả nguyên lỗi field", async () => {
  const app = load(null);
  axios.post.mockResolvedValue({ data: { statusCode: -1, isError: true, code: "SQ001", data: { field: "crop", reason: "REQUIRED" } } });
  const body = { phone: "012300001", name: "A", code: "T1-OK-1", emoney: "012300001", storeName: "S", storePhone: "012300104", fields: { crop: "Lúa" }, recaptcha: "t", agreeTerms: true, termsVersion: "a".repeat(64), rewardChannel: "TOPUP" };
  const res = await request(app).post("/lucky-draw/scan").send(body).expect(200);
  expect(res.body.data).toEqual({ field: "crop", reason: "REQUIRED" });
  expect(axios.post.mock.calls[0][1]).toMatchObject({ storeName: "S", storePhone: "012300104", fields: { crop: "Lúa" }, agreeTerms: true, termsVersion: "a".repeat(64), rewardChannel: "TOPUP" });
});

test("lỗi hiện tại từng field: form novalidate, mỗi field có chỗ báo lỗi, không dùng alert", async () => {
  const html = await page([...FIELDS, std("storePhone", "SĐT cửa hàng", { required: true })]);
  expect(html).toMatch(/<form id="luckyDrawForm"[^>]*novalidate/);
  expect(html.match(/<p class="field-error/g)).toHaveLength(order(html).length);
  expect(html).not.toContain("alert(");
  expect(html).toContain('src="/assets/js/lucky-draw-validate.js"');
  expect(tag(html, "storePhone")).toContain('t="lucky-draw-store-phone-placeholder"');
  expect(tag(html, "storePhone")).toContain('placeholder="VD: 012 345 678"');
  for (const lang of ["vi", "en", "kh", "lo"]) expect(html).toContain(`        ${lang}: { REQUIRED:`);
});

test("khoá dịch placeholder SĐT cửa hàng có đủ vi/en/kh", () => {
  const src = require("fs").readFileSync(require("path").join(__dirname, "../public/assets/js/translations.js"), "utf8");
  expect(src.match(/"lucky-draw-store-phone-placeholder"/g)).toHaveLength(3);
});

test.each([
  [{ type: "text", required: true, value: "  " }, "REQUIRED"],
  [{ type: "text", required: false, value: "" }, null],
  [{ type: "checkbox", required: true, checked: false }, "REQUIRED"],
  [{ type: "checkbox", required: true, checked: true }, null],
  [{ type: "number", required: false, value: "", badInput: true }, "OTHER"],
  [{ type: "text", required: true, value: "abc", valid: false }, "OTHER"],
  [{ type: "hidden", required: true, value: "12", valid: true }, null],
])("lý do lỗi %p -> %p", (input, reason) => {
  expect(require("../public/assets/js/lucky-draw-validate").luckyFieldReason(input)).toBe(reason);
});

 test("consent and reward channel are present; unsafe terms links are not rendered", async () => {
  const html = await page(FIELDS);
  expect(html).toContain('id="termsPanel"');
  expect(html).toContain("Fixture terms");
  expect(tag(html, "agreeTerms")).toContain("required");
  expect(html).toContain('value="TOPUP"');
  const evil = await request(load({ fields: FIELDS, termsHtml: "<script>evil()</script>", termsUrl: "javascript:evil()", termsVersion: "a".repeat(64), rewardChannels: ["TOPUP"] })).get("/lucky-draw").expect(200);
  expect(evil.text).not.toContain("evil()");
  expect(evil.text).not.toContain('value="EWALLET"');
  expect(tag(evil.text, "agreeTerms")).toContain("disabled");
});
test("missing consent never calls backend", async () => {
  const app = load(null);
  await request(app).post("/lucky-draw/scan").send({ phone: "012300001", emoney: "012300001" }).expect(400);
  expect(axios.post).not.toHaveBeenCalled();
});




test("mobile app banner uses real platform download route and leaves QR form intact", async () => {
  const html = await page(FIELDS);
  expect(html).toContain('id="agrime-app-promo"');
  expect(html).toContain('class="agrime-app-promo-link" href="/download"');
  expect(html).toContain('id="agrime-app-promo-close"');
  expect(html).toContain('src="/assets/js/app-promo.js"');
  expect(html).toContain('class="agrime-lucky-page"');
  expect(html).toContain('id="luckyDrawForm"');
});



test("DCM: chọn đúng kênh mặc định và bỏ bộ chọn nếu chỉ có một kênh", async () => {
  const config = { fields: FIELDS, termsHtml: "<p>Fixture terms</p>", termsVersion: "a".repeat(64) };
  const dual = await request(load({ ...config, rewardChannels: ["TOPUP", "EWALLET"], defaultRewardChannel: "EWALLET" })).get("/lucky-draw").expect(200);
  expect(dual.text).toMatch(/<option value="EWALLET" selected/);
  expect(dual.text).toMatch(/<select id="rewardChannel"/);
  const single = await request(load({ ...config, rewardChannels: ["TOPUP"], defaultRewardChannel: "EWALLET" })).get("/lucky-draw").expect(200);
  expect(single.text).not.toMatch(/<select id="rewardChannel"/);
  expect(single.text).toMatch(/<input type="hidden" id="rewardChannel" name="rewardChannel" value="TOPUP"/);
});


test("DCM: QR URL prefills registration directly without a check-code request", async () => {
  const fixture = { fields: FIELDS, termsHtml: "<p>Fixture</p>", termsVersion: "a".repeat(64), rewardChannels: ["TOPUP"] };
  const result = await request(load(fixture)).get("/lucky-draw?code=T1-OK-2027").expect(200);
  expect(tag(result.text, "code")).toContain('value="T1-OK-2027"');
  expect(result.headers["cache-control"]).toBe("no-store");
  expect(result.headers["referrer-policy"]).toBe("no-referrer");
  expect(axios.post).not.toHaveBeenCalled();
  const alias = await request(load(fixture)).get("/lucky-draw?c=T1-OK-2").expect(200);
  expect(tag(alias.text, "code")).toContain('value="T1-OK-2"');
  for (const query of ["?code=%3Cscript%3E", "?code=T1-OK-1&code=T1-OK-2", "?code=T1-OK-1&c=T1-OK-2"]) {
    const invalid = await request(load(fixture)).get("/lucky-draw" + query).expect(200);
    expect(tag(invalid.text, "code")).toContain('value=""');
    expect(axios.post).not.toHaveBeenCalled();
  }
});
