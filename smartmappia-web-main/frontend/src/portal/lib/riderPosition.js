export function latestPosition(previous, fix, etaMinutes) {
  const lat = Number(fix?.lat);
  const lng = Number(fix?.lng);
  const time = Date.parse(fix?.at);
  if (fix?.lat == null || fix.lng == null || !Number.isFinite(time) ||
      !Number.isFinite(lat) || !Number.isFinite(lng) ||
      Math.abs(lat) > 90 || Math.abs(lng) > 180 ||
      (previous && Date.parse(previous.at) > time)) return previous;
  return { ...fix, lat, lng, etaMinutes: etaMinutes ?? null };
}
