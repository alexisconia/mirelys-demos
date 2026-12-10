import express from "express";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { createServer } from "./server.js";
import { getOccupancy, getRevenueReport, parseWeek } from "./logic.js";
import { listOffers } from "./offers.js";

const app = express();
app.use(express.json({ limit: "1mb" }));

// Journal de toutes les requêtes hors POST /mcp (déjà détaillé plus bas) : GET, DELETE, autres chemins.
app.use((req, res, next) => {
  if (!(req.method === "POST" && (req.path === "/mcp" || req.path === "/mcp/texte")) && req.path !== "/healthz") {
    res.on("finish", () => console.log(`[http] ${req.method} ${req.originalUrl} -> ${res.statusCode} (client: ${(req.header("user-agent") ?? "").slice(0, 40)})`));
  }
  next();
});

// CORS : Microsoft 365 Copilot appelle le serveur MCP depuis le navigateur (origine m365.cloud.microsoft,
// teams.microsoft.com…) et affiche les widgets sous {hash}.widget-renderer.usercontent.microsoft.
// Le serveur n'a ni cookie ni authentification et ne sert que des données fictives : toute origine
// est acceptée, sans « credentials ». En production : liste blanche + authentification.
app.use((req, res, next) => {
  const origin = req.header("origin");
  if (origin) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
    res.setHeader(
      "Access-Control-Allow-Headers",
      req.header("access-control-request-headers") ??
        "content-type, accept, authorization, mcp-session-id, mcp-protocol-version, last-event-id, x-api-key",
    );
    res.setHeader("Access-Control-Expose-Headers", "mcp-session-id, mcp-protocol-version");
    res.setHeader("Access-Control-Max-Age", "600");
  }
  if (req.method === "OPTIONS") {
    console.log(`[cors] préflight ${req.path} origine ${origin ?? "aucune"} en-têtes ${req.header("access-control-request-headers") ?? "-"}`);
    res.sendStatus(204);
    return;
  }
  next();
});

// Clé simple facultative (démo) : si MCP_API_KEY est défini, l'en-tête x-api-key doit correspondre.
const apiKey = process.env.MCP_API_KEY;

app.get("/healthz", (_req, res) => {
  res.json({ status: "ok", service: "mirelys-ops-mcp" });
});

// Streamable HTTP sans état : un serveur et un transport par requête.
app.post(["/mcp", "/mcp/texte"], async (req, res) => {
  if (apiKey && req.header("x-api-key") !== apiKey) {
    res.status(401).json({ jsonrpc: "2.0", error: { code: -32001, message: "Non autorisé" }, id: null });
    return;
  }
  // Certains clients MCP n'annoncent pas les deux formats exigés par le SDK (sinon 406).
  // Le serveur répond en JSON simple (enableJsonResponse), on complète donc l'en-tête Accept.
  const accept = req.headers.accept ?? "";
  if (!accept.includes("application/json") || !accept.includes("text/event-stream")) {
    req.headers.accept = "application/json, text/event-stream";
    for (let i = 0; i < req.rawHeaders.length; i += 2) {
      if (req.rawHeaders[i].toLowerCase() === "accept") req.rawHeaders[i + 1] = req.headers.accept;
    }
    if (!req.rawHeaders.some((h, i) => i % 2 === 0 && h.toLowerCase() === "accept")) req.rawHeaders.push("Accept", req.headers.accept);
  }

  // Journal minimal (données fictives) : quel client appelle quoi, avec quel résultat.
  const started = Date.now();
  const body = req.body as { method?: string; params?: { name?: string; arguments?: unknown } } | undefined;
  const rpc = body?.method ?? "?";
  const tool = rpc === "tools/call" ? ` ${body?.params?.name} ${JSON.stringify(body?.params?.arguments ?? {})}` : "";
  const client = (req.header("user-agent") ?? "").slice(0, 60);
  res.on("finish", () => {
    console.log(`[mcp${req.path === "/mcp/texte" ? "/texte" : ""}] ${rpc}${tool} -> ${res.statusCode} en ${Date.now() - started} ms (origine: ${req.header("origin") ?? "aucune"}, accept: ${accept || "aucun"}, client: ${client})`);
  });

  const server = createServer(req.path === "/mcp/texte" ? "texte" : "complet");
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  res.on("close", () => {
    void transport.close();
    void server.close();
  });
  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (error) {
    console.error("Erreur MCP", error);
    if (!res.headersSent) {
      res.status(500).json({ jsonrpc: "2.0", error: { code: -32603, message: "Erreur interne" }, id: null });
    }
  }
});

const methodNotAllowed = (_req: express.Request, res: express.Response) => {
  res.status(405).json({ jsonrpc: "2.0", error: { code: -32000, message: "Méthode non autorisée (serveur sans état)" }, id: null });
};
app.get(["/mcp", "/mcp/texte"], methodNotAllowed);
app.delete(["/mcp", "/mcp/texte"], methodNotAllowed);

// Banc d'essai local (émule l'hôte Teams). Activé seulement avec ENABLE_HARNESS=true.
if (process.env.ENABLE_HARNESS === "true") {
  const { Client } = await import("@modelcontextprotocol/sdk/client/index.js");
  const { InMemoryTransport } = await import("@modelcontextprotocol/sdk/inMemory.js");
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "banc-essai", version: "1.0.0" });
  await Promise.all([createServer().connect(a), client.connect(b)]);

  app.get("/harness", (_req, res) => {
    res.sendFile("harness/index.html", { root: process.cwd() });
  });
  app.post("/harness/api/call", async (req, res) => {
    const { name, arguments: args } = req.body ?? {};
    res.json(await client.callTool({ name, arguments: args ?? {} }));
  });
  app.post("/harness/api/tool-with-widget", async (req, res) => {
    const { name, arguments: args } = req.body ?? {};
    const { tools } = await client.listTools();
    const tool = tools.find((t) => t.name === name);
    const uri = (tool?._meta as { ui?: { resourceUri?: string } } | undefined)?.ui?.resourceUri;
    if (!tool || !uri) {
      res.status(400).json({ error: "Outil sans widget" });
      return;
    }
    const result = await client.callTool({ name, arguments: args ?? {} });
    const resource = await client.readResource({ uri });
    res.json({ result, resource: resource.contents[0] });
  });
  console.log("Banc d'essai : http://localhost:" + (process.env.PORT ?? 3001) + "/harness");
}

// Tableau de bord « app existante » affiché en onglet Teams (données fictives, lecture seule).
// L'en-tête frame-ancestors autorise l'affichage dans Teams et Microsoft 365.
const TEAMS_FRAME_ANCESTORS =
  "frame-ancestors 'self' https://teams.microsoft.com https://*.teams.microsoft.com https://teams.cloud.microsoft https://*.teams.cloud.microsoft https://*.office.com https://*.cloud.microsoft https://*.microsoft365.com";
app.get("/dashboard", (_req, res) => {
  res.setHeader("Content-Security-Policy", TEAMS_FRAME_ANCESTORS);
  res.setHeader("Cache-Control", "no-store");
  res.sendFile("dashboard/index.html", { root: process.cwd() });
});
app.get("/api/dashboard", (req, res) => {
  const w = parseWeek(typeof req.query.week === "string" ? req.query.week : undefined);
  if (!w.ok) {
    res.status(400).json({ error: w.error });
    return;
  }
  const revenue = getRevenueReport(w.value);
  res.setHeader("Cache-Control", "no-store");
  res.json({
    occupancy: getOccupancy(w.value),
    // Tendance sur toutes les semaines disponibles (courbes du tableau de bord).
    trend: getOccupancy(w.value).availableWeeks.map(({ week, label }) => {
      const o = getOccupancy(week);
      return { week, label, average: o.average, hotels: Object.fromEntries(o.hotels.map((h) => [h.id, h.occupancy])) };
    }),
    revenue: revenue.ok ? revenue.value : null,
    offers: listOffers(w.value),
    serverTime: new Date().toISOString(),
  });
});

const port = Number(process.env.PORT ?? 3001);
app.listen(port, () => {
  console.log(`mirelys-ops-mcp à l'écoute sur http://localhost:${port}/mcp`);
});
