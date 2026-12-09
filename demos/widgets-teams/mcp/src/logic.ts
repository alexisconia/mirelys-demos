import { randomBytes } from "node:crypto";
import { ELASTICITY, ELASTICITY_AFTER, ELASTICITY_THRESHOLD, HOTELS, MAX_DISCOUNT, OCCUPANCY, REVENUE } from "./data.js";

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

const round1 = (n: number) => Math.round(n * 10) / 10;

const MONTHS: Record<string, number> = {
  janvier: 1, january: 1, jan: 1, fevrier: 2, february: 2, feb: 2, fev: 2, mars: 3, march: 3, mar: 3,
  avril: 4, april: 4, apr: 4, avr: 4, mai: 5, may: 5, juin: 6, june: 6, jun: 6, juillet: 7, july: 7, jul: 7, juil: 7,
  aout: 8, august: 8, aug: 8, septembre: 9, september: 9, sep: 9, sept: 9, octobre: 10, october: 10, oct: 10,
  novembre: 11, november: 11, nov: 11, decembre: 12, december: 12, dec: 12,
};

/** Numéro de semaine ISO tiré d'un texte libre, tel qu'un modèle peut le formuler. */
function weekFromText(raw: string): number | undefined {
  const text = raw.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
  // Dates : 2026-12-15, 2026-12-15T00:00:00Z, 15/12/2026, 15/12
  let m = /(\d{4})-(\d{1,2})-(\d{1,2})/.exec(text);
  if (m) return isoWeek(new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])));
  m = /\b(\d{1,2})[/.](\d{1,2})(?:[/.](\d{2,4}))?\b/.exec(text);
  if (m) return isoWeek(new Date(Date.UTC(m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : 2026, +m[2] - 1, +m[1])));
  // « 15 décembre (2026) », « december 15 »
  m = /\b(\d{1,2})(?:er)?\s+([a-z]+)\.?(?:\s+(\d{4}))?/.exec(text);
  if (m && MONTHS[m[2]]) return isoWeek(new Date(Date.UTC(m[3] ? +m[3] : 2026, MONTHS[m[2]] - 1, +m[1])));
  m = /\b([a-z]+)\.?\s+(\d{1,2})\b/.exec(text);
  if (m && MONTHS[m[1]]) return isoWeek(new Date(Date.UTC(2026, MONTHS[m[1]] - 1, +m[2])));
  // Semaine : 2026-W51, W51, S51, « semaine 51 », « week 51 », « 51 »
  m = /(?:\bw|\bs|semaine|week|sem\.?)\s*-?\s*(\d{1,2})\b/.exec(text) ?? /^(\d{1,2})$/.exec(text);
  if (m) return Number(m[1]);
  return undefined;
}

/**
 * Accepte une semaine ISO (2026-W51, W51, S51, 51, « semaine 51 ») ou une date
 * (2026-12-15, 2026-12-15T00:00:00Z, 15/12/2026, « 15 décembre »).
 */
export function parseWeek(input: unknown): Result<string> {
  if (input === undefined || input === null || input === "") return { ok: true, value: "2026-W51" };
  if (typeof input !== "string" && typeof input !== "number") {
    return { ok: false, error: "La semaine doit être du texte, par exemple « 2026-W51 »." };
  }
  const text = String(input).trim();
  const week = weekFromText(text);
  if (!week) return { ok: false, error: `Semaine non reconnue : « ${text} ». Exemple : 2026-W51 ou 2026-12-15.` };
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
  city: string;
  lat: number;
  lon: number;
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
  availableWeeks: { week: string; label: string }[];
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
      city: h.city,
      lat: h.lat,
      lon: h.lon,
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
    availableWeeks: Object.keys(OCCUPANCY).map((k) => ({ week: k, label: weekLabel(k) })),
    assumption: `Hypothèse fictive : +${fmt(ELASTICITY)} point d'occupation par point de remise jusqu'à ${ELASTICITY_THRESHOLD} %, +${fmt(ELASTICITY_AFTER)} au-delà.`,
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
  /** Gain (ou perte) de revenu projeté sur la semaine, en k€, si le revenu de la semaine est connu. */
  revenueDeltaK: number | null;
}

/** Points d'occupation gagnés pour une remise donnée (effet décroissant au-delà du seuil). */
export function occupancyGain(discountPct: number): number {
  return ELASTICITY * Math.min(discountPct, ELASTICITY_THRESHOLD) + ELASTICITY_AFTER * Math.max(0, discountPct - ELASTICITY_THRESHOLD);
}

/** Simule une offre : l'occupation de l'hôtel monte, le prix baisse. Indice de revenu base 100. */
export function simulateOffer(week: string, hotelId: string, discountPct: number): SimulationData {
  const base = getOccupancy(week);
  const target = base.hotels.find((h) => h.id === hotelId)!;
  const projected = Math.min(100, round1(target.occupancy + occupancyGain(discountPct)));
  const revenueIndex = Math.round((projected * (1 - discountPct / 100) * 100) / target.occupancy);
  const hotels = base.hotels.map((h) => (h.id === hotelId ? { ...h, occupancy: projected } : h));
  const weekRevenue = REVENUE[week]?.[hotelId]?.revenue;
  return {
    ...base,
    hotels,
    average: round1(hotels.reduce((s, h) => s + h.occupancy, 0) / hotels.length),
    hotelId,
    discountPct,
    baseOccupancy: target.occupancy,
    projectedOccupancy: projected,
    revenueIndex,
    revenueDeltaK: weekRevenue === undefined ? null : round1((weekRevenue * (revenueIndex - 100)) / 100),
  };
}

export interface CurvePoint {
  discountPct: number;
  projectedOccupancy: number;
  revenueIndex: number;
  /** Indice non arrondi (une décimale), pour tracer une courbe lisse. */
  revenueIndexExact: number;
  average: number;
  revenueDeltaK: number | null;
}

/** Courbe complète 0..30 % en un seul appel, et la remise qui maximise l'indice de revenu. */
export function optimizeOffer(week: string, hotelId: string) {
  const curve: CurvePoint[] = [];
  for (let d = 0; d <= MAX_DISCOUNT; d++) {
    const s = simulateOffer(week, hotelId, d);
    const exact = round1((s.projectedOccupancy * (1 - d / 100) * 100) / s.baseOccupancy);
    curve.push({ discountPct: d, projectedOccupancy: s.projectedOccupancy, revenueIndex: s.revenueIndex, revenueIndexExact: exact, average: s.average, revenueDeltaK: s.revenueDeltaK });
  }
  const best = curve.reduce((a, b) => (b.revenueIndexExact > a.revenueIndexExact ? b : a));
  const base = getOccupancy(week);
  return { week, label: base.label, hotelId, baseOccupancy: curve[0].projectedOccupancy, baseAverage: base.average, curve, best, assumption: base.assumption };
}

/** Remise optimale de chaque hôtel en un appel, et potentiel total du portefeuille. */
export function optimizePortfolio(week: string) {
  const base = getOccupancy(week);
  const hotels = base.hotels.map((h) => {
    const o = optimizeOffer(week, h.id);
    return { id: h.id, name: h.name, city: h.city, brand: h.brand, occupancy: h.occupancy, best: o.best };
  });
  const known = hotels.filter((h) => h.best.revenueDeltaK !== null);
  return {
    week,
    label: base.label,
    hotels: hotels.sort((a, b) => b.best.revenueIndexExact - a.best.revenueIndexExact),
    totalDeltaK: known.length ? round1(known.reduce((s, h) => s + (h.best.revenueDeltaK ?? 0), 0)) : null,
  };
}

const LANG_LABELS = { fr: "Français", en: "English", es: "Español", it: "Italiano", de: "Deutsch" } as const;

/** Textes promotionnels de l'offre dans les langues des clients (gabarits, pas de modèle). */
export function offerMarketing(city: string, discountPct: number, label: string) {
  const d = fmt(discountPct);
  const copy = {
    fr: { headline: `${city} vous attend : -${d} %`, body: `Échappée méditerranéenne au Coast ${city}, ${label}. Calanques, lumière d'hiver et ${d} % de remise sur votre séjour.`, cta: "Réserver" },
    en: { headline: `${city} is calling: ${d}% off`, body: `A Mediterranean winter escape at Coast ${city}, this December. Calanques, winter light and ${d}% off your stay.`, cta: "Book now" },
    es: { headline: `${city} te espera: -${d} %`, body: `Escapada mediterránea en el Coast ${city}, este diciembre. Calas, luz de invierno y un ${d} % de descuento.`, cta: "Reservar" },
    it: { headline: `${city} ti aspetta: -${d}%`, body: `Fuga mediterranea al Coast ${city}, questo dicembre. Calanchi, luce d'inverno e il ${d}% di sconto sul soggiorno.`, cta: "Prenota" },
    de: { headline: `${city} ruft: ${d} % Rabatt`, body: `Mediterrane Winterauszeit im Coast ${city}, im Dezember. Calanques, Winterlicht und ${d} % Rabatt auf Ihren Aufenthalt.`, cta: "Jetzt buchen" },
  };
  return (Object.keys(copy) as (keyof typeof copy)[]).map((lang) => ({ lang, label: LANG_LABELS[lang], ...copy[lang] }));
}

export function publishOffer(week: string, hotelId: string, discountPct: number) {
  const sim = simulateOffer(week, hotelId, discountPct);
  const hotel = HOTELS.find((h) => h.id === hotelId)!;
  const offerId = `OFF-${week.slice(-3)}-${hotelId.split("-").pop()!.toUpperCase()}-${randomBytes(2).toString("hex").toUpperCase()}`;
  return { ...sim, offerId, publishedAt: new Date().toISOString(), status: "publiée (simulation)", marketing: offerMarketing(hotel.city, discountPct, sim.label) };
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
