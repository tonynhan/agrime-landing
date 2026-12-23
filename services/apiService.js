const axios = require("axios");
const net = require("net");
const API_BASE_URL = process.env.API_BASE_URL;
const LUCKY_DRAW_API_URL = process.env.LUCKY_DRAW_API_URL;

// Header chuyển IP thật của người dùng sang backend (landing gọi thay trình duyệt).
// Chỉ gửi đúng 1 IP đã được express xác định (req.ip), không chuyển tiếp nguyên header của client.
const forwardHeaders = (ip) => {
  const h = { "Content-Type": "application/json" };
  if (typeof ip === "string" && net.isIP(ip)) {
    h["X-Forwarded-For"] = ip;
    h["X-Real-IP"] = ip;
  }
  return h;
};
exports.forwardHeaders = forwardHeaders;

exports.fetchData = async (endpoint) => {
    /*
  try {
    const response = await axios.get(`${API_BASE_URL}/${endpoint}`);
    return response.data;
  } catch (error) {
    console.error(`Error fetching data from ${endpoint}:`, error);
    return {};
  }
  */
};

exports.getProvinces = async () => {
  const response = await axios.get(`${LUCKY_DRAW_API_URL}/api/v1/areas`, {
    params: { country: "km", type: "C", size: 100, sortBy: "areaCode", sortOrder: "ASC" },
    headers: { lang: "km" }, // A-8: tên địa danh tiếng Khmer (mặc định khách chưa chọn ngôn ngữ)
  });
return response.data?.data?.result || [];
};

exports.getLuckyDrawActive = async (lang = "km") => { // A-8: mặc định tiếng Khmer
  const response = await axios.get(`${LUCKY_DRAW_API_URL}/api/v1/lucky-draw/active`, { params: { lang } });
  return response.data;
};

exports.getDistricts = async (parentCode) => {
  const response = await axios.get(`${LUCKY_DRAW_API_URL}/api/v1/areas`, {
    params: { country: "km", type: "D", size: 100, sortBy: "areaCode", sortOrder: "ASC", parentCode },
    headers: { lang: "km" }, // A-8: tên địa danh tiếng Khmer (mặc định khách chưa chọn ngôn ngữ)
  });
  return response.data?.data?.result || [];
};

exports.getWards = async (parentCode) => {
  const response = await axios.get(`${LUCKY_DRAW_API_URL}/api/v1/areas`, {
    params: { country: "km", type: "P", size: 100, sortBy: "areaCode", sortOrder: "ASC", parentCode },
    headers: { lang: "km" }, // A-8: tên địa danh tiếng Khmer (mặc định khách chưa chọn ngôn ngữ)
  });
  return response.data?.data?.result || [];
};

exports.scanLuckyDraw = async (data, ip) => {
  const response = await axios.post(`${LUCKY_DRAW_API_URL}/api/v1/lucky-draw/scan`, data, {
    headers: forwardHeaders(ip),
  });
  return response.data;
};

exports.confirmOtpLuckyDraw = async (data, ip) => {
  const response = await axios.post(`${LUCKY_DRAW_API_URL}/api/v1/lucky-draw/confirm-otp`, data, {
    headers: forwardHeaders(ip),
  });
  return response.data;
};

exports.resendOtpLuckyDraw = async (data, ip) => {
  const response = await axios.post(`${LUCKY_DRAW_API_URL}/api/v1/lucky-draw/resend-otp`, data, {
    headers: forwardHeaders(ip),
  });
  return response.data;
};

// B.I-4.3 BG-6: quy đổi toạ độ -> địa chỉ; chuyển IP khách để backend giới hạn đúng người
exports.reverseGeocode = async ({ lat, lng }, ip) => {
  const response = await axios.post(`${LUCKY_DRAW_API_URL}/api/v1/lucky-draw/location/reverse`, { lat, lng }, {
    headers: forwardHeaders(ip),
    timeout: 4000,
  });
  return response.data;
};
