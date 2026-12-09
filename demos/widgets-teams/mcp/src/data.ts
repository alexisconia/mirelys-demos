// Données synthétiques Mirelys Hotels & Resorts (cas fictif).
// Tous les chiffres sont inventés pour la démo.

export interface Hotel {
  id: string;
  name: string;
  brand: "Coast" | "Signature" | "Urban";
}

export const HOTELS: Hotel[] = [
  { id: "coast-biarritz", name: "Coast Biarritz", brand: "Coast" },
  { id: "coast-nice", name: "Coast Nice", brand: "Coast" },
  { id: "signature-la-baule", name: "Signature La Baule", brand: "Signature" },
  { id: "coast-cassis", name: "Coast Cassis", brand: "Coast" },
];

// Occupation (%) par semaine ISO et par hôtel.
export const OCCUPANCY: Record<string, Record<string, number>> = {
  "2026-W50": { "coast-biarritz": 88, "coast-nice": 86, "signature-la-baule": 65, "coast-cassis": 53 },
  "2026-W51": { "coast-biarritz": 91, "coast-nice": 84, "signature-la-baule": 62, "coast-cassis": 48 },
  "2026-W52": { "coast-biarritz": 94, "coast-nice": 90, "signature-la-baule": 71, "coast-cassis": 57 },
};

// Revenu (k€) et budget (k€) par semaine et par hôtel.
export const REVENUE: Record<string, Record<string, { revenue: number; budget: number }>> = {
  "2026-W51": {
    "coast-biarritz": { revenue: 118, budget: 116 },
    "coast-nice": { revenue: 131, budget: 128 },
    "signature-la-baule": { revenue: 84, budget: 90 },
    "coast-cassis": { revenue: 79, budget: 85.6 },
  },
};

// Hypothèse fictive affichée dans le widget : +1,2 point d'occupation par point de remise.
export const ELASTICITY = 1.2;
export const MAX_DISCOUNT = 30;
