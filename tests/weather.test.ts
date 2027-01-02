import { describe, expect, it } from "vitest";
import raw from "./fixtures/open-meteo-hamburg-2026-10-25.json";
import { describeWeather, fromOpenMeteo, inFetchWindow, liveWeather, toRows, weatherAt, weatherFetchStart, weatherLine } from "../src/lib/live/weather";

// Real answer of the Open-Meteo historical forecast for the Hamburg course centre on race day (icon_seamless, 15 min).
const series = fromOpenMeteo(raw, { model: "icon_seamless" });
const start = Date.parse("2026-10-25T08:45:00Z");

describe("fromOpenMeteo", () => {
  it("keeps the whole day in 15 min steps", () => {
    expect(series.start).toBe(Date.parse("2026-10-25T00:00:00Z") / 1000);
    expect(series.step).toBe(900);
    expect(series.temp).toHaveLength(96);
    expect(series.source).toBe("Open-Meteo");
    expect(series.model).toBe("icon_seamless");
  });

  it("rejects an answer without 15 min values", () => {
    expect(() => fromOpenMeteo({ latitude: 1, longitude: 2 }, { model: "x" })).toThrow(/minutely_15/);
  });
});

describe("weatherAt", () => {
  it("gives the race start value of the fixture", () => {
    const w = weatherAt(series, start)!;
    expect(w.temp).toBe(11.2);
    expect(w.feels).toBe(8.2);
    expect(w.wind).toBe(16.6);
    expect(w.code).toBe(3);
    expect(w.day).toBe(true);
    expect(w.at).toBe(start);
  });

  it("keeps the value of the step until the next one starts", () => {
    expect(weatherAt(series, start + 14 * 60_000)!.at).toBe(start);
    expect(weatherAt(series, start + 15 * 60_000)!.at).toBe(start + 15 * 60_000);
  });

  it("returns null outside the day", () => {
    expect(weatherAt(series, Date.parse("2026-10-24T23:59:00Z"))).toBeNull();
    expect(weatherAt(series, Date.parse("2026-10-26T00:00:00Z"))).toBeNull();
  });

  it("returns null for a step without temperature", () => {
    const gap = { ...series, temp: series.temp.map((v, i) => (i === 35 ? null : v)) };
    expect(weatherAt(gap, start)).toBeNull();
  });
});

describe("describeWeather", () => {
  it("names WMO codes in German with a fitting icon", () => {
    expect(describeWeather(0, true)).toEqual({ label: "klar", icon: "sun" });
    expect(describeWeather(0, false)).toEqual({ label: "klar", icon: "moon" });
    expect(describeWeather(2, true)).toEqual({ label: "teils bewölkt", icon: "cloud-sun" });
    expect(describeWeather(3, true)).toEqual({ label: "bedeckt", icon: "cloud" });
    expect(describeWeather(61, true)).toEqual({ label: "leichter Regen", icon: "cloud-rain" });
    expect(describeWeather(80, true)).toEqual({ label: "Regenschauer", icon: "cloud-rain" });
    expect(describeWeather(95, true)).toEqual({ label: "Gewitter", icon: "cloud-lightning" });
  });

  it("falls back to a plain cloud for unknown codes", () => {
    expect(describeWeather(42, true)).toEqual({ label: "bewölkt", icon: "cloud" });
  });
});

describe("weatherLine", () => {
  it("rounds for the HUD", () => {
    expect(weatherLine(weatherAt(series, start)!)).toEqual({ temp: "11 °C", label: "bedeckt", wind: "Wind 17 km/h" });
  });
});

describe("live weather (031)", () => {
  const startMs = Date.parse("2027-03-14T07:30:00Z");
  const H = 3_600_000;
  const rows = toRows(fromOpenMeteo(raw, { model: "icon_seamless" }), "barcelona-2027", "2027-03-14T05:00:00Z");

  it("uses a leftover rehearsal start only while that run could still be going", () => {
    const planned = "2027-03-14T07:30:00Z";
    const rehearsal = "2027-03-10T08:00:00Z";
    const during = Date.parse("2027-03-10T10:00:00Z");
    const later = Date.parse("2027-03-12T08:00:00Z");
    expect(weatherFetchStart(planned, rehearsal, during)).toBe(Date.parse(rehearsal));
    expect(weatherFetchStart(planned, rehearsal, later)).toBe(Date.parse(planned));
    expect(weatherFetchStart(planned, "2027-03-14T07:32:00Z", Date.parse("2027-03-14T09:00:00Z"))).toBe(Date.parse("2027-03-14T07:32:00Z"));
  });

  it("fetches from two days before the start until six hours after", () => {
    expect(inFetchWindow(startMs, startMs - 49 * H)).toBe(false);
    expect(inFetchWindow(startMs, startMs - 47 * H)).toBe(true);
    expect(inFetchWindow(startMs, startMs + 5 * H)).toBe(true);
    expect(inFetchWindow(startMs, startMs + 7 * H)).toBe(false);
  });

  it("turns a series into one row per step for the weather table", () => {
    expect(rows).toHaveLength(96);
    expect(rows[35]).toEqual({ race_slug: "barcelona-2027", valid_at: "2026-10-25T08:45:00.000Z", model: "icon_seamless", temp: 11.2, feels: 8.2, precip: 0, wind: 16.6, dir: 221, code: 3, is_day: true, fetched_at: "2027-03-14T05:00:00Z" });
  });

  // The fixture is Hamburg race day, so the "start" for picking is 08:45 UTC that day.
  const hhStart = Date.parse("2026-10-25T08:45:00Z");
  const fetched = (iso: string) => rows.map((r) => ({ ...r, fetched_at: iso }));

  it("before the start: the forecast for the start time", () => {
    const now = hhStart - 3 * H;
    const w = liveWeather(fetched(new Date(now - 10 * 60_000).toISOString()), now, hhStart, null)!;
    expect(w.mode).toBe("start");
    expect(w.weather.at).toBe(hhStart);
    expect(w.weather.temp).toBe(11.2);
  });

  it("during the race: the step of now", () => {
    const now = hhStart + H + 5 * 60_000;
    const w = liveWeather(fetched(new Date(now - 20 * 60_000).toISOString()), now, hhStart, null)!;
    expect(w.mode).toBe("now");
    expect(w.weather.at).toBe(hhStart + H);
  });

  it("nothing when the values are stale, missing or the race is over", () => {
    const now = hhStart + H;
    expect(liveWeather(fetched(new Date(now - 46 * 60_000).toISOString()), now, hhStart, null)).toBeNull();
    expect(liveWeather([], now, hhStart, null)).toBeNull();
    expect(liveWeather(fetched(new Date(now).toISOString()), now, hhStart, hhStart + 30 * 60_000)).toBeNull();
    // Before the start a forecast may be older, but not older than three hours.
    expect(liveWeather(fetched(new Date(hhStart - 6 * H).toISOString()), hhStart - 2 * H, hhStart, null)).toBeNull();
  });
});
