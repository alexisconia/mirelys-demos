import { randomBytes } from "node:crypto";
import { ELASTICITY, HOTELS, MAX_DISCOUNT, OCCUPANCY, REVENUE } from "./data.js";

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Accepte "2026-W51", "W51", "S51", "51", "semaine 51" ou une date "2026-12-15". */
export function parseWeek(input: unknown): Result<string> {
  if (input === undefined || input === null || input === "") return { ok: true, value: "2026-W51" };
  if (typeof input !== "string" && typeof input !== "number") {
    return { ok: false, error: "La semaine doit être du texte, par exemple « 2026-W51 »." };
  }
  const text = String(input).trim();
  const date = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  let week: number | undefined;
  if (date) {
    week = isoWeek(new Date(Date.UTC(+date[1], +date[2] - 1, +date[3])));
  } else {
    const m = /(\d{1,2})\s*$/.exec(text);
    if (m) week = Number(m[1]);
  }
  if (!week) return { ok: false, error: `Semaine non reconnue : « ${text} ». Exemple : 2026-W51.` };
  const key = `2026-W${String(week).padStart(2, "0")}`;
  if (!OCCUPANCY[key]) {
    return { ok: false, error: `Pas de données pour ${key}. Semaines disponibles : ${Object.keys(OCCUPANCY).join(", ")}.` };
  }
  return { ok: true, value: key };
}

function isoWeek(d: Date): number {
  const t = new Date(d);
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

function previousWeek(key: string): string {
  const n = Number(key.slice(-2)) - 1;
  return `2026-W${String(n).padStart(2, "0")}`;
}

export function findHotel(input: unknown): Result<(typeof HOTELS)[number]> {
  if (typeof input !== "string" || !input.trim()) return { ok: false, error: "Indiquez un hôtel." };
  const q = input.trim().toLowerCase();
  const hotel = HOTELS.find((h) => h.id === q || h.name.toLowerCase() === q || h.name.toLowerCase().includes(q));
  return hotel ? { ok: true, value: hotel } : { ok: false, error: `Hôtel inconnu : « ${input} ».` };
}

export function parseDiscount(input: unknown): Result<number> {
  const n = typeof input === "string" ? Number(input) : input;
  if (typeof n !== "number" || !Number.isFinite(n) || n < 0 || n > MAX_DISCOUNT) {
    return { ok: false, error: `La remise doit être un nombre entre 0 et ${MAX_DISCOUNT} %.` };
  }
  return { ok: true, value: n };
}

export interface HotelOccupancy {
  id: string;
  name: string;
  brand: string;
  occupancy: number;
  previous: number | null;
  delta: number | null;
}

export interface OccupancyData {
  week: string;
  label: string;
  hotels: HotelOccupancy[];
  average: number;
  assumption: string;
}

export function weekLabel(key: string): string {
  const labels: Record<string, string> = {
    "2026-W50": "semaine du 7 décembre",
    "2026-W51": "semaine du 14 décembre",
    "2026-W52": "semaine du 21 décembre",
  };
  return labels[key] ?? key;
}

export function getOccupancy(week: string): OccupancyData {
  const current = OCCUPANCY[week];
  const prev = OCCUPANCY[previousWeek(week)];
  const hotels = HOTELS.map((h) => {
    const occupancy = current[h.id];
    const previous = prev?.[h.id] ?? null;
    return {
      id: h.id,
      name: h.name,
      brand: h.brand,
      occupancy,
      previous,
      delta: previous === null ? null : occupancy - previous,
    };
  });
  return {
    week,
    label: weekLabel(week),
    hotels,
    average: round1(hotels.reduce((s, h) => s + h.occupancy, 0) / hotels.length),
    assumption: `Hypothèse fictive : +${String(ELASTICITY).replace(".", ",")} point d'occupation par point de remise.`,
  };
}

export function occupancyText(d: OccupancyData): string {
  const parts = [...d.hotels]
    .sort((a, b) => b.occupancy - a.occupancy)
    .map((h) => `${h.name} ${h.occupancy} %`);
  const low = d.hotels.reduce((a, b) => (a.occupancy <= b.occupancy ? a : b));
  return `Occupation ${d.label} (${d.week}) : ${parts.join(", ")}. Moyenne ${fmt(d.average)} %. Point faible : ${low.name}.`;
}

export interface SimulationData extends OccupancyData {
  hotelId: string;
  discountPct: number;
  baseOccupancy: number;
  projectedOccupancy: number;
  revenueIndex: number;
}

/** Simule une offre : l'occupation de l'hôtel monte, le prix baisse. Indice de revenu base 100. */
export function simulateOffer(week: string, hotelId: string, discountPct: number): SimulationData {
  const base = getOccupancy(week);
  const target = base.hotels.find((h) => h.id === hotelId)!;
  const projected = Math.min(100, round1(target.occupancy + ELASTICITY * discountPct));
  const revenueIndex = Math.round((projected * (1 - discountPct / 100) * 100) / target.occupancy);
  const hotels = base.hotels.map((h) => (h.id === hotelId ? { ...h, occupancy: projected } : h));
  return {
    ...base,
    hotels,
    average: round1(hotels.reduce((s, h) => s + h.occupancy, 0) / hotels.length),
    hotelId,
    discountPct,
    baseOccupancy: target.occupancy,
    projectedOccupancy: projected,
    revenueIndex,
  };
}

export function publishOffer(week: string, hotelId: string, discountPct: number) {
  const sim = simulateOffer(week, hotelId, discountPct);
  const offerId = `OFF-${week.slice(-3)}-${hotelId.split("-").pop()!.toUpperCase()}-${randomBytes(2).toString("hex").toUpperCase()}`;
  return { ...sim, offerId, publishedAt: new Date().toISOString(), status: "publiée (simulation)" };
}

export function getRevenueReport(week: string): Result<RevenueReport> {
  const data = REVENUE[week];
  if (!data) return { ok: false, error: `Pas de rapport de revenu pour ${week}. Disponible : ${Object.keys(REVENUE).join(", ")}.` };
  const occ = getOccupancy(week);
  const hotels = HOTELS.map((h) => ({
    id: h.id,
    name: h.name,
    revenue: data[h.id].revenue,
    budget: data[h.id].budget,
    gapPct: round1(((data[h.id].revenue - data[h.id].budget) / data[h.id].budget) * 100),
  }));
  const revenue = hotels.reduce((s, h) => s + h.revenue, 0);
  const budget = hotels.reduce((s, h) => s + h.budget, 0);
  return {
    ok: true,
    value: {
      week,
      label: weekLabel(week),
      revenue,
      budget: round1(budget),
      gapPct: round1(((revenue - budget) / budget) * 100),
      occupancy: 71,
      averageOccupancyFromHotels: occ.average,
      hotels,
    },
  };
}

export interface RevenueReport {
  week: string;
  label: string;
  revenue: number;
  budget: number;
  gapPct: number;
  occupancy: number;
  averageOccupancyFromHotels: number;
  hotels: { id: string; name: string; revenue: number; budget: number; gapPct: number }[];
}

export const fmt = (n: number) => String(n).replace(".", ",");
