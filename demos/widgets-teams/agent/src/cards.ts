// Carte adaptive (acte 2) construite à partir du structuredContent de get_occupancy.

export interface HotelRow {
  id: string;
  name: string;
  occupancy: number;
  delta: number | null;
}

export interface OccupancyLike {
  week: string;
  label: string;
  average: number;
  hotels: HotelRow[];
  assumption?: string;
}

export interface SimulationLike extends OccupancyLike {
  hotelId: string;
  discountPct: number;
  baseOccupancy: number;
  projectedOccupancy: number;
  revenueIndex: number;
}

const fr = (n: number) => String(n).replace(".", ",");

export function occupancyCard(data: OccupancyLike, sim?: SimulationLike) {
  const weakest = [...data.hotels].sort((a, b) => a.occupancy - b.occupancy)[0];
  const target = sim ? data.hotels.find((h) => h.id === sim.hotelId)! : weakest;

  const rows = data.hotels.map((h) => {
    const projected = sim && sim.hotelId === h.id ? sim.projectedOccupancy : undefined;
    return {
      type: "TableRow",
      cells: [
        { type: "TableCell", items: [{ type: "TextBlock", text: h.name, wrap: true, weight: h.id === target.id ? "Bolder" : "Default" }] },
        {
          type: "TableCell",
          items: [{
            type: "TextBlock",
            text: projected !== undefined ? `${fr(h.occupancy)} % → **${fr(projected)} %**` : `${fr(h.occupancy)} %`,
            color: h.occupancy < 55 && projected === undefined ? "Attention" : projected !== undefined ? "Good" : "Default",
            horizontalAlignment: "Right",
          }],
        },
        {
          type: "TableCell",
          items: [{ type: "TextBlock", text: h.delta === null ? "–" : `${h.delta > 0 ? "+" : ""}${h.delta} pt`, isSubtle: true, horizontalAlignment: "Right" }],
        },
      ],
    };
  });

  const body: unknown[] = [
    { type: "TextBlock", text: "Mirelys Hotels & Resorts", isSubtle: true, size: "Small" },
    { type: "TextBlock", text: `Occupation, ${data.label}`, size: "Large", weight: "Bolder", wrap: true },
    { type: "TextBlock", text: `${data.week} · moyenne ${fr(sim ? sim.average : data.average)} %`, isSubtle: true, spacing: "None" },
    {
      type: "Table",
      firstRowAsHeaders: true,
      showGridLines: false,
      columns: [{ width: 3 }, { width: 2 }, { width: 2 }],
      rows: [
        {
          type: "TableRow",
          style: "accent",
          cells: ["Hôtel", "Occupation", "Écart S-1"].map((t, i) => ({
            type: "TableCell",
            items: [{ type: "TextBlock", text: t, weight: "Bolder", horizontalAlignment: i === 0 ? "Left" : "Right" }],
          })),
        },
        ...rows,
      ],
    },
  ];

  if (sim) {
    body.push({
      type: "FactSet",
      facts: [
        { title: "Remise", value: `${fr(sim.discountPct)} % sur ${target.name}` },
        { title: "Occupation projetée", value: `${fr(sim.projectedOccupancy)} % (au lieu de ${fr(sim.baseOccupancy)} %)` },
        { title: "Indice de revenu", value: `${sim.revenueIndex} (base 100)` },
      ],
    });
  }

  body.push({ type: "TextBlock", text: `Simuler une offre sur ${target.name} :`, wrap: true, spacing: "Medium" });
  body.push({ type: "TextBlock", text: `Données fictives. ${data.assumption ?? ""}`, isSubtle: true, size: "Small", wrap: true });

  return {
    type: "AdaptiveCard",
    $schema: "http://adaptivecards.io/schemas/adaptive-card.json",
    version: "1.5",
    body,
    actions: [10, 15, 20].map((pct) => ({
      type: "Action.Execute",
      title: `${pct} %`,
      verb: "simulate_offer",
      data: { hotel: target.id, discountPct: pct, week: data.week },
      style: sim?.discountPct === pct ? "positive" : "default",
    })),
  };
}

export function cardAttachment(card: unknown) {
  return { contentType: "application/vnd.microsoft.card.adaptive", content: card };
}
