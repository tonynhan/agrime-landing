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



test("QR URL opens complete registration form and prefills a read-only code without claiming valid", async () => {
  const res = await request(load({ fields: FIELDS, termsVersion: "a".repeat(64), rewardChannels: ["TOPUP"] })).get("/lucky-draw?code=pvc-8f2k-93lq&lang=vi").expect(200);
  expect(res.headers["referrer-policy"]).toBe("no-referrer");
  expect(tag(res.text, "code")).toContain('value="PVC-8F2K-93LQ"');
  expect(tag(res.text, "code")).toContain("readonly");
  expect(tag(res.text, "phone")).toContain("required");
  expect(tag(res.text, "name")).toContain("required");
  expect(res.text).toContain('id="otherCodeBtn"');
  expect(res.text).toContain("'/lucky-draw/scan'");
  expect(res.text).toContain('id="privacyNotice"');
  expect(res.text).not.toContain('id="privacyMarketing"');
});
test.each(["?code=bad", "?code=ABC-123&code=DEF-456", "?code=%3Cscript%3E1%3C%2Fscript%3E"])("bad or duplicate QR code stays manual %s", async query => {
  const html = await page(FIELDS, query);
  expect(tag(html, "code")).toContain('value=""');
  expect(tag(html, "code")).not.toContain("readonly");
});
test("marketing choice is offered in entrance privacy notice, independent of terms", async () => {
  const html = (await request(load({ fields: FIELDS, termsVersion: "a".repeat(64), marketingConsent: { label: "Optional marketing", version: "m1" } })).get("/lucky-draw").expect(200)).text;
  expect(html).toContain('id="privacyNotice"');
  expect(html).toContain('id="privacyMarketing"');
  expect(html).toContain('id="privacySettings"');
  expect(html).not.toContain('id="marketingConsent"');
  expect(tag(html, "agreeTerms")).toContain("required");
  for (const [,script] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) expect(() => new Function(script)).not.toThrow();
});
test.each([true,false])("explicit marketing choice %s forwarded", async decision => {
  const app = load(null);
  await request(app).post("/lucky-draw/scan").send({phone:"012300001",name:"A",code:"T1-OK-1",emoney:"012300001",recaptcha:"t",agreeTerms:true,termsVersion:"a".repeat(64),rewardChannel:"TOPUP",marketingConsent:decision,marketingConsentVersion:"m1"}).expect(200);
  expect(axios.post.mock.calls[0][1]).toMatchObject({marketingConsent:decision,marketingConsentVersion:"m1"});
});

test("no active program: entrance notice can be dismissed even without form or region controls", async () => {
  const html = await page(null);
  const script = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]).find(s=>s.includes("const RECAPTCHA_SITE_KEY"));
  const elements = new Map([...html.matchAll(/\bid="([^"]+)"/g)].map(([,id])=>[id,{hidden:false,addEventListener(event,cb){this[event]=cb;}}]));
  const document = {getElementById:id=>elements.get(id)||null,addEventListener(){},querySelectorAll(){return [];}};
  require("vm").runInNewContext(script,{document,localStorage:{getItem(){return null;}}});
  expect(elements.get("privacyNotice").hidden).toBe(false);
  elements.get("privacyEssential").click();
  expect(elements.get("privacyNotice").hidden).toBe(true);
});
test("marketing decisions are per participant and not restored from browser session", async () => {
  const html=(await request(load({fields:FIELDS,termsVersion:"a".repeat(64),marketingConsent:{label:"Optional",version:"m1"}})).get("/lucky-draw").expect(200)).text;
  const script=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]).find(s=>s.includes("const RECAPTCHA_SITE_KEY"));
  expect(script).not.toContain("sessionStorage");
  expect(script).toContain("privacyPhone !== payload.phone");
  expect(script).toContain("function resetForm() {\n        clearPrivacyChoice();");
  expect(script).toContain("function openOtpModal(phone) {\n        if (notice) notice.hidden = true;");
  expect(script).toContain("privacyLocked = on;");
  expect(script).toContain("formEl.inert = on;");
  expect(script).toContain("if (privacyLocked || (decision === true && !MARKETING)) return;");
});
