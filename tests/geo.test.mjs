import { test } from "node:test";
import assert from "node:assert/strict";
import { availability, bestSlots, byDistance, fmtOffset, haversine, kmToMiles, sharedWindow, tzOffsetMinutes, zonedToUtc } from "../src/geo.js";
import { PEOPLE } from "../src/people.js";

const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} not within ${tol} of ${b}`);
const LONDON = [51.5074, -0.1278], EDINBURGH = [55.9533, -3.1883], NYC = [40.7128, -74.006], SYDNEY = [-33.8688, 151.2093];

test("great-circle distances match published values", () => {
  near(haversine(LONDON, EDINBURGH), 534, 3);
  near(haversine(LONDON, NYC), 5570, 15);
  near(haversine(LONDON, SYDNEY), 16994, 30);
  near(kmToMiles(100), 62.14, 0.01);
  assert.equal(haversine(LONDON, LONDON), 0);
});

test("sorting by distance", () => {
  const ppl = [{ id: "ny", lat: NYC[0], lon: NYC[1] }, { id: "ed", lat: EDINBURGH[0], lon: EDINBURGH[1] }];
  assert.deepEqual(byDistance(ppl, LONDON).map((p) => p.id), ["ed", "ny"]);
});

test("time-zone offsets follow daylight saving", () => {
  assert.equal(tzOffsetMinutes("Europe/London", new Date("2026-12-07T12:00:00Z")), 0);
  assert.equal(tzOffsetMinutes("Europe/London", new Date("2026-07-07T12:00:00Z")), 60);
  assert.equal(tzOffsetMinutes("Asia/Kolkata", new Date("2026-12-07T12:00:00Z")), 330);
  assert.equal(tzOffsetMinutes("America/New_York", new Date("2026-12-07T12:00:00Z")), -300);
  assert.equal(tzOffsetMinutes("Australia/Sydney", new Date("2026-12-07T12:00:00Z")), 660);
  assert.equal(fmtOffset(330), "UTC+5:30");
  assert.equal(fmtOffset(-300), "UTC−5");
});

test("local wall time to UTC", () => {
  assert.equal(new Date(zonedToUtc("2026-12-07", 9, "America/New_York")).toISOString(), "2026-12-07T14:00:00.000Z");
  assert.equal(new Date(zonedToUtc("2026-07-07", 9, "Europe/London")).toISOString(), "2026-07-07T08:00:00.000Z");
  assert.equal(new Date(zonedToUtc("2026-12-07", 9, "Asia/Kolkata")).toISOString(), "2026-12-07T03:30:00.000Z");
});

test("shared working window", () => {
  const ldn = { id: "l", tz: "Europe/London" }, ny = { id: "n", tz: "America/New_York" }, blr = { id: "b", tz: "Asia/Kolkata" };
  const w = sharedWindow([ldn, ny], "2026-12-07");
  assert.equal(new Date(w[0]).toISOString(), "2026-12-07T14:00:00.000Z");
  assert.equal(new Date(w[1]).toISOString(), "2026-12-07T17:30:00.000Z");
  assert.equal(sharedWindow([ldn, ny, blr], "2026-12-07"), null); // no full overlap across 3 continents
  // London + Bengaluru overlap 09:00–12:00 UTC (IST 14:30–17:30)
  const lb = sharedWindow([ldn, blr], "2026-12-07");
  assert.equal(new Date(lb[0]).toISOString(), "2026-12-07T09:00:00.000Z");
  assert.equal(new Date(lb[1]).toISOString(), "2026-12-07T12:00:00.000Z");
});

test("availability heatmap and best slots", () => {
  const ppl = [{ id: "l", tz: "Europe/London" }, { id: "n", tz: "America/New_York" }, { id: "b", tz: "Asia/Kolkata" }];
  const slots = availability(ppl, "2026-12-07");
  const best = bestSlots(slots);
  assert.equal(best.max, 2);
  assert.ok(best.runs.length >= 2);
  // Weekends are unavailable
  assert.equal(Math.max(...availability(ppl, "2026-12-05").filter((s) => new Date(s.t).getUTCDay() === 6).map((s) => s.n)), 0);
});

test("team data is valid", () => {
  for (const p of PEOPLE) {
    assert.ok(p.lat >= -90 && p.lat <= 90 && p.lon >= -180 && p.lon <= 180, p.name);
    assert.doesNotThrow(() => tzOffsetMinutes(p.tz), p.tz);
  }
  assert.equal(new Set(PEOPLE.map((p) => p.id)).size, PEOPLE.length);
});

import { isDaylight, subsolar } from "../src/geo.js";
test("sun position and daylight", () => {
  // June solstice: sun near 23.4°N; December solstice: near 23.4°S.
  near(subsolar(new Date("2026-06-21T12:00:00Z"))[0], 23.44, 0.1);
  near(subsolar(new Date("2026-12-21T12:00:00Z"))[0], -23.44, 0.1);
  // At 12:00 UTC the sun is overhead near Greenwich (within the equation of time, < 4.5°).
  near(subsolar(new Date("2026-03-20T12:00:00Z"))[1], 0, 4.5);
  assert.equal(isDaylight([51.5, -0.13], new Date("2026-12-07T12:00:00Z")), true);   // London noon
  assert.equal(isDaylight([51.5, -0.13], new Date("2026-12-07T22:00:00Z")), false);  // London night
  assert.equal(isDaylight([-33.87, 151.21], new Date("2026-12-07T01:00:00Z")), true); // Sydney midday
});
