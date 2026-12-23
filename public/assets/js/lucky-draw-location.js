// B.I-4.3 BG-6 (AC-11/AC-12, LAND-BR11): "Chia sẻ vị trí" -> tự điền Tỉnh/Huyện/Xã. Dùng ở trang lucky-draw và unit test.
// Kết quả: 'filled' (đã điền ít nhất một cấp) | 'unavailable' (không lấy được vị trí / ngoài vùng -> báo E-3)
//        | 'silent' (lỗi gọi API, 429, hoặc khách đã tự chọn trong lúc chờ -> không báo gì)
const LUCKY_LOCATION_TIMEOUT_MS = 5000; // AC-11: điền trong <= 5 giây

function luckyPosition(geolocation) {
    return new Promise((resolve) => {
        if (!geolocation) return resolve(null);
        geolocation.getCurrentPosition(
            (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
            () => resolve(null),
            { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 }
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
    if (!position) return 'unavailable';
    const data = await luckyReverse(fetchFn, position);
    if (!data || version() !== started) return 'silent';
    const filled = await luckyFillAreas({ data, keys, list, select, version });
    if (filled) return 'filled';
    return version() === started ? 'unavailable' : 'silent';
}

if (typeof module !== 'undefined') module.exports = { luckyShareLocation, luckyFillAreas, luckyReverse };
