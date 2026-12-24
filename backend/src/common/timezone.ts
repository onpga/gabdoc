/** Fuseau métier GabDoc — persistance UTC, calculs créneaux en Libreville. */
export const BUSINESS_TZ = 'Africa/Libreville';
const OFFSET_MS = 60 * 60 * 1000; // UTC+1, pas de DST

export function librevilleParts(date: Date = new Date()) {
  const ms = date.getTime() + OFFSET_MS;
  const d = new Date(ms);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth(),
    day: d.getUTCDate(),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
  };
}

/** Début de journée (00:00) à Libreville, en instant UTC. */
export function startOfDayLibreville(from: Date = new Date()) {
  const p = librevilleParts(from);
  const utcMs = Date.UTC(p.year, p.month, p.day, 0, 0, 0) - OFFSET_MS;
  return new Date(utcMs);
}

export function librevilleLocalToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
) {
  return new Date(Date.UTC(year, month, day, hour, minute, 0) - OFFSET_MS);
}