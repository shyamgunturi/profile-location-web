import { COUNTRIES, MAP_H, MAP_W, project } from "./world.js";
import { PEOPLE } from "./people.js";
import { availability, bestSlots, byDistance, fmtOffset, haversine, isDaylight, terminator, tzOffsetMinutes } from "./geo.js";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const TEAM_C = { Platform: "#2a9d8f", AI: "#ff6b4a", Product: "#7b5c8c", Insights: "#d9a521", Growth: "#264653" };
const MY_TZ = Intl.DateTimeFormat().resolvedOptions().timeZone;
const VIEWS = { world: [0, 0, MAP_W, MAP_H], europe: [440, 60, 190, 112], uk: [460, 78, 52, 32] };
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } },
};

const state = {
  team: "All", q: "", view: "world", focus: null,
  me: store.get("teammap-me", null), // { lat, lon, label }
  picked: new Set(store.get("teammap-picked", ["amara", "priya", "kavya", "marcus"])),
  date: nextWeekday(),
};

function nextWeekday() {
  const d = new Date();
  do d.setDate(d.getDate() + 1); while ([0, 6].includes(d.getDay()));
  return d.toLocaleDateString("en-CA");
}
const initials = (n) => n.split(" ").map((w) => w[0]).slice(0, 2).join("");
const fmtLocal = (t, tz = MY_TZ, opts = {}) => new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", ...opts }).format(new Date(t));
const isWorking = (p, now = new Date()) => {
  const wd = new Intl.DateTimeFormat("en-GB", { timeZone: p.tz, weekday: "short" }).format(now);
  if (wd === "Sat" || wd === "Sun") return false;
  const [h, m] = fmtLocal(now, p.tz, { hourCycle: "h23" }).split(":").map(Number);
  const x = h + m / 60;
  return x >= p.hours[0] && x < p.hours[1];
};

/* ---------- map ---------- */
const graticule = () => {
  let d = "";
  for (let lon = -180; lon <= 180; lon += 30) { const [x] = project(lon, 0); d += `M${x},0V${MAP_H}`; }
  for (let lat = -60; lat <= 80; lat += 20) { const [, y] = project(0, lat); d += `M0,${y}H${MAP_W}`; }
  return `<path class="graticule" d="${d}"/>`;
};
const LAND = COUNTRIES.map(([id, , d]) => `<path class="land" d="${d}"><title>${id}</title></path>`).join("");

function nightPath(now) {
  const { pts, darkPole } = terminator(now, 2);
  const yEdge = darkPole === "south" ? MAP_H + 5 : -5;
  const line = pts.map(([lon, lat]) => project(lon, Math.max(-58, Math.min(84, lat)))).map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join("L");
  return `M-5,${yEdge}L${line}L${MAP_W + 5},${yEdge}Z`;
}

function renderMap() {
  const now = new Date();
  const [vx, vy, vw] = VIEWS[state.view];
  const k = vw / MAP_W; // pin scale follows zoom
  const { subsolar } = terminator(now, 6);
  const [sx, sy] = project(subsolar[1], subsolar[0]);
  const vis = visiblePeople();
  const me = state.me ? project(state.me.lon, state.me.lat) : null;
  $("map").setAttribute("viewBox", VIEWS[state.view].join(" "));
  $("map").innerHTML = `
    <rect x="-10" y="-10" width="${MAP_W + 20}" height="${MAP_H + 20}" fill="var(--sea)"/>
    ${graticule()}${LAND}
    <path class="night" d="${nightPath(now)}"/>
    <circle class="sun" cx="${sx}" cy="${sy}" r="${7 * k}"><title>Sun overhead</title></circle>
    ${me && state.focus ? (() => { const p = PEOPLE.find((x) => x.id === state.focus); const [x, y] = project(p.lon, p.lat); return `<line class="link" x1="${me[0]}" y1="${me[1]}" x2="${x}" y2="${y}"/>`; })() : ""}
    ${vis.map((p) => {
      const [x, y] = project(p.lon, p.lat);
      const c = TEAM_C[p.team];
      return `<g class="pin ${state.picked.has(p.id) ? "sel" : ""}" data-id="${p.id}" tabindex="0" role="button" aria-label="${esc(p.name)}, ${esc(p.city)}">
        <circle class="halo" cx="${x}" cy="${y}" r="${(state.focus === p.id ? 16 : 10) * k}" fill="${c}"/>
        <circle class="dot" cx="${x}" cy="${y}" r="${5 * k}" fill="${c}" stroke="#fff" stroke-width="1.5"/></g>`;
    }).join("")}
    ${me ? `<g><circle class="you-pin" cx="${me[0]}" cy="${me[1]}" r="${5 * k}"/><circle cx="${me[0]}" cy="${me[1]}" r="${9 * k}" fill="none" stroke="var(--ink)" stroke-width="1.2" vector-effect="non-scaling-stroke"/></g>` : ""}`;
  $("utc").textContent = `UTC ${fmtLocal(now, "UTC")} · shaded area is night right now`;
}

$("map").addEventListener("mousemove", (e) => {
  const g = e.target.closest(".pin"), tip = $("pin-tip");
  if (!g) { tip.hidden = true; return; }
  const p = PEOPLE.find((x) => x.id === g.dataset.id), r = $("map").parentElement.getBoundingClientRect();
  tip.innerHTML = `<b>${esc(p.name)}</b> · ${esc(p.city)} · ${fmtLocal(Date.now(), p.tz)} ${isDaylight([p.lat, p.lon]) ? "☀︎" : "☾"}`;
  tip.style.left = `${e.clientX - r.left}px`; tip.style.top = `${e.clientY - r.top}px`; tip.hidden = false;
});
$("map").addEventListener("mouseleave", () => ($("pin-tip").hidden = true));
$("map").addEventListener("click", (e) => { const g = e.target.closest(".pin"); if (g) focusPerson(g.dataset.id, true); });
$("map").addEventListener("keydown", (e) => { const g = e.target.closest(".pin"); if (g && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); focusPerson(g.dataset.id, true); } });
document.querySelector(".seg").addEventListener("click", (e) => {
  const b = e.target.closest("[data-view]"); if (!b) return;
  state.view = b.dataset.view;
  document.querySelectorAll("[data-view]").forEach((x) => x.classList.toggle("on", x === b));
  renderMap();
});

/* ---------- people ---------- */
function visiblePeople() {
  const n = state.q.trim().toLowerCase();
  return PEOPLE.filter((p) => (state.team === "All" || p.team === state.team) &&
    (!n || [p.name, p.city, p.country, p.role, ...p.skills].some((s) => s.toLowerCase().includes(n))));
}

function renderPeople() {
  const now = new Date();
  let list = visiblePeople();
  if (state.me) list = byDistance(list, [state.me.lat, state.me.lon]);
  $("count").textContent = `${list.length} of ${PEOPLE.length} · ${PEOPLE.filter((p) => isWorking(p, now)).length} working now`;
  $("teams").innerHTML = ["All", ...Object.keys(TEAM_C)].map((t) => `<button data-team="${t}" class="${t === state.team ? "on" : ""}">${t}</button>`).join("");
  $("people").innerHTML = list.length ? list.map((p) => {
    const off = tzOffsetMinutes(p.tz, now) - tzOffsetMinutes(MY_TZ, now);
    const rel = off === 0 ? "same time as you" : `${Math.abs(off / 60)}h ${off > 0 ? "ahead" : "behind"}`;
    return `<li class="person ${state.focus === p.id ? "focus" : ""}" data-id="${p.id}">
      <input type="checkbox" data-pick="${p.id}" ${state.picked.has(p.id) ? "checked" : ""} aria-label="Include ${esc(p.name)} in meeting planner">
      <span class="avatar" style="background:${TEAM_C[p.team]}">${initials(p.name)}<span class="st ${isWorking(p, now) ? "on" : "off"}" title="${isWorking(p, now) ? "Working hours now" : "Outside working hours"}"></span></span>
      <div><h3>${esc(p.name)}</h3><p>${esc(p.role)} · ${esc(p.city)}, ${esc(p.country)}</p>
        <div class="skills">${p.skills.map((s) => `<span>${esc(s)}</span>`).join("")}</div>
        ${p.km !== undefined ? `<span class="dist">${Math.round(p.km).toLocaleString("en-GB")} km · ${Math.round(p.miles).toLocaleString("en-GB")} mi from you</span>` : ""}</div>
      <div class="time"><b>${fmtLocal(now, p.tz)}</b><small>${fmtOffset(tzOffsetMinutes(p.tz, now))}</small><small>${rel}</small></div></li>`;
  }).join("") : `<li class="empty">No one matches.</li>`;
}

function focusPerson(id, scroll) {
  state.focus = state.focus === id ? null : id;
  renderMap(); renderPeople();
  if (scroll && state.focus) document.querySelector(`.person[data-id="${id}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
}

$("people").addEventListener("click", (e) => {
  const cb = e.target.closest("[data-pick]");
  if (cb) {
    cb.checked ? state.picked.add(cb.dataset.pick) : state.picked.delete(cb.dataset.pick);
    store.set("teammap-picked", [...state.picked]); renderMap(); renderPlanner(); return;
  }
  const li = e.target.closest(".person"); if (li) focusPerson(li.dataset.id, false);
});
$("teams").addEventListener("click", (e) => { const b = e.target.closest("[data-team]"); if (b) { state.team = b.dataset.team; renderPeople(); renderMap(); } });
$("q").addEventListener("input", (e) => { state.q = e.target.value; renderPeople(); renderMap(); });

/* ---------- you ---------- */
function setMe(me) { state.me = me; store.set("teammap-me", me); $("you-label").textContent = me ? `You: ${me.label}` : ""; renderMap(); renderPeople(); }
$("pc-go").addEventListener("click", async () => {
  const v = $("pc").value.trim(); if (!v) return;
  $("you-label").textContent = "Looking up…";
  try {
    const r = await fetch(`https://api.postcodes.io/postcodes/${encodeURIComponent(v)}`);
    if (!r.ok) { $("you-label").textContent = "Postcode not found"; return; }
    const j = (await r.json()).result;
    setMe({ lat: j.latitude, lon: j.longitude, label: `${j.postcode}, ${j.admin_district}` });
  } catch { $("you-label").textContent = "Postcode service unavailable"; }
});
$("pc").addEventListener("keydown", (e) => { if (e.key === "Enter") $("pc-go").click(); });
$("geo").addEventListener("click", () => {
  if (!navigator.geolocation) { $("you-label").textContent = "Location not available"; return; }
  navigator.geolocation.getCurrentPosition(
    (p) => setMe({ lat: p.coords.latitude, lon: p.coords.longitude, label: "your location" }),
    () => ($("you-label").textContent = "Location permission denied"));
});

/* ---------- planner ---------- */
function renderPlanner() {
  $("my-tz").textContent = `${MY_TZ.replace(/_/g, " ")} (${fmtOffset(tzOffsetMinutes(MY_TZ))})`;
  const ppl = PEOPLE.filter((p) => state.picked.has(p.id));
  if (ppl.length < 2) { $("planner").innerHTML = `<p class="empty">Tick at least two people in the team list.</p>`; return; }
  const dow = new Date(state.date + "T12:00:00Z").getUTCDay();
  // Slots across the chosen date in *your* time zone: 48 half-hours from your local midnight.
  const startUtc = Date.parse(state.date + "T00:00:00Z") - tzOffsetMinutes(MY_TZ, new Date(state.date + "T12:00:00Z")) * 60e3;
  const all = availability(ppl, state.date);
  const slots = all.filter((s) => s.t >= startUtc && s.t < startUtc + 24 * 3600e3);
  const best = bestSlots(slots);
  const heat = slots.map((s) => {
    const a = s.n / ppl.length;
    const bg = s.n === 0 ? "var(--bg)" : s.n === ppl.length ? "#22a06b" : `rgba(255,107,74,${0.2 + a * 0.7})`;
    return `<i style="background:${bg}" title="${fmtLocal(s.t)}: ${s.n} of ${ppl.length} working"></i>`;
  }).join("");
  const axis = Array.from({ length: 12 }, (_, i) => `<span>${String(i * 2).padStart(2, "0")}:00</span>`).join("");
  const full = best.max === ppl.length;
  $("planner").innerHTML = `
    <div class="heat" aria-label="Availability by half hour">${heat}</div><div class="heat-axis">${axis}</div>
    <p class="verdict ${full ? "good" : "part"}">${[0, 6].includes(dow) ? "That’s a weekend, so no one is working." :
      full ? `✓ Everyone is working at the same time on ${new Date(state.date + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}.`
        : best.max ? `No time works for all ${ppl.length}. The best you can do is ${best.max} of ${ppl.length} at once.` : "No overlap at all on this day."}</p>
    <div class="slots">${best.runs.slice(0, 3).map((r) => `
      <div class="slot"><b>${fmtLocal(r.from)} – ${fmtLocal(r.to)}</b> your time · ${Math.round((r.to - r.from) / 60000)} min
        <div class="locals">${ppl.map((p) => `<span>${r.who.includes(p.id) ? "✓" : "✗"} ${esc(p.name.split(" ")[0])}: ${fmtLocal(r.from, p.tz)}–${fmtLocal(r.to, p.tz)}</span>`).join("")}</div></div>`).join("")}</div>`;
}
$("date").value = state.date;
$("date").addEventListener("change", (e) => { if (e.target.value) { state.date = e.target.value; renderPlanner(); } });
$("pick-all").addEventListener("click", () => { state.picked = new Set(visiblePeople().map((p) => p.id)); store.set("teammap-picked", [...state.picked]); renderPeople(); renderMap(); renderPlanner(); });
$("pick-none").addEventListener("click", () => { state.picked.clear(); store.set("teammap-picked", []); renderPeople(); renderMap(); renderPlanner(); });

/* ---------- legend + boot ---------- */
$("legend").innerHTML = Object.entries(TEAM_C).map(([t, c]) => `<span><i style="background:${c}"></i>${t}</span>`).join("") + `<span><i class="nightkey"></i>Night</span><span>☀︎ Sun overhead</span>`;
if (state.me) $("you-label").textContent = `You: ${state.me.label}`;
renderMap(); renderPeople(); renderPlanner();
setInterval(() => { renderMap(); renderPeople(); }, 60_000);
void haversine;
