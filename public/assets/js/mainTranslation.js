import translations from "./translations.js";

// A-8: khách chưa chọn ngôn ngữ => tiếng Khmer (mã "kh" trên landing). Thiếu bản dịch: ngôn ngữ khách -> EN -> KM.
export const DEFAULT_LANGUAGE = "kh";
const FALLBACK_LANGUAGES = ["en", "kh"];
const LANGUAGES = ["vi", "en", "kh", "lo"];
// Chuẩn hoá mã ngôn ngữ của landing: km -> kh, không phân biệt hoa thường; mã lạ/thiếu -> mặc định (kh)
export function normalizeLanguage(lang) {
    const s = String(lang || "").trim().toLowerCase();
    const l = s === "km" ? "kh" : s;
    return LANGUAGES.includes(l) ? l : DEFAULT_LANGUAGE;
}
export function translate(lang, key) {
    for (const l of [lang, ...FALLBACK_LANGUAGES]) {
        if (translations[l] && translations[l][key]) return translations[l][key];
    }
    return undefined;
}

// Biến flag để kiểm soát việc tải lại trang
let isLanguageChanging = false;

function changeLanguage(rawLang) {
    if (isLanguageChanging) return;
    const lang = normalizeLanguage(rawLang);

    // Cập nhật nội dung dựa trên translations
    document.querySelectorAll("[t]").forEach(element => {
        const key = element.getAttribute("t");
        const text = translate(lang, key);
        if (text) {
            if (element.tagName.toLowerCase() === "input" || element.tagName.toLowerCase() === "textarea") {
                element.setAttribute("placeholder", text);
            } else {
                element.textContent = text;
            }
        }
    });

    // Cập nhật carousel reviews
    if (typeof window.updateCarouselReviews === "function") {
        window.updateCarouselReviews(lang);
    }

    // Lưu ngôn ngữ vào localStorage
    localStorage.setItem("selectedLanguage", lang);

    // Thông báo cho các page script về việc thay đổi ngôn ngữ
    document.dispatchEvent(new CustomEvent('languageChanged', { detail: { lang } }));

    // Cập nhật giao diện dropdown
    updateDropdownDisplay(lang);

    // Reset dropdowns và radio buttons trong trang contact (nếu tồn tại)
    if (typeof window.resetDropdowns === "function") {
        window.resetDropdowns(false);
        console.log("chọn xã");
        document.querySelectorAll('input[type="radio"]').forEach(radio => {
            radio.checked = false;
        });
    }

    // Kiểm tra và cập nhật URL nếu cần
    const currentUrl = new URL(window.location.href);
    const path = currentUrl.pathname;
    const urlParams = new URLSearchParams(currentUrl.search);
    const currentLang = urlParams.get("lang");

    const productPathRegex = /^\/product\/\d+$/;
    if (productPathRegex.test(path) && urlParams.has("lang") && currentLang !== lang) {
        isLanguageChanging = true;
        urlParams.set("lang", lang);
        currentUrl.search = urlParams.toString();
        window.location.href = currentUrl.toString();
    }
}
function updateDropdownDisplay(lang) {
    const selectedItem = document.querySelector(`#languageDropdown .dropdown-item[data-lang="${lang}"]`);
    if (selectedItem) {
        const selectedFlag = selectedItem.querySelector("img").src;
        const selectedText = selectedItem.textContent.trim();

        const toggle = document.getElementById("languageToggle");
        if (toggle) {
            toggle.innerHTML = `<img src="${selectedFlag}" alt="${selectedText} Flag" class="mr-2 w-6 h-6 rounded-full"> <span id="langText">${selectedText}</span> <i class="fas fa-chevron-down ml-2"></i>`;
        }
    }
}

function setupDropdown() {
    const dropdownButton = document.getElementById("languageToggle");
    const dropdownMenu = document.getElementById("languageDropdown");

    if (dropdownButton && dropdownMenu) {
        dropdownButton.addEventListener("click", (e) => {
            e.stopPropagation();
            dropdownMenu.classList.toggle("hidden");
        });

        document.querySelectorAll("#languageDropdown .dropdown-item").forEach(item => {
            item.addEventListener("click", function (e) {
                e.stopPropagation();
                const lang = this.getAttribute("data-lang");
                changeLanguage(lang);
                dropdownMenu.classList.add("hidden");
            });
        });

        document.addEventListener("click", (event) => {
            if (!dropdownButton.contains(event.target) && !dropdownMenu.contains(event.target)) {
                dropdownMenu.classList.add("hidden");
            }
        });
    } else {
        console.error("Không tìm thấy languageToggle hoặc languageDropdown trong DOM");
    }
}

document.addEventListener("DOMContentLoaded", () => {
    const urlParams = new URLSearchParams(window.location.search);
    const langFromUrl = urlParams.get("lang");
    const savedLanguage = localStorage.getItem("selectedLanguage");
    // ?lang ưu tiên; chuẩn hoá (vd ?lang=km -> kh) trước khi dùng và lưu localStorage
    const initialLanguage = normalizeLanguage(langFromUrl || savedLanguage);

    isLanguageChanging = false;
    changeLanguage(initialLanguage);
    setupDropdown();
});

export { changeLanguage };