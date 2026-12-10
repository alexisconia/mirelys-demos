// Offres publiées par l'agent (widget), affichées en direct dans le tableau de bord Teams.
// En mémoire : suffisant pour la démo (le serveur MCP tourne sur une seule réplique).

export interface PublishedOffer {
  offerId: string;
  hotelId: string;
  hotelName: string;
  week: string;
  label: string;
  discountPct: number;
  baseOccupancy: number;
  projectedOccupancy: number;
  revenueDeltaK: number | null;
  publishedAt: string;
}

const offers: PublishedOffer[] = [];

export function recordOffer(offer: PublishedOffer): void {
  offers.unshift(offer);
  offers.splice(20);
}

export function listOffers(week?: string): PublishedOffer[] {
  return offers.filter((o) => !week || o.week === week);
}

/** Pour les tests. */
export function clearOffers(): void {
  offers.length = 0;
}
