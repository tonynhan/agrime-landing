const axios = require("axios");
const API_BASE_URL = process.env.API_BASE_URL;
const LUCKY_DRAW_API_URL = process.env.LUCKY_DRAW_API_URL;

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
    headers: { lang: "vi" },
  });
return response.data?.data?.result || [];
};

exports.getLuckyDrawActive = async () => {
  const response = await axios.get(`${LUCKY_DRAW_API_URL}/api/v1/lucky-draw/active`);
  return response.data;
};

exports.getDistricts = async (parentCode) => {
  const response = await axios.get(`${LUCKY_DRAW_API_URL}/api/v1/areas`, {
    params: { country: "km", type: "D", size: 100, sortBy: "areaCode", sortOrder: "ASC", parentCode },
    headers: { lang: "vi" },
  });
  return response.data?.data?.result || [];
};

exports.getWards = async (parentCode) => {
  const response = await axios.get(`${LUCKY_DRAW_API_URL}/api/v1/areas`, {
    params: { country: "km", type: "P", size: 100, sortBy: "areaCode", sortOrder: "ASC", parentCode },
    headers: { lang: "vi" },
  });
  return response.data?.data?.result || [];
};

exports.scanLuckyDraw = async (data) => {
  const response = await axios.post(`${LUCKY_DRAW_API_URL}/api/v1/lucky-draw/scan`, data, {
    headers: { "Content-Type": "application/json" },
  });
  return response.data;
};

exports.confirmOtpLuckyDraw = async (data) => {
  const response = await axios.post(`${LUCKY_DRAW_API_URL}/api/v1/lucky-draw/confirm-otp`, data, {
    headers: { "Content-Type": "application/json" },
  });
  return response.data;
};

exports.resendOtpLuckyDraw = async (data) => {
  const response = await axios.post(`${LUCKY_DRAW_API_URL}/api/v1/lucky-draw/resend-otp`, data, {
    headers: { "Content-Type": "application/json" },
  });
  return response.data;
};
