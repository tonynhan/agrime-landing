// A-8: đọc bảng dịch dùng chung với trình duyệt (public/assets/js/translations.js, dạng ES module) để render sẵn phía server.
// Thiếu bản dịch: ngôn ngữ khách -> EN -> KH. Mã của landing: kh (= km).
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const FILE = path.join(__dirname, "../public/assets/js/translations.js");
let cache;
function load() {
  if (!cache) {
    const src = fs.readFileSync(FILE, "utf8").replace(/^\s*export\s+default\s+\w+\s*;?\s*$/m, "");
    const sandbox = {};
    vm.runInNewContext(`${src}\n;__out = translations;`, sandbox, { filename: FILE });
    cache = sandbox.__out || {};
  }
  return cache;
}

const toClientLang = (lang) => (lang === "km" ? "kh" : lang);

function translate(lang, key) {
  const t = load();
  for (const l of [toClientLang(lang), "en", "kh"]) if (t[l] && t[l][key]) return t[l][key];
  return undefined;
}

module.exports = { translate, toClientLang };
