// B.I-4.3 AC-08/E-4: lý do lỗi của một trường (null = hợp lệ). Dùng ở trang lucky-draw và unit test.
function luckyFieldReason({ type, required, value, checked, badInput, valid }) {
    if (type === 'checkbox') return required && !checked ? 'REQUIRED' : null;
    if (badInput) return 'OTHER';
    if (!String(value || '').trim()) return required ? 'REQUIRED' : null;
    return valid === false ? 'OTHER' : null;
}
if (typeof module !== 'undefined') module.exports = { luckyFieldReason };
