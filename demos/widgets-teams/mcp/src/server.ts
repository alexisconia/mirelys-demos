import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import {
  findHotel,
  fmt,
  getOccupancy,
  getRevenueReport,
  occupancyText,
  optimizeOffer,
  optimizePortfolio,
  parseDiscount,
  parseWeek,
  publishOffer,
  simulateOffer,
} from "./logic.js";

export const MCP_APP_MIME_TYPE = "text/html;profile=mcp-app";
export const OCCUPANCY_URI = "ui://mirelys/occupancy";
export const REPORT_URI = "ui://mirelys/revenue-report";

const WIDGETS_DIR = process.env.WIDGETS_DIR ?? resolve(process.cwd(), "widgets");

/** Lit le HTML d'un widget à chaque lecture (pratique en dev, négligeable en coût). */
export function widgetHtml(file: string): string {
  return readFileSync(resolve(WIDGETS_DIR, file), "utf8");
}

function ok(text: string, structuredContent: Record<string, unknown>): CallToolResult {
  return { content: [{ type: "text", text }], structuredContent, isError: false };
}

function fail(text: string): CallToolResult {
  return { content: [{ type: "text", text }], structuredContent: {}, isError: true };
}

/** Ne lève jamais : toute erreur devient isError: true avec un message lisible. */
function safe<A>(fn: (args: A) => CallToolResult) {
  return async (args: A): Promise<CallToolResult> => {
    try {
      const result = fn(args);
      if (result.isError) console.warn("[outil] erreur renvoyée :", (result.content[0] as { text?: string })?.text, JSON.stringify(args));
      return result;
    } catch (error) {
      console.error("Outil en échec", error);
      return fail("Erreur interne du serveur Mirelys. Réessayez.");
    }
  };
}

// Schémas permissifs : on valide nous-mêmes pour renvoyer un message lisible plutôt qu'une erreur de schéma.
// Un seul type JSON par paramètre : les tableaux de types ("string" | "number") sont mal
// pris en charge par les hôtes (Copilot ignorait les outils). z.coerce garde la tolérance.
const weekArg = z.coerce.string().optional().describe("Semaine ISO, par exemple 2026-W51 (semaine du 14 décembre 2026). Défaut : 2026-W51.");
const hotelArg = z.string().describe("Identifiant ou nom de l'hôtel, par exemple coast-cassis.");
const discountArg = z.coerce.number().describe("Remise en %, entre 0 et 30.");

export function createServer(): McpServer {
  const server = new McpServer(
    { name: "mirelys-ops-mcp", version: "1.0.0", title: "Mirelys Exploitation (démo fictive)" },
    { capabilities: { resources: {}, tools: {} } },
  );

  server.registerTool(
    "get_occupancy",
    {
      title: "Occupation des hôtels Mirelys",
      description: "Taux d'occupation par hôtel pour une semaine donnée, avec l'écart à la semaine précédente.",
      inputSchema: { week: weekArg },
      _meta: { ui: { resourceUri: OCCUPANCY_URI, visibility: ["model", "app"] } },
    },
    safe(({ week }: { week?: string | number }) => {
      const w = parseWeek(week);
      if (!w.ok) return fail(w.error);
      const data = getOccupancy(w.value);
      return ok(occupancyText(data), { ...data });
    }),
  );

  server.registerTool(
    "simulate_offer",
    {
      title: "Simuler une offre",
      description: "Recalcule l'occupation projetée d'un hôtel avec une remise. Aucun effet. Réservé au widget.",
      inputSchema: { hotel: hotelArg, discountPct: discountArg, week: weekArg },
      _meta: { ui: { visibility: ["app"] } },
    },
    safe(({ hotel, discountPct, week }: { hotel: string; discountPct: number | string; week?: string | number }) => {
      const w = parseWeek(week);
      if (!w.ok) return fail(w.error);
      const h = findHotel(hotel);
      if (!h.ok) return fail(h.error);
      const d = parseDiscount(discountPct);
      if (!d.ok) return fail(d.error);
      const sim = simulateOffer(w.value, h.value.id, d.value);
      return ok(
        `${h.value.name} avec ${fmt(d.value)} % de remise : occupation projetée ${fmt(sim.projectedOccupancy)} % (au lieu de ${sim.baseOccupancy} %), indice de revenu ${sim.revenueIndex}` +
          (sim.revenueDeltaK === null ? "." : `, ${sim.revenueDeltaK >= 0 ? "+" : ""}${fmt(sim.revenueDeltaK)} k€ sur la semaine.`),
        { ...sim },
      );
    }),
  );

  server.registerTool(
    "optimize_offer",
    {
      title: "Optimiser une offre",
      description: "Calcule en un appel la courbe complète (remise de 0 à 30 %) d'un hôtel et la remise qui maximise l'indice de revenu. Aucun effet. Réservé au widget.",
      inputSchema: { hotel: hotelArg, week: weekArg },
      _meta: { ui: { visibility: ["app"] } },
    },
    safe(({ hotel, week }: { hotel: string; week?: string | number }) => {
      const w = parseWeek(week);
      if (!w.ok) return fail(w.error);
      const h = findHotel(hotel);
      if (!h.ok) return fail(h.error);
      const o = optimizeOffer(w.value, h.value.id);
      return ok(
        `${h.value.name} : remise optimale ${fmt(o.best.discountPct)} %, occupation projetée ${fmt(o.best.projectedOccupancy)} %, indice de revenu ${o.best.revenueIndex}.`,
        { ...o },
      );
    }),
  );

  server.registerTool(
    "optimize_portfolio",
    {
      title: "Optimiser le portefeuille",
      description: "Calcule en un appel la remise optimale de chaque hôtel pour une semaine et le potentiel total de revenu. Aucun effet. Réservé au widget.",
      inputSchema: { week: weekArg },
      _meta: { ui: { visibility: ["app"] } },
    },
    safe(({ week }: { week?: string | number }) => {
      const w = parseWeek(week);
      if (!w.ok) return fail(w.error);
      const p = optimizePortfolio(w.value);
      const top = p.hotels[0];
      return ok(
        `Portefeuille ${p.label} : priorité ${top.name} (remise optimale ${fmt(top.best.discountPct)} %, indice ${top.best.revenueIndex})` +
          (p.totalDeltaK === null ? "." : `, potentiel total ${p.totalDeltaK >= 0 ? "+" : ""}${fmt(p.totalDeltaK)} k€ sur la semaine.`),
        { ...p },
      );
    }),
  );

  server.registerTool(
    "publish_offer",
    {
      title: "Publier une offre",
      description: "Publie l'offre (simulée) d'un hôtel et renvoie son identifiant. Action sensible, réservée au widget après confirmation.",
      inputSchema: { hotel: hotelArg, discountPct: discountArg, week: weekArg },
      _meta: { ui: { visibility: ["app"] } },
    },
    safe(({ hotel, discountPct, week }: { hotel: string; discountPct: number | string; week?: string | number }) => {
      const w = parseWeek(week);
      if (!w.ok) return fail(w.error);
      const h = findHotel(hotel);
      if (!h.ok) return fail(h.error);
      const d = parseDiscount(discountPct);
      if (!d.ok) return fail(d.error);
      if (d.value === 0) return fail("Choisissez une remise supérieure à 0 % avant de publier.");
      const offer = publishOffer(w.value, h.value.id, d.value);
      return ok(`Offre ${offer.offerId} publiée (simulation) : ${h.value.name}, ${fmt(d.value)} % de remise, ${offer.label}.`, { ...offer });
    }),
  );

  server.registerTool(
    "get_revenue_report",
    {
      title: "Rapport de revenu Mirelys",
      description: "Rapport de revenu hebdomadaire : revenu total, occupation, écart au budget, détail par hôtel.",
      inputSchema: { week: weekArg },
      _meta: { ui: { resourceUri: REPORT_URI, visibility: ["model", "app"] } },
    },
    safe(({ week }: { week?: string | number }) => {
      const w = parseWeek(week);
      if (!w.ok) return fail(w.error);
      const r = getRevenueReport(w.value);
      if (!r.ok) return fail(r.error);
      const v = r.value;
      return ok(
        `Revenu ${v.label} (${v.week}) : ${v.revenue} k€, occupation ${v.occupancy} %, écart au budget ${fmt(v.gapPct)} %.`,
        { ...v },
      );
    }),
  );

  for (const [name, uri, file, title] of [
    ["occupancy-widget", OCCUPANCY_URI, "occupancy.html", "Widget occupation"],
    ["revenue-report-widget", REPORT_URI, "revenue-report.html", "Widget rapport de revenu"],
  ] as const) {
    server.registerResource(
      name,
      uri,
      { title, mimeType: MCP_APP_MIME_TYPE },
      async () => ({
        contents: [
          {
            uri,
            mimeType: MCP_APP_MIME_TYPE,
            text: widgetHtml(file),
            // Tout est inline : aucune origine externe autorisée.
            _meta: { ui: { csp: { connectDomains: [], resourceDomains: [], frameDomains: [], baseUriDomains: [] }, prefersBorder: true } },
          },
        ],
      }),
    );
  }

  simplifyToolList(server);
  return server;
}

/**
 * Retire de tools/list les champs que certains hôtes refusent ($schema, execution).
 * Le SDK n'offre pas d'option pour cela : on enveloppe son gestionnaire tools/list.
 */
function simplifyToolList(server: McpServer) {
  const handlers = (server.server as unknown as { _requestHandlers?: Map<string, (...a: unknown[]) => Promise<unknown>> })._requestHandlers;
  const original = handlers?.get("tools/list");
  if (!handlers || !original) return;
  handlers.set("tools/list", async (...a: unknown[]) => {
    const result = (await original(...a)) as { tools: Record<string, unknown>[] };
    return {
      ...result,
      tools: result.tools.map(({ execution: _execution, ...tool }) => {
        const clean = { ...tool } as Record<string, unknown>;
        for (const key of ["inputSchema", "outputSchema"]) {
          const schema = clean[key] as Record<string, unknown> | undefined;
          if (schema) {
            const { $schema: _s, ...rest } = schema;
            clean[key] = rest;
          }
        }
        return clean;
      }),
    };
  });
}
