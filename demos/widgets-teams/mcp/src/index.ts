import express from "express";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { createServer } from "./server.js";

const app = express();
app.use(express.json({ limit: "1mb" }));

// Clé simple facultative (démo) : si MCP_API_KEY est défini, l'en-tête x-api-key doit correspondre.
const apiKey = process.env.MCP_API_KEY;

app.get("/healthz", (_req, res) => {
  res.json({ status: "ok", service: "mirelys-ops-mcp" });
});

// Streamable HTTP sans état : un serveur et un transport par requête.
app.post("/mcp", async (req, res) => {
  if (apiKey && req.header("x-api-key") !== apiKey) {
    res.status(401).json({ jsonrpc: "2.0", error: { code: -32001, message: "Non autorisé" }, id: null });
    return;
  }
  const server = createServer();
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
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
app.get("/mcp", methodNotAllowed);
app.delete("/mcp", methodNotAllowed);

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

const port = Number(process.env.PORT ?? 3001);
app.listen(port, () => {
  console.log(`mirelys-ops-mcp à l'écoute sur http://localhost:${port}/mcp`);
});
