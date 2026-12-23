import translations from "./translations.js";

// A-8: thiếu bản dịch -> EN -> KH
function translate(lang, key) {
    for (const l of [lang, "en", "kh"]) {
        if (translations[l] && translations[l][key]) return translations[l][key];
    }
    return undefined;
}

function changeLanguage(lang) {
    document.querySelectorAll("[t]").forEach(element => {
        const key = element.getAttribute("t");
        const text = translate(lang, key);
        if (text) {
            element.textContent = text;
        }
    });

    localStorage.setItem("selectedLanguage", lang);

    // Cập nhật giao diện dropdown
    updateDropdownDisplay(lang);
}

function updateDropdownDisplay(lang) {
    const selectedItem = document.querySelector(`.dropdown-item[data-lang="${lang}"]`);
    if (selectedItem) {
        const selectedFlag = selectedItem.querySelector("img").src;
        const selectedText = selectedItem.innerText.trim();

        document.getElementById("navbarDropdown").innerHTML =
            `<img src="${selectedFlag}" alt="${selectedText} Flag" class="me-2" width="25"> ${selectedText}`;
    }
}

document.addEventListener("DOMContentLoaded", () => {
    const savedLanguage = localStorage.getItem("selectedLanguage") || "kh";
    changeLanguage(savedLanguage);
});

document.querySelectorAll(".dropdown-item").forEach(item => {
    item.addEventListener("click", function () {
        const lang = this.getAttribute("data-lang");
        changeLanguage(lang);
    });
});
