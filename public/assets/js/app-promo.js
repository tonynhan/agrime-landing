// Preserve a user's dismissal for the current tab session; never block QR registration.
(function () {
  const close = document.getElementById("agrime-app-promo-close");
  if (!close) return;
  const key = "agrime-app-promo-dismissed";
  const hide = () => document.documentElement.setAttribute("data-agrime-promo-dismissed", "");
  try {
    if (sessionStorage.getItem(key) === "1") hide();
  } catch (_) { /* Storage may be disabled in an in-app browser. */ }
  close.addEventListener("click", () => {
    hide();
    try {
      sessionStorage.setItem(key, "1");
    } catch (_) { /* The banner remains closed on the current page. */ }
  });
})();
