import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { resolve } from "node:path";
import { validateSecurityPolicy } from "@microsoft/teams.apps";
import { parseIntent } from "../src/intent.js";
import { occupancyCard } from "../src/cards.js";

const PORT = 3911;
process.env.MCP_URL = `http://localhost:${PORT}/mcp`;
let mcp: ChildProcess;

before(async () => {
  const dir = resolve(import.meta.dirname, "../../mcp");
  mcp = spawn(process.execPath, ["--import", "tsx", "src/index.ts"], { cwd: dir, env: { ...process.env, PORT: String(PORT) }, stdio: "ignore" });
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(`http://localhost:${PORT}/healthz`)).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error("Serveur MCP non démarré");
});
after(() => mcp?.kill());

test("routage des messages de la démo", () => {
  assert.deepEqual(parseIntent("mode carte"), { kind: "mode", mode: "carte" });
  assert.deepEqual(parseIntent("Comment est l'occupation la semaine du 15 décembre ?"), { kind: "occupancy", week: "2026-12-15" });
  assert.deepEqual(parseIntent("Fais-moi le rapport de revenu de la semaine 51"), { kind: "report", week: "2026-W51" });
  assert.equal(parseIntent("<at>Mirelys</at> bonjour").kind, "hello");
  assert.deepEqual(parseIntent("Rédige l'annonce de l'offre OFF-W51-CASSIS-B9BC (Coast Cassis, -15 %, semaine du 14 décembre) pour les équipes de l'hôtel."), { kind: "announce", offerId: "OFF-W51-CASSIS-B9BC" });
});

test("suggestions du manifeste Teams : chaque titre est routé vers la bonne intention", async () => {
  const { readFile } = await import("node:fs/promises");
  const manifest = JSON.parse(await readFile(resolve(import.meta.dirname, "../../teams-app/manifest.template.json"), "utf8"));
  const commands: { title: string; description: string }[] = manifest.bots[0].commandLists[0].commands;
  assert.ok(commands.length <= 10);
  const expected: Record<string, string> = {
    "Comment est l'occupation S51 ?": "occupancy", "Et l'occupation en semaine 52 ?": "occupancy", "Quel revenu en semaine 51 ?": "report",
    "Peux-tu rédiger l'annonce ?": "announce", "Où en est l'offre publiée ?": "followup",
    "Peux-tu répondre en texte ?": "mode", "Peux-tu répondre en carte ?": "mode", "Peux-tu répondre en widget ?": "mode", "Que sais-tu faire ?": "help",
  };
  for (const c of commands) {
    assert.ok(c.title.length <= 32 && c.description.length <= 128, c.title);
    assert.equal(parseIntent(c.title).kind, expected[c.title], c.title);
  }
  assert.deepEqual(parseIntent("Comment est l'occupation S51 ?"), { kind: "occupancy", week: "2026-W51" });
  assert.deepEqual(parseIntent("Et l'occupation en semaine 52 ?"), { kind: "occupancy", week: "2026-W52" });
  assert.deepEqual(parseIntent("Quel revenu en semaine 51 ?"), { kind: "report", week: "2026-W51" });
  assert.deepEqual(parseIntent("Peux-tu répondre en carte ?"), { kind: "mode", mode: "carte" });
  assert.deepEqual(parseIntent("Peux-tu répondre en widget ?"), { kind: "mode", mode: "widget" });
  assert.deepEqual(parseIntent("Peux-tu répondre en texte ?"), { kind: "mode", mode: "texte" });
  assert.deepEqual(parseIntent("mode widget"), { kind: "mode", mode: "widget" });
});

test("carte adaptive : boutons de remise sur l'hôtel le plus faible", () => {
  const card = occupancyCard({
    week: "2026-W51", label: "semaine du 14 décembre", average: 71.3,
    hotels: [
      { id: "coast-biarritz", name: "Coast Biarritz", occupancy: 91, delta: 3 },
      { id: "coast-cassis", name: "Coast Cassis", occupancy: 48, delta: -5 },
    ],
  });
  assert.deepEqual(card.actions.map((a) => a.data), [10, 15, 20].map((p) => ({ hotel: "coast-cassis", discountPct: p, week: "2026-W51" })));
});

test("widget de bout en bout : callMcpTool puis appel d'outil depuis le widget", async () => {
  const { getTool } = await import("../src/mcp-client.js");
  const { callMcpTool, handleMcpWidgetTool } = await import("../src/mcp-widgets.js");
  const { client, tool } = await getTool("get_occupancy");
  const { result, widget } = await callMcpTool(client, process.env.MCP_URL!, "conv-1", tool, { week: "2026-12-15" });
  assert.equal(result.isError, false);
  assert.ok(widget);
  assert.equal(widget.mcpUrl, process.env.MCP_URL);
  assert.equal(widget.domain, `http://localhost:${PORT}`);
  assert.deepEqual(validateSecurityPolicy(widget.html, widget.securityPolicy ?? {}), []);

  const activity = (name: string, args: Record<string, unknown>, conv = "conv-1") => ({
    type: "invoke", name: "htmlwidget/calltool", conversation: { id: conv },
    value: { name, arguments: { ...args, __msteams__: { correlationId: widget.correlationId } } },
  }) as never;

  const sim = await handleMcpWidgetTool(activity("simulate_offer", { hotel: "coast-cassis", discountPct: 15, week: "2026-W51" }));
  assert.equal((sim!.callToolResult as any).isError, false);
  assert.equal((sim!.callToolResult as any).structuredContent.projectedOccupancy, 66);

  const otherConv = await handleMcpWidgetTool(activity("simulate_offer", { hotel: "coast-cassis", discountPct: 15 }, "conv-2"));
  assert.equal((otherConv!.callToolResult as any).isError, true);

  const bad = await handleMcpWidgetTool(activity("simulate_offer", { hotel: "coast-cassis", discountPct: 99 }));
  assert.equal((bad!.callToolResult as any).isError, true);

  const report = await getTool("get_revenue_report");
  const r = await callMcpTool(report.client, process.env.MCP_URL!, "conv-1", report.tool, {});
  assert.deepEqual(validateSecurityPolicy(r.widget!.html, r.widget!.securityPolicy ?? {}), []);
  await client.close();
});
