const express = require("express");
const router = express.Router();
const pageController = require("../controllers/pageController");

// Định nghĩa các route
router.get("/", pageController.getHome);
router.get("/product", pageController.getProduct);
router.get("/product/:id", pageController.getProductDetails);
router.get("/contact", pageController.getContact);
router.get("/privacy-policy", pageController.getPrivacyPolicy);
router.get("/lucky-draw", pageController.getLuckyDraw);
router.get("/download", pageController.getDownload);
router.get("/api/districts", pageController.getDistricts);
router.get("/api/wards", pageController.getWards);
router.post("/lucky-draw/scan", pageController.postLuckyDrawScan);
router.post("/lucky-draw/location/reverse", pageController.postReverseGeocode);
router.post("/lucky-draw/confirm-otp", pageController.postLuckyDrawConfirmOtp);
router.post("/lucky-draw/resend-otp", pageController.postLuckyDrawResendOtp);

module.exports = router;
