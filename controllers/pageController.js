const apiService = require("../services/apiService"); // Import đúng đường dẫn
const i18n = require("../services/translations");
const structuredProducts = require('../public/assets/js/fakeDataDeails');

exports.getHome = async (req, res) => {
  try {
    const data = await apiService.fetchData("home");
    res.render("pages/home", { title: "Home", data });
  } catch (error) {
    console.log(error);
    res.status(500).send("Error loading Home page");
  }
};

exports.getProduct = async (req, res) => {
  try {
    const data = await apiService.fetchData("product");
    res.render("pages/product", { title: "Product", data });
  } catch (error) {
    res.status(500).send("Error loading Product page");
  }
};

exports.getProductDetails = async (req, res) => {
  try {
    const productId = parseInt(req.params.id); // Lấy ID từ URL và chuyển thành số
    const selectedLanguage = req.query.lang || 'kh'; // A-8: khách chưa chọn ngôn ngữ => tiếng Khmer

    // Kiểm tra xem ngôn ngữ có hợp lệ không
    const validLanguages = ['vi', 'kh', 'en'];
    const language = validLanguages.includes(selectedLanguage) ? selectedLanguage : 'kh';

    // Lấy danh sách sản phẩm theo ngôn ngữ
    const products = structuredProducts[language];

    // Tìm sản phẩm theo ID
    const product = products.find(p => p.id === productId);

    if (!product) {
      return res.status(404).send("Product not found");
    }

    // Truyền dữ liệu sản phẩm dưới dạng JSON cho tất cả ngôn ngữ
    const allProductsByLanguage = {
      vi: structuredProducts.vi.find(p => p.id === productId),
      kh: structuredProducts.kh.find(p => p.id === productId),
      en: structuredProducts.en.find(p => p.id === productId),
    };

    // Render trang với dữ liệu ban đầu và JSON cho client
    res.render("pages/product-details", {
      title: `Product Details - ${product.name}`,
      product, // Dữ liệu sản phẩm hiện tại
      allProducts: JSON.stringify(allProductsByLanguage), // Dữ liệu tất cả ngôn ngữ
      layout: "layouts/main",
      selectedLanguage: language // Ngôn ngữ hiện tại
    });
  } catch (error) {
    console.log("Lỗi chi tiết >>> ", error);
    res.status(500).send("Error loading Product Details page");
  }
};
exports.getContact = async (req, res) => {
  try {
    const data = await apiService.fetchData("contact");
    res.render("pages/contact", { title: "Contact", data });
  } catch (error) {
    res.status(500).send("Error loading Contact page");
  }
};

exports.getPrivacyPolicy = async (req, res) => {
  try {
    const data = await apiService.fetchData("privacy-policy");
    res.render("pages/privacy-policy", { title: "Privacy Policy", data });
  } catch (error) {
    res.status(500).send("Error loading privacy-policy page");
  }
};

// Backend cũ chưa trả `fields` (trong lúc triển khai): dùng bộ trường của form trước đây
const DEFAULT_FIELDS = [
  ["phone", "Số điện thoại"], ["fullName", "Họ và tên"], ["province", "Tỉnh / Thành phố"], ["district", "Quận / Huyện"],
  ["precinct", "Phường / Xã"], ["code", "Mã QR trên bao phân"], ["store", "Tên cửa hàng"],
].map(([key, label]) => ({ key, label, standard: true, required: true, type: "text", labels: {}, options: [] }));

// A-8: khách chưa chọn ngôn ngữ (không có ?lang) => tiếng Khmer
const DEFAULT_PAGE_LANG = "km";
const pageLang = (lang) => (lang === "kh" || lang === "km" ? "km" : ["vi", "en", "lo"].includes(lang) ? lang : DEFAULT_PAGE_LANG);
exports.pageLang = pageLang;

// Terms are untrusted CMS content: render text with EJS escaping; only allow HTTPS links.
const plainTerms = (v) => typeof v === "string" ? v.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, "").replace(/<\/?(?:p|div|li|h[1-6]|br)\b[^>]*>/gi, "\n").replace(/<[^>]*>/g, "").trim() : "";
const safeTermsUrl = (v) => { try { const u = new URL(v); return u.protocol === "https:" ? u.href : null; } catch { return null; } };

// QR links already use ?code= or ?c= in the App API contract. This is prefill only;
// the normal registration endpoint still verifies program, code, anti-bot and eligibility.
function entryCodeFromQuery(query) {
  const values = [query.code, query.c].filter(v => v !== undefined);
  if (!values.length || values.some(v => typeof v !== "string")) return "";
  const code = values[0].trim();
  if (values.some(v => v.trim() !== code)) return "";
  return /^[A-Za-z0-9][A-Za-z0-9_.-]{1,79}$/.test(code) ? code : "";
}

exports.getLuckyDraw = async (req, res) => {
  const lang = pageLang(req.query.lang);
  const entryCode = entryCodeFromQuery(req.query);
  // Codes in URL must not be cached publicly or sent to third-party resources as a referrer.
  res.set("Cache-Control", "no-store");
  res.set("Referrer-Policy", "no-referrer");
  const [provincesResult, activeResult] = await Promise.allSettled([
    apiService.getProvinces(),
    apiService.getLuckyDrawActive(lang),
  ]);
  const provinces = provincesResult.status === "fulfilled" ? provincesResult.value : [];
  const activeData = activeResult.status === "fulfilled" ? activeResult.value?.data : null;
  const backgroundImage = activeData?.image || "/assets/images/background-lucky-draw.png";
  const hasActiveProgram = !!activeData;
  const fields = Array.isArray(activeData?.fields) ? activeData.fields : DEFAULT_FIELDS;
  const rewardChannels = Array.isArray(activeData?.rewardChannels)
    ? [...new Set(activeData.rewardChannels.filter(c => ["TOPUP", "EWALLET"].includes(c)))]
    : ["EWALLET"];
  const defaultRewardChannel = rewardChannels.includes(activeData?.defaultRewardChannel)
    ? activeData.defaultRewardChannel : rewardChannels[0] || null;
  if (provincesResult.status === "rejected") {
    console.error("getLuckyDraw provinces error:", provincesResult.reason?.message);
  }
  res.render("pages/lucky-draw", {
    // A-8: tiêu đề theo bản dịch (khoá "lucky-draw"); trình duyệt dịch lại khi khách đổi ngôn ngữ (thuộc tính t)
    title: i18n.translate(lang, "lucky-draw") || "Lucky Draw",
    titleKey: "lucky-draw",
    recaptchaSiteKey: process.env.RECAPTCHA_SITE_KEY,
    provinces,
    backgroundImage,
    hasActiveProgram,
    fields,
    entryCode,
    termsText: plainTerms(activeData?.termsHtml),
    termsUrl: safeTermsUrl(activeData?.termsUrl),
    termsVersion: activeData?.termsVersion || "",
    rewardChannels,
    defaultRewardChannel,
  });
};

exports.getDistricts = async (req, res) => {
  try {
    const { parentCode } = req.query;
    if (!parentCode) return res.json([]);
    const districts = await apiService.getDistricts(parentCode);
    res.json(districts);
  } catch (error) {
    console.error("getDistricts error:", error.message);
    res.json([]);
  }
};

exports.getWards = async (req, res) => {
  try {
    const { parentCode } = req.query;
    if (!parentCode) return res.json([]);
    const wards = await apiService.getWards(parentCode);
    res.json(wards);
  } catch (error) {
    console.error("getWards error:", error.message);
    res.json([]);
  }
};

const APP_STORE_URL = "https://apps.apple.com/vn/app/agri-me/id6742766360";
const PLAY_STORE_URL = "https://play.google.com/store/apps/details?id=fertilizer.plant.scan";

exports.getDownload = (req, res) => {
  const ua = req.headers["user-agent"] || "";
  if (/iPhone|iPad|iPod/i.test(ua)) return res.redirect(APP_STORE_URL);
  return res.redirect(PLAY_STORE_URL);
};

// Số ví/Emoney giữ dạng chuỗi (không parseFloat để khỏi mất số 0 đầu). Bỏ khoảng trắng/chấm/gạch ngang rồi kiểm 8-14 chữ số (cột emoney STRING(15)).
const WALLET_REGEX = /^\+?\d{8,14}$/;
const normalizeWallet = (v) => (typeof v === "string" ? v.replace(/[\s.\-]/g, "") : v);
exports.normalizeWallet = normalizeWallet;
exports.WALLET_REGEX = WALLET_REGEX;

exports.postLuckyDrawScan = async (req, res) => {
  try {
    const { phone, name, province, district, precinct, code, emoney, storeName, storePhone, recaptcha, fields, extraData, agreeTerms, termsVersion, rewardChannel, lat, lng } = req.body;
    if (agreeTerms !== true || typeof termsVersion !== "string" || !/^[a-f0-9]{64}$/.test(termsVersion)) {
      return res.status(400).json({ statusCode: -1, code: "SQ001", data: { field: "agreeTerms", reason: "REQUIRED" }, isError: true });
    }
    if (!["TOPUP", "EWALLET"].includes(rewardChannel)) {
      return res.status(400).json({ statusCode: -1, code: "SQ001", data: { field: "rewardChannel", reason: "REQUIRED" }, isError: true });
    }
    const walletNumber = normalizeWallet(emoney);
    if (typeof walletNumber !== "string" || !WALLET_REGEX.test(walletNumber)) {
      return res.status(400).json({ statusCode: -1, message: "Số ví không hợp lệ.", code: "VALIDATION", data: null, isError: true });
    }
    const result = await apiService.scanLuckyDraw({
      phone,
      name,
      province,
      district,
      precinct,
      code,
      emoney: walletNumber,
      agreeTerms, termsVersion, rewardChannel, lat, lng,
      storeName,
      storePhone,
      recaptcha,
      fields,
      ...(extraData !== undefined ? { extraData } : {}), // trang đã mở từ trước bản này
    }, req.ip);
    res.json(result);
  } catch (error) {
    console.error("Lucky draw scan failed");
    const apiError = error?.response?.data;
    if (apiError) return res.status(error.response.status).json(apiError);
    res.status(500).json({ statusCode: -1, message: "Lỗi hệ thống, vui lòng thử lại.", data: null, isError: true });
  }
};

exports.postLuckyDrawConfirmOtp = async (req, res) => {
  try {
    const { phone, otp } = req.body;
    const result = await apiService.confirmOtpLuckyDraw({ phone, otp }, req.ip);
    res.json(result);
  } catch (error) {
    console.error("Lucky draw confirm-otp error:", error?.response?.data || error.message);
    const apiError = error?.response?.data;
    if (apiError) return res.status(error.response.status).json(apiError);
    res.status(500).json({ statusCode: -1, message: "Lỗi hệ thống, vui lòng thử lại.", data: null, isError: true });
  }
};

exports.postLuckyDrawResendOtp = async (req, res) => {
  try {
    const { phone } = req.body;
    const result = await apiService.resendOtpLuckyDraw({ phone }, req.ip);
    res.json(result);
  } catch (error) {
    console.error("Lucky draw resend-otp error:", error?.response?.data || error.message);
    const apiError = error?.response?.data;
    if (apiError) return res.status(error.response.status).json(apiError);
    res.status(500).json({ statusCode: -1, message: "Lỗi hệ thống, vui lòng thử lại.", data: null, isError: true });
  }
};

// B.I-4.3 BG-6: proxy cho "Chia sẻ vị trí". Lỗi nào cũng trả gọn để trang im lặng; KHÔNG log toạ độ.
exports.postReverseGeocode = async (req, res) => {
  const { lat, lng } = req.body || {};
  try {
    res.json(await apiService.reverseGeocode({ lat, lng }, req.ip));
  } catch (error) {
    const status = error?.response?.status;
    console.error("Reverse geocode error:", status || error.code || "UNKNOWN");
    res.status(status === 429 ? 429 : 502).json({ statusCode: -1, isError: true, code: status === 429 ? "RATE_LIMITED" : "UNAVAILABLE", data: null });
  }
};

