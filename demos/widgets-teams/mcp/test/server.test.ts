import { test } from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { createServer, OCCUPANCY_URI, REPORT_URI, MCP_APP_MIME_TYPE } from "../src/server.js";
import { parseWeek } from "../src/logic.js";

async function connect(profile: "complet" | "texte" = "complet") {
  const server = createServer(profile);
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client(
    { name: "test", version: "1.0.0" },
    { capabilities: { extensions: { "io.modelcontextprotocol/ui": { mimeTypes: [MCP_APP_MIME_TYPE] } } } as never },
  );
  await Promise.all([server.connect(a), client.connect(b)]);
  return client;
}

const call = async (client: Client, name: string, args: Record<string, unknown>) =>
  (await client.callTool({ name, arguments: args })) as CallToolResult;

test("parseWeek accepte plusieurs formats", () => {
  assert.deepEqual(parseWeek(undefined), { ok: true, value: "2026-W51" });
  assert.deepEqual(parseWeek("S51"), { ok: true, value: "2026-W51" });
  assert.deepEqual(parseWeek("2026-12-15"), { ok: true, value: "2026-W51" });
  assert.equal(parseWeek("2026-W10").ok, false);
  // Formulations qu'un modèle (Copilot) peut envoyer.
  for (const w of ["15 décembre", "15 decembre 2026", "2026-12-15T00:00:00Z", "semaine du 15 décembre 2026", "15/12/2026", "15/12", "W51", "week 51", "semaine 51", "December 15", 51]) {
    assert.deepEqual(parseWeek(w), { ok: true, value: "2026-W51" }, String(w));
  }
  assert.deepEqual(parseWeek("20 décembre"), { ok: true, value: "2026-W51" });
  assert.deepEqual(parseWeek("22 décembre"), { ok: true, value: "2026-W52" });
});

test("outils déclarés avec visibilité et ressource ui://", async () => {
  const client = await connect();
  const { tools } = await client.listTools();
  const byName = Object.fromEntries(tools.map((t) => [t.name, t]));
  assert.deepEqual((byName.get_occupancy._meta as any).ui, { resourceUri: OCCUPANCY_URI, visibility: ["model", "app"] });
  assert.deepEqual((byName.simulate_offer._meta as any).ui.visibility, ["app"]);
  assert.deepEqual((byName.publish_offer._meta as any).ui.visibility, ["app"]);
  assert.deepEqual((byName.optimize_offer._meta as any).ui.visibility, ["app"]);
  assert.equal((byName.get_occupancy_summary._meta as any).ui.resourceUri, undefined);
  assert.equal((byName.get_revenue_report._meta as any).ui.resourceUri, REPORT_URI);
});

test("tools/list : un seul type par paramètre, sans $schema ni execution", async () => {
  const client = await connect();
  const { tools } = await client.listTools();
  for (const t of tools) {
    const raw = t as Record<string, any>;
    assert.equal(raw.execution, undefined, t.name);
    assert.equal(raw.inputSchema.$schema, undefined, t.name);
    for (const [k, p] of Object.entries(raw.inputSchema.properties ?? {})) {
      assert.equal(typeof (p as any).type, "string", t.name + "." + k);
    }
  }
});

test("arguments tolérants : nombre pour la semaine, texte pour la remise", async () => {
  const client = await connect();
  assert.equal((await call(client, "get_occupancy", { week: 51 })).isError, false);
  const r = await call(client, "simulate_offer", { hotel: "coast-cassis", discountPct: "15" });
  assert.equal((r.structuredContent as any).projectedOccupancy, 66);
});

test("get_occupancy renvoie content, structuredContent et isError", async () => {
  const client = await connect();
  const r = await call(client, "get_occupancy", { week: "2026-W51" });
  assert.equal(r.isError, false);
  const s = r.structuredContent as any;
  assert.deepEqual(
    s.hotels.map((h: any) => [h.name, h.occupancy]),
    [["Coast Biarritz", 91], ["Coast Nice", 84], ["Signature La Baule", 62], ["Coast Cassis", 48]],
  );
  assert.match((r.content[0] as any).text, /Coast Cassis 48 %/);
});

test("simulate_offer : Cassis à 15 %", async () => {
  const client = await connect();
  const r = await call(client, "simulate_offer", { hotel: "coast-cassis", discountPct: 15 });
  const s = r.structuredContent as any;
  assert.equal(r.isError, false);
  assert.equal(s.projectedOccupancy, 66);
  assert.equal(s.revenueIndex, 117);
});

test("arguments invalides : isError sans exception", async () => {
  const client = await connect();
  for (const [name, args] of [
    ["simulate_offer", { hotel: "coast-cassis", discountPct: 50 }],
    ["simulate_offer", { hotel: "Paris Opéra", discountPct: 10 }],
    ["publish_offer", { hotel: "coast-cassis", discountPct: 0 }],
    ["get_occupancy", { week: "2026-W01" }],
  ] as const) {
    const r = await call(client, name, args);
    assert.equal(r.isError, true, name);
    assert.deepEqual(r.structuredContent, {});
  }
});

test("publish_offer renvoie un identifiant", async () => {
  const client = await connect();
  const r = await call(client, "publish_offer", { hotel: "coast-cassis", discountPct: 15 });
  assert.match((r.structuredContent as any).offerId, /^OFF-W51-CASSIS-[0-9A-F]{4}$/);
});

test("rapport de revenu : 412 k€, −1,8 %", async () => {
  const client = await connect();
  const r = await call(client, "get_revenue_report", { week: "2026-W51" });
  const s = r.structuredContent as any;
  assert.equal(s.revenue, 412);
  assert.equal(s.gapPct, -1.8);
  assert.deepEqual(s.hotels.map((h: any) => h.revenue), [118, 131, 84, 79]);
});

test("ressources ui:// au bon type MIME, sans origine externe", async () => {
  const client = await connect();
  for (const uri of [OCCUPANCY_URI, REPORT_URI]) {
    const res = await client.readResource({ uri });
    const c = res.contents[0] as any;
    assert.equal(c.uri, uri);
    assert.equal(c.mimeType, MCP_APP_MIME_TYPE);
    assert.match(c.text, /ui\/initialize/);
    assert.doesNotMatch(c.text, /(src|href)=["']https?:/);
  }
});

test("optimize_offer : l'optimum de Cassis est 15 %", async () => {
  const client = await connect();
  const r = await call(client, "optimize_offer", { hotel: "coast-cassis", week: "2026-W51" });
  const s = r.structuredContent as any;
  assert.equal(r.isError, false);
  assert.equal(s.curve.length, 31);
  assert.equal(s.best.discountPct, 15);
  assert.equal(s.best.revenueIndex, 117);
  assert.equal(s.best.revenueDeltaK, 13.4);
});

test("publish_offer renvoie la bannière en 5 langues", async () => {
  const client = await connect();
  const r = await call(client, "publish_offer", { hotel: "coast-cassis", discountPct: 15 });
  const m = (r.structuredContent as any).marketing;
  assert.deepEqual(m.map((x: any) => x.lang), ["fr", "en", "es", "it", "de"]);
  assert.match(m[0].headline, /Cassis vous attend : -15 %/);
});

test("optimize_portfolio : Cassis en priorité, potentiel total", async () => {
  const client = await connect();
  const r = await call(client, "optimize_portfolio", { week: "2026-W51" });
  const s = r.structuredContent as any;
  assert.equal(r.isError, false);
  assert.equal(s.hotels.length, 4);
  assert.equal(s.hotels[0].id, "coast-cassis");
  assert.ok(s.totalDeltaK > 13.4);
  const w52 = await call(client, "optimize_portfolio", { week: "2026-W52" });
  assert.equal((w52.structuredContent as any).totalDeltaK, null);
});

test("get_occupancy_summary : réponse texte, sans widget", async () => {
  const client = await connect();
  const one = await call(client, "get_occupancy_summary", { week: "15 décembre", hotel: "Cassis" });
  assert.equal(one.isError, false);
  assert.equal((one.content[0] as any).text, "Coast Cassis : 48 % d'occupation semaine du 14 décembre (-5 points par rapport à la semaine précédente). Moyenne du groupe : 71,3 %.");
  const all = await call(client, "get_occupancy_summary", {});
  assert.match((all.content[0] as any).text, /Point faible : Coast Cassis/);
});

test("profil texte (/mcp/texte) : trois outils sans widget ni effet, aucune ressource", async () => {
  const client = await connect("texte");
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((t) => t.name).sort(), ["get_occupancy_summary", "get_offer_recommendations", "get_revenue_summary"]);
  for (const t of tools) assert.equal((t._meta as any)?.ui?.resourceUri, undefined, t.name);
  const reco = await call(client, "get_offer_recommendations", { week: "15 décembre" });
  const text = (reco.content[0] as any).text as string;
  assert.match(text, /^Recommandations semaine du 14 décembre/);
  assert.match(text, /1\. Coast Cassis : remise 15 %, occupation 48 % → 66 %/);
  assert.match(text, /Potentiel total : \+28,1 k€/);
  const rev = await call(client, "get_revenue_summary", { week: "2026-W51" });
  assert.match((rev.content[0] as any).text, /412 k€, occupation 71 %, écart au budget −1,8 %/);
  assert.match((rev.content[0] as any).text, /En dessous : Coast Cassis/);
});

test("profil complet : pas d'outils texte du chat (recommandations, revenu texte)", async () => {
  const client = await connect();
  const names = (await client.listTools()).tools.map((t) => t.name);
  assert.ok(!names.includes("get_offer_recommendations"));
  assert.ok(!names.includes("get_revenue_summary"));
  assert.ok(names.includes("get_occupancy_summary"));
});

test("publish_offer alimente les offres actives du tableau de bord", async () => {
  const { clearOffers, listOffers } = await import("../src/offers.js");
  clearOffers();
  const client = await connect();
  const r = await call(client, "publish_offer", { hotel: "coast-cassis", discountPct: 15, week: "2026-W51" });
  const offers = listOffers("2026-W51");
  assert.equal(offers.length, 1);
  assert.equal(offers[0].offerId, (r.structuredContent as any).offerId);
  assert.equal(offers[0].projectedOccupancy, 66);
  assert.equal(listOffers("2026-W52").length, 0);
});
