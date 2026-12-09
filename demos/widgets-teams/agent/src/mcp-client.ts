import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { Tool } from "@modelcontextprotocol/sdk/types.js";

export const MCP_URL = process.env.MCP_URL ?? "http://localhost:3001/mcp";

let clientPromise: Promise<Client> | undefined;

async function createClient(): Promise<Client> {
  const client = new Client(
    { name: "Agent Exploitation Mirelys", version: "1.0.0" },
    {
      capabilities: {
        // Tells MCP servers that this client can display MCP App widgets.
        extensions: {
          "io.modelcontextprotocol/ui": {
            mimeTypes: ["text/html;profile=mcp-app"],
          },
        },
      } as never,
    },
  );
  const headers: Record<string, string> = {};
  if (process.env.MCP_API_KEY) headers["x-api-key"] = process.env.MCP_API_KEY;
  await client.connect(new StreamableHTTPClientTransport(new URL(MCP_URL), { requestInit: { headers } }));
  return client;
}

/** Client MCP partagé. Le serveur est sans état : un seul client suffit. */
export async function getMcpClient(): Promise<Client> {
  clientPromise ??= createClient().catch((error) => {
    clientPromise = undefined;
    throw error;
  });
  return clientPromise;
}

export async function getTool(name: string): Promise<{ client: Client; tool: Tool }> {
  const client = await getMcpClient();
  const { tools } = await client.listTools();
  const tool = tools.find((t) => t.name === name);
  if (!tool) throw new Error(`Outil MCP introuvable : ${name}`);
  return { client, tool };
}

export function resetMcpClient() {
  clientPromise = undefined;
}
