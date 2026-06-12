/**
 * Вычисляет расстояние между двумя GPS-точками по формуле Haversine.
 * @returns расстояние в метрах
 */
export function haversineDistance(lat1, lon1, lat2, lon2) {
  const R = 6371000
  const toRad = (deg) => deg * (Math.PI / 180)

  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))

  return R * c
}

function dmsToDecimal(dmsStr) {
  if (!dmsStr) return NaN;
  const match = dmsStr.match(/(\d+)\s*°\s*(\d+)\s*'\s*(\d+(?:\.\d+)?)\s*"\s*([NSEWnsew]?)/);
  if (match) {
    const deg = parseFloat(match[1]);
    const min = parseFloat(match[2]);
    const sec = parseFloat(match[3]);
    const dir = match[4].toUpperCase();
    let decimal = deg + min / 60 + sec / 3600;
    if (dir === 'S' || dir === 'W') {
      decimal = -decimal;
    }
    return decimal;
  }
  return NaN;
}

/**
 * Парсит строку GPS-координат из БД в объект { lat, lng }.
 * Поддерживает форматы: "44°25'59\"N 51°08'15\"E" и "43.345, 51.123"
 */
export function parseGpsCoordinates(gpsString) {
  if (!gpsString || typeof gpsString !== 'string') return null;

  // Check if it looks like DMS format
  if (gpsString.includes('°') || gpsString.includes("'") || gpsString.includes('"')) {
    const parts = gpsString.split(/\s+/).filter(p => p.trim() !== '');
    if (parts.length >= 2) {
      const lat = dmsToDecimal(parts[0]);
      const lng = dmsToDecimal(parts[1]);
      if (!isNaN(lat) && !isNaN(lng)) {
        return { lat, lng };
      }
    }
  }

  // Fallback to decimal format
  const cleaned = gpsString.replace(/[a-zA-Zа-яА-Я]/g, '').replace(/[()]/g, '').trim();
  const parts = cleaned.split(/[,;]|\s+/).filter(p => p.trim() !== '');

  if (parts.length >= 2) {
    const lat = parseFloat(parts[0].trim());
    const lng = parseFloat(parts[1].trim());

    if (!isNaN(lat) && !isNaN(lng)) {
      return { lat, lng };
    }
  }

  return null;
}

