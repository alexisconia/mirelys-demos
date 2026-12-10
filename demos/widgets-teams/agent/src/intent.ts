// Routage déterministe des messages (démo en direct : pas de surprise).
// Le modèle de langage n'est pas branché ce soir : voir README.

export type DisplayMode = "texte" | "carte" | "widget";

export type Intent =
  | { kind: "mode"; mode: DisplayMode }
  | { kind: "occupancy"; week?: string }
  | { kind: "report"; week?: string }
  | { kind: "followup" }
  | { kind: "announce"; offerId?: string }
  | { kind: "hello" }
  | { kind: "help" };

const MONTHS: Record<string, number> = { janvier: 1, "février": 2, fevrier: 2, mars: 3, avril: 4, mai: 5, juin: 6, juillet: 7, "août": 8, aout: 8, septembre: 9, octobre: 10, novembre: 11, "décembre": 12, decembre: 12 };

export function extractWeek(text: string): string | undefined {
  const t = text.toLowerCase();
  const iso = /\b(\d{4})-w(\d{1,2})\b/.exec(t);
  if (iso) return `${iso[1]}-W${iso[2].padStart(2, "0")}`;
  const sem = /\b(?:semaine|sem\.?|s)\s*(\d{1,2})\b/.exec(t);
  if (sem && !/semaine du/.test(t)) return `2026-W${sem[1].padStart(2, "0")}`;
  const date = /\b(\d{1,2})(?:er)?\s+(janvier|f[ée]vrier|mars|avril|mai|juin|juillet|ao[uû]t|septembre|octobre|novembre|d[ée]cembre)\b/.exec(t);
  if (date) {
    const month = MONTHS[date[2]] ?? MONTHS[date[2].normalize("NFD").replace(/[̀-ͯ]/g, "")];
    if (month) return `2026-${String(month).padStart(2, "0")}-${date[1].padStart(2, "0")}`;
  }
  return undefined;
}

export function parseIntent(raw: string): Intent {
  const text = raw.replace(/<at>.*?<\/at>/gi, " ").replace(/<[^>]+>/g, " ").trim().toLowerCase();
  const mode = /^mode\s+(texte|text|carte|card|widget)\b/.exec(text);
  // Forme question des suggestions : « Peux-tu répondre en carte ? », « Réponds avec un widget ».
  const ask = /r[ée]pond(?:re|s)?\s+(?:en|avec|sous forme d[e'])\s*(?:une?\s+)?(texte|text|carte|card|widget)\b/.exec(text);
  const m = mode?.[1] ?? ask?.[1];
  if (m) return { kind: "mode", mode: m.startsWith("text") ? "texte" : m.startsWith("car") ? "carte" : "widget" };
  if (/rapport|revenu|chiffre d'affaires|\bca\b/.test(text)) return { kind: "report", week: extractWeek(text) };
  if (/occupation|occup|remplissage|taux|tof/.test(text)) return { kind: "occupancy", week: extractWeek(text) };
  if (/annonce|r[ée]dige/.test(text)) return { kind: "announce", offerId: /\boff-[a-z0-9-]+/i.exec(raw)?.[0]?.toUpperCase() };
  if (/offre|publi|qu'en penses|et maintenant|résumé|resume/.test(text)) return { kind: "followup" };
  if (/^(bonjour|salut|hello|hi|coucou)\b/.test(text)) return { kind: "hello" };
  return { kind: "help" };
}
