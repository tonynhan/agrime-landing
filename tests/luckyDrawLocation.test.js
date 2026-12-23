// B.I-4.3 BG-6 (AC-11/AC-12, LAND-BR11): "Chia sẻ vị trí" tự điền Tỉnh/Huyện/Xã qua server landing.
jest.mock("axios");
const fs = require("fs");
const path = require("path");
const request = require("supertest");
const { luckyShareLocation } = require("../public/assets/js/lucky-draw-location");

const read = (p) => fs.readFileSync(path.join(__dirname, "..", p), "utf8");
let axios;
function load(fields) {
  jest.resetModules();
  jest.doMock("axios");
  process.env.LUCKY_DRAW_API_URL = "http://backend.test";
  axios = require("axios");
  axios.get.mockImplementation(async (url) => (url.endsWith("/lucky-draw/active") ? { data: { data: { image: null, fields } } } : { data: { data: { result: [] } } }));
  return require("../app");
}
const field = (key) => ({ key, standard: true, type: "text", required: false, label: key, labels: {}, options: [] });

describe("trang dự thưởng", () => {
  test("có nút chia sẻ vị trí và câu ghi công khi bật địa chỉ", async () => {
    const html = (await request(load([field("province"), field("district"), field("precinct")])).get("/lucky-draw").expect(200)).text;
    expect(html).toContain('id="shareLocationBtn"');
    expect(html).toContain('src="/assets/js/lucky-draw-location.js"');
    // B.I-4.1 BG-5 (chốt 23/12): chỉ nguồn Campuchia, không còn nguồn Lào / OpenStreetMap (ODbL)
    const attribution = html.match(/<p id="mapAttribution"[\s\S]*?<\/p>/)[0];
    expect(attribution).toContain("geoBoundaries</a> (CC BY 4.0)");
    expect(attribution).toContain("Open Development Cambodia (CC BY 4.0).");
    for (const gone of ["Lao National", "OCHA", "CC BY 3.0 IGO", "OpenStreetMap", "openstreetmap.org", "ODbL"]) expect(attribution).not.toContain(gone);
    for (const [, s] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) expect(() => new Function(s)).not.toThrow();
  });

  test("tắt địa chỉ thì không có nút; trang khác không có câu ghi công", async () => {
    const app = load([field("fullName")]);
    expect((await request(app).get("/lucky-draw").expect(200)).text).not.toContain('id="shareLocationBtn"');
    expect((await request(app).get("/contact")).text).not.toContain('id="mapAttribution"');
  });

  test("câu chữ mới đủ vi/en/kh/lo", () => {
    const src = read("public/assets/js/translations.js");
    for (const key of ["lucky-draw-share-location", "lucky-draw-locating", "lucky-draw-location-failed", "map-attribution-label"]) {
      expect(src.match(new RegExp(`"${key}"`, "g"))).toHaveLength(4);
    }
  });
});

describe("proxy POST /lucky-draw/location/reverse", () => {
  const point = { lat: 11.572, lng: 104.922 };

  test("chuyển toạ độ + IP khách sang backend, không tin X-Forwarded-For từ nguồn lạ chèn thêm", async () => {
    const app = load([]);
    axios.post.mockResolvedValue({ data: { statusCode: 1, data: { province: { id: "KH-12", name: "Phnom Penh" } } } });
    const res = await request(app).post("/lucky-draw/location/reverse").set("X-Forwarded-For", "198.51.100.9, 203.0.113.4").send({ ...point, extra: "x" }).expect(200);
    expect(res.body.data.province.id).toBe("KH-12");
    const [url, body, options] = axios.post.mock.calls[0];
    expect(url).toBe("http://backend.test/api/v1/lucky-draw/location/reverse");
    expect(body).toEqual(point);
    expect(options.headers["X-Forwarded-For"]).toBe("203.0.113.4");
    expect(options.timeout).toBeLessThanOrEqual(5000);
  });

  test.each([[429, 429, "RATE_LIMITED"], [500, 502, "UNAVAILABLE"]])("backend %i -> %i, không lộ chi tiết, không log toạ độ", async (backend, status, code) => {
    const app = load([]);
    axios.post.mockRejectedValue({ response: { status: backend, data: { message: "chi tiết nội bộ" } }, config: { data: JSON.stringify(point) } });
    const log = jest.spyOn(console, "error").mockImplementation(() => {});
    const res = await request(app).post("/lucky-draw/location/reverse").send(point).expect(status);
    expect(res.body).toEqual({ statusCode: -1, isError: true, code, data: null });
    expect(JSON.stringify(log.mock.calls)).not.toContain("104.922");
    log.mockRestore();
  });
});

describe("tự điền phía trình duyệt", () => {
  const geolocation = { getCurrentPosition: (ok) => ok({ coords: { latitude: 11.572, longitude: 104.922 } }) };
  const catalog = {
    province: [{ areaCode: "KH-12", name: "Phnom Penh" }],
    district: [{ areaCode: "KH-1201", name: "Daun Penh" }],
    precinct: [{ areaCode: "KH-120101", name: "Srah Chak" }],
  };
  const data = { province: { id: "KH-12" }, district: { id: "KH-1201" }, precinct: { id: "KH-120101" } };
  const reply = (body, ok = true) => jest.fn(async () => ({ ok, json: async () => body }));

  function run({ fetchFn = reply({ statusCode: 1, data }), geo = geolocation, onSelect } = {}) {
    const chosen = [];
    let version = 0;
    // danh mục cấp dưới chỉ có sau khi cấp trên được chọn (tải bất đồng bộ như trang thật)
    const lists = { province: catalog.province, district: [], precinct: [] };
    const promise = luckyShareLocation({
      geolocation: geo,
      fetchFn,
      keys: ["province", "district", "precinct"],
      list: (key) => lists[key],
      select: async (key, item) => {
        chosen.push([key, item.areaCode]);
        await Promise.resolve();
        if (key === "province") lists.district = catalog.district;
        if (key === "district") lists.precinct = catalog.precinct;
        if (onSelect) onSelect(() => { version += 1; });
      },
      version: () => version,
    });
    return promise.then((result) => ({ result, chosen, fetchFn }));
  }

  test("điền lần lượt đủ Tỉnh/Huyện/Xã theo areaCode", async () => {
    const r = await run();
    expect(r.result).toBe("filled");
    expect(r.chosen).toEqual([["province", "KH-12"], ["district", "KH-1201"], ["precinct", "KH-120101"]]);
    expect(JSON.parse(r.fetchFn.mock.calls[0][1].body)).toEqual({ lat: 11.572, lng: 104.922 });
  });

  test("cấp null để khách tự chọn", async () => {
    const r = await run({ fetchFn: reply({ statusCode: 1, data: { ...data, precinct: null } }) });
    expect(r.result).toBe("filled");
    expect(r.chosen.map((c) => c[0])).toEqual(["province", "district"]);
  });

  test("từ chối quyền vị trí hoặc ngoài Campuchia -> báo E-3, không chọn gì", async () => {
    const denied = await run({ geo: { getCurrentPosition: (ok, fail) => fail({ code: 1 }) } });
    expect(denied).toMatchObject({ result: "unavailable", chosen: [] });
    expect(denied.fetchFn).not.toHaveBeenCalled();
    const outside = await run({ fetchFn: reply({ statusCode: 1, data: { province: null, district: null, precinct: null } }) });
    expect(outside).toMatchObject({ result: "unavailable", chosen: [] });
  });

  test.each([
    ["429", reply({}, false)],
    ["502", reply({ code: "UNAVAILABLE" }, false)],
    ["lỗi nghiệp vụ", reply({ statusCode: -1, isError: true })],
    ["mất mạng", jest.fn(async () => { throw new Error("offline"); })],
  ])("%s -> báo E-3, không chọn gì", async (name, fetchFn) => {
    expect(await run({ fetchFn })).toMatchObject({ result: "unavailable", chosen: [] });
  });

  test.each([
    ["định vị lỗi", (pick) => ({ getCurrentPosition: (ok, fail) => { pick(); fail({ code: 1 }); } }), reply({})],
    ["gọi API lỗi", null, "throw"],
  ])("khách đã tự chọn trong lúc chờ, %s -> không báo gì", async (name, geo, fetchFn) => {
    let version = 0;
    const pick = () => { version += 1; };
    const result = await luckyShareLocation({
      geolocation: geo ? geo(pick) : geolocation,
      fetchFn: fetchFn === "throw" ? async () => { pick(); throw new Error("offline"); } : fetchFn,
      keys: ["province"], list: () => catalog.province, select: jest.fn(), version: () => version,
    });
    expect(result).toBe("silent");
  });

  test("trình duyệt không gọi lại (bỏ qua hộp xin quyền): dừng chờ sau 10 giây", async () => {
    jest.useFakeTimers();
    const getCurrentPosition = jest.fn();
    const promise = run({ geo: { getCurrentPosition } });
    await jest.advanceTimersByTimeAsync(10000);
    await expect(promise).resolves.toMatchObject({ result: "unavailable" });
    expect(getCurrentPosition.mock.calls[0][2].timeout).toBe(5000);
    jest.useRealTimers();
  });

  test("khách tự chọn trong lúc đang điền -> dừng, không ghi đè", async () => {
    const r = await run({ onSelect: (userPicks) => userPicks() });
    expect(r.chosen).toEqual([["province", "KH-12"]]);
  });
});
