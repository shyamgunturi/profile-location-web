// Pure geo and time-zone maths. Time zones use the browser's IANA database via Intl, so DST is exact.

const R_KM = 6371.0088; // mean Earth radius (IUGG)
const rad = (d) => (d * Math.PI) / 180;

/** Great-circle distance in km (haversine). */
export function haversine([lat1, lon1], [lat2, lon2]) {
  const dLat = rad(lat2 - lat1), dLon = rad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R_KM * Math.asin(Math.min(1, Math.sqrt(a)));
}

export const kmToMiles = (km) => km * 0.621371;

/** People sorted by distance from a point, each with km and miles. */
export function byDistance(people, from) {
  return people
    .map((p) => { const km = haversine(from, [p.lat, p.lon]); return { ...p, km, miles: kmToMiles(km) }; })
    .sort((a, b) => a.km - b.km);
}

/** UTC offset in minutes for a time zone at an instant (e.g. Europe/London in July = +60). */
export function tzOffsetMinutes(timeZone, date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })
    .formatToParts(date).reduce((o, p) => ((o[p.type] = p.value), o), {});
  const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  return Math.round((asUtc - Math.floor(date.getTime() / 1000) * 1000) / 60000);
}

export function fmtOffset(min) {
  const s = min < 0 ? "−" : "+", a = Math.abs(min);
  return `UTC${s}${Math.floor(a / 60)}${a % 60 ? ":" + String(a % 60).padStart(2, "0") : ""}`;
}

export function localTime(timeZone, date = new Date()) {
  return new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", weekday: "short" }).format(date);
}

/** Convert a local wall-clock time on a date in a time zone to a UTC epoch (ms). Handles DST. */
export function zonedToUtc(dateIso, hours, timeZone) {
  const [y, m, d] = dateIso.split("-").map(Number);
  const guess = Date.UTC(y, m - 1, d, 0, 0) + hours * 3600e3;
  // Two passes settle the offset even across a DST change.
  let t = guess - tzOffsetMinutes(timeZone, new Date(guess)) * 60e3;
  t = guess - tzOffsetMinutes(timeZone, new Date(t)) * 60e3;
  return t;
}

/** Each person's working window on a date, as [startMs, endMs] in UTC. */
export function workWindow(p, dateIso) {
  const [s, e] = p.hours ?? [9, 17.5];
  return [zonedToUtc(dateIso, s, p.tz), zonedToUtc(dateIso, e, p.tz)];
}

/** Intersection of everyone's working windows on a date, or null. */
export function sharedWindow(people, dateIso) {
  if (!people.length) return null;
  let lo = -Infinity, hi = Infinity;
  for (const p of people) { const [s, e] = workWindow(p, dateIso); lo = Math.max(lo, s); hi = Math.min(hi, e); }
  return hi > lo ? [lo, hi] : null;
}

/**
 * Availability heatmap: for each 30-minute slot of the UTC day (anchored on dateIso),
 * how many of the people are inside their working hours. Weekends count as unavailable.
 */
export function availability(people, dateIso, slotMin = 30) {
  const day0 = Date.UTC(...dateIso.split("-").map((v, i) => (i === 1 ? v - 1 : +v)));
  const slots = [];
  for (let t = day0 - 12 * 3600e3; t < day0 + 36 * 3600e3; t += slotMin * 60e3) {
    const here = people.filter((p) => {
      const wd = new Intl.DateTimeFormat("en-GB", { timeZone: p.tz, weekday: "short" }).format(new Date(t));
      if (wd === "Sat" || wd === "Sun") return false;
      const local = new Intl.DateTimeFormat("en-CA", { timeZone: p.tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(t));
      const [s, e] = workWindow(p, local);
      return t >= s && t + slotMin * 60e3 <= e;
    });
    slots.push({ t, n: here.length, who: here.map((p) => p.id) });
  }
  return slots;
}

/** Best meeting slots: the longest runs where the most people are available. */
export function bestSlots(slots, min = 1) {
  const max = Math.max(0, ...slots.map((s) => s.n));
  if (max < min) return { max, runs: [] };
  const runs = [];
  let start = null;
  slots.forEach((s, i) => {
    const on = s.n === max;
    if (on && start === null) start = i;
    if ((!on || i === slots.length - 1) && start !== null) {
      const end = on ? i : i - 1;
      runs.push({ from: slots[start].t, to: slots[end].t + (slots[1].t - slots[0].t), who: slots[start].who });
      start = null;
    }
  });
  return { max, runs: runs.sort((a, b) => b.to - b.from - (a.to - a.from)) };
}

/* ---------- day / night ---------- */
/** Sub-solar point [lat, lon] for an instant (NOAA approximation, accurate to ~0.1°). */
export function subsolar(date = new Date()) {
  const jd = date.getTime() / 864e5 + 2440587.5, n = jd - 2451545.0;
  const L = (280.46 + 0.9856474 * n) % 360, g = rad((357.528 + 0.9856003 * n) % 360);
  const lambda = rad(L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)), eps = rad(23.439 - 0.0000004 * n);
  const decl = Math.asin(Math.sin(eps) * Math.sin(lambda));
  const ra = Math.atan2(Math.cos(eps) * Math.sin(lambda), Math.cos(lambda));
  const eotMin = 4 * (((L - (ra * 180) / Math.PI + 540) % 360) - 180); // equation of time, minutes
  const utcMin = date.getUTCHours() * 60 + date.getUTCMinutes() + date.getUTCSeconds() / 60;
  const lon = -((utcMin + eotMin) / 4 - 180);
  return [(decl * 180) / Math.PI, ((lon + 540) % 360) - 180];
}

/** Terminator latitude at each longitude (−180..180 step), plus which pole is in darkness. */
export function terminator(date = new Date(), step = 2) {
  const [dec, slon] = subsolar(date);
  const d = rad(Math.abs(dec) < 0.01 ? 0.01 : dec);
  const pts = [];
  for (let lon = -180; lon <= 180; lon += step) {
    const lat = Math.atan(-Math.cos(rad(lon - slon)) / Math.tan(d)) * 180 / Math.PI;
    pts.push([lon, lat]);
  }
  return { pts, darkPole: dec > 0 ? "south" : "north", subsolar: [dec, slon] };
}

/** Is a point in daylight? (sun above the horizon at the location) */
export function isDaylight([lat, lon], date = new Date()) {
  const [dec, slon] = subsolar(date);
  const cosZ = Math.sin(rad(lat)) * Math.sin(rad(dec)) + Math.cos(rad(lat)) * Math.cos(rad(dec)) * Math.cos(rad(lon - slon));
  return cosZ > 0;
}
