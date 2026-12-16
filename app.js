const envFile = process.env.NODE_ENV ? `.env.${process.env.NODE_ENV}` : ".env";
require("dotenv").config({ path: envFile });
const express = require("express");
const app = express();
const path = require("path");
const expressLayouts = require("express-ejs-layouts");

// Cấu hình view engine
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));
app.use(expressLayouts);

// Đặt layout mặc định
app.set("layout", "layouts/main");

// Middleware parse body JSON và form
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Middleware để phục vụ file tĩnh (CSS, JS, hình ảnh)
app.use(express.static(path.join(__dirname, "public")));

// Expose app URL cho tất cả các view (dùng APP_URL từ .env, hoặc tự build từ request)
app.use((req, res, next) => {
  res.locals.appUrl = (process.env.APP_URL || `${req.protocol}://${req.get("host")}`).replace(/\/$/, "");
  res.locals.isLuckyDrawPage = req.path === "/lucky-draw" || req.path.startsWith("/lucky-draw/");
  next();
});

// Import routers
const pageRoutes = require("./routes");
app.use("/", pageRoutes);

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
