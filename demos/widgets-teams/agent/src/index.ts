import { App, tryGetWidgetModelContext } from "@microsoft/teams.apps";
import type { IHtmlWidgetCallToolResponse } from "@microsoft/teams.api";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { cardAttachment, occupancyCard, type OccupancyLike, type SimulationLike } from "./cards.js";
import { parseIntent, type DisplayMode } from "./intent.js";
import { getMcpClient, getTool, MCP_URL, resetMcpClient } from "./mcp-client.js";
import { callMcpTool, handleMcpWidgetTool } from "./mcp-widgets.js";
import { widgetMarkdown } from "./widget-markdown.js";

// Authentification : CLIENT_ID / TENANT_ID / MANAGED_IDENTITY_CLIENT_ID dans l'environnement.
// Sur Azure, identité managée affectée par l'utilisateur (aucun secret).
const app = new App();

// État en mémoire, par conversation (suffisant pour la démo, maxReplicas: 1).
const modes = new Map<string, DisplayMode>();
const lastOccupancy = new Map<string, OccupancyLike>();
const widgetContexts = new Map<string, string>();

const textOf = (r: CallToolResult) =>
  r.content.filter((c) => c.type === "text").map((c) => (c as { text: string }).text).join("\n");

const HELP = [
  "Je suis l'**Agent Exploitation Mirelys** (démo, données fictives). Essayez :",
  "- « Comment est l'occupation la semaine du 15 décembre ? »",
  "- « Et l'occupation en semaine 52 ? »",
  "- « Fais-moi le rapport de revenu de la semaine 51 »",
  "- « Peux-tu rédiger l'annonce ? » ou « Où en est l'offre publiée ? » après une publication",
  "- « Peux-tu répondre en carte ? » (ou en texte, ou en widget) pour changer l'affichage.",
  "Ces questions sont aussi dans les suggestions, au-dessus de la zone de saisie.",
].join("\n");

app.on("message", async ({ activity, send }) => {
  // Mises à jour de contexte envoyées par un widget : à mémoriser, jamais à répondre.
  const update = tryGetWidgetModelContext(activity);
  if (update) {
    const params = update.params as { content?: { type: string; text?: string }[] } | undefined;
    const text = params?.content?.find((c) => c.type === "text")?.text;
    if (text) widgetContexts.set(activity.conversation.id, text.slice(0, 1000));
    return;
  }

  const conversationId = activity.conversation.id;
  const intent = parseIntent(activity.text ?? "");
  const mode = modes.get(conversationId) ?? "texte";

  try {
    switch (intent.kind) {
      case "mode": {
        modes.set(conversationId, intent.mode);
        await send(`Mode d'affichage : **${intent.mode}**.`);
        return;
      }
      case "hello":
      case "help":
        await send({ type: "message", text: HELP, textFormat: "markdown" });
        return;
      case "followup": {
        const ctx = widgetContexts.get(conversationId);
        await send(ctx
          ? `Bien noté. ${ctx} Je vous propose de suivre les réservations de Cassis jeudi prochain et de comparer à la projection.`
          : "Aucune offre publiée dans cette conversation pour l'instant. Demandez l'occupation, puis simulez une offre.");
        return;
      }
      case "announce": {
        // Déclenché par le bouton « Annoncer aux équipes » du widget (ui/message).
        const ctx = widgetContexts.get(conversationId);
        const ref = intent.offerId ?? /OFF-[A-Z0-9-]+/.exec(ctx ?? "")?.[0] ?? "l'offre";
        const raw = activity.text ?? "";
        const hotel = /\(([^,]+),/.exec(raw)?.[1] ?? "Coast Cassis";
        const pct = /-(\d+(?:[.,]\d+)?) ?%/.exec(raw)?.[1] ?? "15";
        await send({
          type: "message",
          textFormat: "markdown",
          text: [
            `Voici une proposition d'annonce pour les équipes de **${hotel}** :`,
            "",
            `> **Objet : offre ${ref}, -${pct} % la semaine du 14 décembre**`,
            ">",
            "> Bonjour à toutes et à tous,",
            ">",
            `> Pour soutenir le remplissage de la semaine du 14 décembre, une remise de ${pct} % est ouverte dès aujourd'hui sur ${hotel} (référence ${ref}).`,
            "> L'offre est diffusée en français, anglais, espagnol, italien et allemand sur nos canaux. Merci de la proposer à l'accueil et au téléphone, et de signaler au service revenu toute question des clients.",
            ">",
            "> Belle semaine,",
            "> Camille, direction des opérations",
            "",
            "_Données fictives (démo)._",
          ].join("\n"),
        } as never);
        return;
      }
      case "occupancy":
      case "report": {
        await send({ type: "typing" });
        const toolName = intent.kind === "occupancy" ? "get_occupancy" : "get_revenue_report";
        const args: Record<string, unknown> = intent.week ? { week: intent.week } : {};
        const { client, tool } = await getTool(toolName);

        // Le rapport est toujours un widget (bonus). L'occupation suit le mode.
        const effective: DisplayMode = intent.kind === "report" ? "widget" : mode;

        if (effective === "widget") {
          const { result, widget } = await callMcpTool(client, MCP_URL, conversationId, tool, args);
          if (result.isError || !widget) {
            await send(textOf(result) || "Je n'ai pas pu obtenir les données.");
            return;
          }
          const lead = intent.kind === "occupancy"
            ? "Voici l'occupation. Cassis est le point faible : simulez une offre directement dans le widget."
            : "Voici le rapport de revenu, généré par le serveur MCP Mirelys.";
          await send({
            type: "message",
            textFormat: "extendedmarkdown",
            text: [lead, widgetMarkdown(widget)].join("\n\n"),
          } as never);
          return;
        }

        const result = (await client.callTool({ name: tool.name, arguments: args })) as CallToolResult;
        if (result.isError) {
          await send(textOf(result));
          return;
        }
        if (effective === "carte") {
          const data = result.structuredContent as unknown as OccupancyLike;
          lastOccupancy.set(conversationId, data);
          await send({ type: "message", attachments: [cardAttachment(occupancyCard(data))] } as never);
          return;
        }
        await send(textOf(result));
        return;
      }
    }
  } catch (error) {
    console.error("Erreur de traitement du message", error);
    resetMcpClient();
    await send("Le serveur Mirelys ne répond pas pour l'instant. Réessayez dans quelques secondes.");
  }
});

// Acte 2 : clic sur un bouton de la carte adaptive (Action.Execute).
app.on("card.action", async ({ activity }) => {
  const action = (activity.value as { action?: { verb?: string; data?: Record<string, unknown> } }).action;
  if (action?.verb !== "simulate_offer") {
    return { statusCode: 200, type: "application/vnd.microsoft.activity.message", value: "Action inconnue." } as never;
  }
  try {
    const client = await getMcpClient();
    const { hotel, discountPct, week } = action.data ?? {};
    const result = (await client.callTool({ name: "simulate_offer", arguments: { hotel, discountPct, week } })) as CallToolResult;
    if (result.isError) {
      return { statusCode: 200, type: "application/vnd.microsoft.activity.message", value: textOf(result) } as never;
    }
    const sim = result.structuredContent as unknown as SimulationLike;
    const base = lastOccupancy.get(activity.conversation.id) ?? (
      (await client.callTool({ name: "get_occupancy", arguments: { week } })).structuredContent as unknown as OccupancyLike
    );
    return { statusCode: 200, type: "application/vnd.microsoft.card.adaptive", value: occupancyCard(base, sim) } as never;
  } catch (error) {
    console.error("Action de carte en échec", error);
    resetMcpClient();
    return { statusCode: 500, type: "application/vnd.microsoft.error", value: { code: "InternalError", message: "Serveur Mirelys indisponible." } } as never;
  }
});

// Acte 3 : appels d'outils depuis le widget, relayés au serveur MCP sans passer par le modèle.
app.on("widget.callTool", async ({ activity }): Promise<IHtmlWidgetCallToolResponse> => {
  try {
    return (
      (await handleMcpWidgetTool(activity)) ?? {
        responseType: "htmlwidget/calltoolresult",
        callToolResult: { content: [{ type: "text", text: "Widget inconnu." }], structuredContent: {}, isError: true },
      } as IHtmlWidgetCallToolResponse
    );
  } catch (error) {
    console.error("Widget tool failed.", error);
    resetMcpClient();
    return {
      responseType: "htmlwidget/calltoolresult",
      callToolResult: { content: [{ type: "text", text: "Le serveur Mirelys n'a pas répondu." }], structuredContent: {}, isError: true },
    } as IHtmlWidgetCallToolResponse;
  }
});

await app.start(process.env.PORT ?? 3978);
console.log(`Agent Exploitation Mirelys démarré (MCP : ${MCP_URL})`);
