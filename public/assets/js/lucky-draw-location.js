// B.I-4.3 BG-6 (AC-11/AC-12, LAND-BR11): "Chia sẻ vị trí" -> tự điền Tỉnh/Huyện/Xã. Dùng ở trang lucky-draw và unit test.
// Kết quả: 'filled' (đã điền ít nhất một cấp) | 'unavailable' (báo E-3: từ chối quyền, không định vị được, lỗi/429 khi quy đổi, ngoài vùng)
//        | 'silent' (khách đã tự chọn trong lúc chờ -> không báo, không ghi đè)
// AC-11 (<= 5 giây) tính từ lúc có toạ độ; tổng chờ tối đa khoảng 10 giây.
const LUCKY_LOCATION_TIMEOUT_MS = 4000;  // gọi quy đổi địa chỉ
const LUCKY_POSITION_TIMEOUT_MS = 5000;  // trình duyệt định vị
const LUCKY_NO_ANSWER_MS = 10000;        // trình duyệt không gọi lại (khách bỏ qua hộp xin quyền)

function luckyPosition(geolocation) {
    return new Promise((resolve) => {
        if (!geolocation) return resolve(null);
        const timer = setTimeout(() => resolve(null), LUCKY_NO_ANSWER_MS);
        const done = (value) => { clearTimeout(timer); resolve(value); };
        geolocation.getCurrentPosition(
            (p) => done({ lat: p.coords.latitude, lng: p.coords.longitude }),
            () => done(null),
            { enableHighAccuracy: true, timeout: LUCKY_POSITION_TIMEOUT_MS, maximumAge: 60000 }
        );
    });
}

async function luckyReverse(fetchFn, position) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), LUCKY_LOCATION_TIMEOUT_MS);
    try {
        const res = await fetchFn('/lucky-draw/location/reverse', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(position),
            signal: controller.signal,
        });
        if (!res.ok) return null;
        const body = await res.json();
        return body && !body.isError && body.data ? body.data : null;
    } catch (e) {
        return null;
    } finally {
        clearTimeout(timer);
    }
}

// keys: các cấp đang bật theo thứ tự; list(key): danh mục đang có; select(key, item): chọn và chờ tải cấp dưới;
// version(): đổi giá trị khi khách tự chọn -> dừng, không ghi đè
async function luckyFillAreas({ data, keys, list, select, version }) {
    const started = version();
    let filled = 0;
    for (const key of keys) {
        const found = data[key] && list(key).find((a) => a.areaCode === data[key].id);
        if (!found || version() !== started) break;
        await select(key, found);
        filled += 1;
    }
    return filled;
}

async function luckyShareLocation({ geolocation, fetchFn, keys, list, select, version }) {
    const started = version();
    const position = await luckyPosition(geolocation);
    const data = position && version() === started ? await luckyReverse(fetchFn, position) : null;
    const filled = data && version() === started ? await luckyFillAreas({ data, keys, list, select, version }) : 0;
    if (filled) return 'filled';
    return version() === started ? 'unavailable' : 'silent';
}

if (typeof module !== 'undefined') module.exports = { luckyShareLocation, luckyFillAreas, luckyReverse };
