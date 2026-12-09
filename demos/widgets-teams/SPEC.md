# Scénario démo : MCP Mirelys compatible widgets HTML Teams

Cas fictif Mirelys Hotels & Resorts. Démo 2 de « Ignite : De l'innovation à l'impact » (jeudi 10 décembre 2026, 4 min en direct, plan B en vidéo).
Sources : Learn « Send HTML widgets » et « Serve MCP-generated HTML widgets » (préversion, API expérimentales).

## 1. Objectif en une phrase

La démo montre la même réponse sous trois formes : texte, carte adaptive, widget. Un agent Teams (SDK TypeScript) appelle un serveur MCP Mirelys. Le serveur renvoie une interface (`ui://`), l'agent l'affiche comme widget HTML dans Teams, et le widget rappelle le serveur (simulation, confirmation) sans repasser par le modèle.

Le même serveur MCP sert ensuite les MCP Apps dans Microsoft 365 Copilot et Copilot Studio (même ressource `ui://`).

## 2. Scénario de démo (5 minutes) : chat, carte adaptive, widget

Personnage : Camille, directrice d'exploitation Mirelys. Agent : « Agent Exploitation Mirelys ». Même question trois fois, trois niveaux de réponse. L'agent a un mode d'affichage par conversation, choisi par une commande (`mode texte`, `mode carte`, `mode widget`), parce qu'une démo en direct doit être déterministe. Défaut : `texte`.

**Acte 1 : le chat (mode texte).** Camille écrit : « Comment est l'occupation la semaine du 15 décembre ? » L'agent appelle `get_occupancy` et répond en une ou deux phrases avec les chiffres (Coast Biarritz 91 %, Coast Nice 84 %, Signature La Baule 62 %, Coast Cassis 48 %). Ce qui manque : il faut tout lire, on ne peut rien faire de la réponse.

**Acte 2 : la carte adaptive (mode carte).** `mode carte`, même question. Le même résultat d'outil devient une carte adaptive : un tableau par hôtel (occupation, écart à la semaine précédente) et un bouton « Simuler une offre ». Au clic, l'agent renvoie une carte mise à jour (par exemple remise choisie parmi des boutons 10 / 15 / 20 %). Ce qui manque : pas de plein écran, pas de barres, et chaque changement repasse par l'agent.

**Acte 3 : le widget (mode widget).** `mode widget`, même question. `get_occupancy` renvoie la ressource `ui://mirelys/occupancy` et Teams affiche le widget : une barre par hôtel, boutons « Agrandir » et « Simuler une offre ».
1. Camille clique « Simuler une offre » sur Cassis. Le widget passe en plein écran (`ui/request-display-mode`), pastilles 0 / 10 / 15 / 20 %. Chaque clic appelle `simulate_offer` (outil réservé au widget) et met à jour barres, occupation moyenne et indice de revenu, sans repasser par le modèle.
2. Elle choisit 15 % et clique « Publier l'offre ». Le widget affiche une confirmation (« Action sensible »). Au clic sur « Confirmer », il appelle `publish_offer`, puis affiche « Offre publiée ». Il informe le modèle (`ui/update-model-context`) pour que l'agent puisse commenter.

**Bonus (capture si le temps manque).** « Fais-moi le rapport de revenu de la semaine 51 » : `get_revenue_report` génère une page HTML (indicateurs 412 k€ / 71 % / −1,8 %, barres par hôtel 118 / 131 / 84 / 79 k€, écart au budget) et Teams l'affiche.

Tous les chiffres sont fictifs. La simulation repose sur une hypothèse affichée dans le widget : +1,2 point d'occupation par point de remise, fictive. À dire à voix haute.

Maquettes de référence : le canvas « AI in the flow - Maquettes des démos widgets Teams » (cartes Main, Plein-ecran, Action, Rapport). La carte adaptive n'a pas de maquette : à dessiner dans le concepteur de cartes adaptives ou à capturer.

## 3. Architecture

```
Teams  <->  Agent Teams SDK (TypeScript, HTTPS public)  <->  Serveur MCP Mirelys (HTTPS public)
              |  client MCP, extension io.modelcontextprotocol/ui          |  tools + resources ui://
              |  modèle (Azure OpenAI ou Foundry) pour choisir l'outil     |  données synthétiques
              +-- route widget.callTool -> handleMcpWidgetTool ---------->+
```

- Le rapport (étape 5) est généré par le serveur MCP. Dans cette démo, le serveur joue le rôle du conteneur. Un agent hébergé Foundry reste une évolution, à ne pas présenter comme fait.
- Données : fichier JSON en mémoire, pas de base.

## 4. Serveur MCP (`mirelys-ops-mcp`)

TypeScript, SDK MCP officiel, transport Streamable HTTP, sans état. Point d'entrée `/mcp`. Pas d'authentification pour la démo ; si exposé, clé simple en en-tête, jamais de secret dans le HTML.

| Outil | Visibilité (`_meta.ui.visibility`) | Rôle | Ressource liée |
|---|---|---|---|
| `get_occupancy(week)` | `["model","app"]` | Occupation par hôtel | `ui://mirelys/occupancy` |
| `simulate_offer(hotel, discountPct)` | `["app"]` | Recalcul pour le widget, aucun effet | – |
| `publish_offer(hotel, discountPct)` | `["app"]` | Publie l'offre (simulée), renvoie un identifiant | – |
| `get_revenue_report(week)` | `["model","app"]` | Rapport de revenu | `ui://mirelys/revenue-report` |

Règles tirées de la documentation :
- Chaque outil à interface déclare `_meta.ui.resourceUri` avec une URI `ui://`.
- Un outil que le widget doit appeler inclut `"app"` dans la visibilité. `["model"]` seul est refusé pour un appel de widget.
- Les ressources renvoient `mimeType: "text/html;profile=mcp-app"`, avec l'URI demandée, en `text` ou `blob` base64.
- `_meta.ui` de la ressource peut déclarer `domain`, `csp`, `permissions`. Ici : aucune ressource externe, `csp` vide (tout est inline).
- Ne pas renvoyer de `resource_link` (Teams les retire).
- Chaque réponse d'outil porte `content` (texte lisible), `structuredContent` (les données du widget) et `isError`.
- Ne jamais lever d'exception : renvoyer `isError: true` avec un message lisible. Valider les arguments (semaine, hôtel connu, remise entre 0 et 30).

## 5. Widgets HTML

Un seul fichier HTML par ressource, JavaScript et CSS inline, sans framework, en français, texte ≥ 14 px pour le mobile.

- Handshake : le widget envoie `ui/initialize`, puis `ui/notifications/initialized`.
- Hauteur : `ui/notifications/size-changed` à chaque changement (le widget annonce lui-même sa hauteur, l'agent ne l'ajuste pas).
- Appel d'outil : `tools/call` avec `name` et `arguments`.
- Affichage : `ui/request-display-mode` en `inline` ou `fullscreen` (pas de `pip` dans Teams).
- Modèle : `ui/update-model-context` après publication.
- Liens : `ui/open-link` seulement vers des liens Teams autorisés.
- Style : sobre, couleurs contrastées, état de chargement, état d'erreur lisible. Le widget reste utilisable si un appel échoue.
- Le HTML est visible de toute personne qui voit le message : aucun secret.

Les détails exacts du protocole sont dans la spécification MCP Apps (version 2026-01-26, dépôt `modelcontextprotocol/ext-apps`). Lui demander de la lire avant d'écrire le widget.

## 6. Agent Teams (TypeScript)

- Packages `@microsoft/teams.api` et `@microsoft/teams.apps`.
- Client MCP qui déclare `capabilities.extensions["io.modelcontextprotocol/ui"] = { mimeTypes: ["text/html;profile=mcp-app"] }`.
- Paquets : `@modelcontextprotocol/sdk` (Client, CallToolResultSchema, types Tool et CallToolResult) et `@microsoft/teams.api` (IHtmlWidgetPayload, IHtmlWidgetCallToolInvokeActivity, IHtmlWidgetCallToolResponse). Aucune version n'est donnée par la doc : épingler celles qui marchent au premier essai.
- `callMcpTool`, `widgetMarkdown` et `handleMcpWidgetTool` : reprendre le code de la page Learn « Serve MCP-generated HTML widgets » (à vérifier si ce sont des exports du SDK ou des aides de l'exemple ; dans le doute, les copier dans `agent/src/`). `callMcpTool` lit la ressource `ui://`, met `domain` par défaut sur l'origine du serveur, renseigne `toolInput` (arguments) et `toolOutput` (résultat complet), génère le `correlationId` et mémorise la route.
- Pour un outil qui renvoie un widget : `callMcpTool(client, serverUrl, conversationId, tool, args)`, puis envoi d'un message `textFormat: "extendedmarkdown"` contenant un bloc `html-widget` avec le JSON `{type:"widget/mcp-ui", name, domain, html, mcpUrl, correlationId, …}`.
- Toujours renseigner `mcpUrl` : Teams isole le widget sur un domaine propre à l'agent et au serveur.
- Ne pas utiliser `buildHtmlWidgetMessage` ni `buildHtmlWidgetMarkdown` (ils injectent un handshake qui entre en conflit avec celui du widget).
- Route `widget.callTool` : appeler `handleMcpWidgetTool(activity)` en premier ; elle retire `__msteams__` des arguments, ne transmet que les appels d'un widget connu, de la même conversation, et seulement les outils visibles par le widget.
- Réponse au widget : `{responseType:"htmlwidget/calltoolresult", callToolResult:{content, structuredContent, isError}}`, les trois champs toujours renseignés.
- Les routes des widgets (correlationId → client MCP + conversation) sont gardées en mémoire dans l'exemple Learn : suffisant pour la démo, mais alors `maxReplicas: 1` sur le Container App de l'agent (sinon un appel de widget peut tomber sur une réplique qui ne connaît pas la route). À rendre durable en production, car les widgets des anciens messages continuent d'appeler les outils après un redémarrage. À dire dans le README.
- Test : `validateSecurityPolicy` de `@microsoft/teams.apps` sur le HTML de chaque widget.
- Modes d'affichage : un état par conversation (`texte` par défaut, `carte`, `widget`), changé par les commandes `mode texte`, `mode carte`, `mode widget`, interceptées avant le modèle. Le mode ne change pas les outils appelés, seulement le rendu du résultat de `get_occupancy` :
  - `texte` : le modèle répond à partir du `content` de l'outil, sans widget ni carte (ne pas appeler `callMcpTool` avec création de widget, ou ignorer le widget renvoyé).
  - `carte` : l'agent construit une carte adaptive à partir de `structuredContent` (tableau par hôtel, boutons de remise). Les clics arrivent comme une action de carte (Action.Execute ou Action.Submit), l'agent rappelle `simulate_offer` et renvoie la carte mise à jour. Vérifier dans la doc des cartes adaptives du Teams SDK la forme exacte de l'action et de la mise à jour.
  - `widget` : envoi du widget comme décrit ci-dessus.
- Modèle de langage : le plus simple disponible (Azure OpenAI ou Foundry), invite système courte en français : l'agent répond en une phrase et laisse le widget montrer les chiffres.

## 7. Infrastructure Bicep (priorité : la démo tourne sur Azure)

Décision : la démo de jeudi s'appuie sur Azure, pas sur un tunnel local. Le Bicep et le déploiement passent donc avant l'agent complet.

- Groupe de ressources, Log Analytics, registre de conteneurs (ACR), environnement Azure Container Apps.
- Deux Container Apps : `mirelys-ops-mcp` et `mirelys-teams-agent`, entrée HTTPS externe, identité managée, image tirée de l'ACR, une réplique minimale toujours active (`minReplicas: 1`) pour éviter le démarrage à froid pendant la démo ; `maxReplicas: 1` pour l'agent (routes de widgets en mémoire).
- Azure Bot (identité managée, canal Teams), point de terminaison `https://<agent>/api/messages`.
- Modèle de langage : Azure OpenAI ou Foundry, déployé dans le même abonnement ; si un déploiement existe déjà, le réutiliser et passer son nom en paramètre.
- Paramètres : nom d'environnement, région, noms des images, déploiement du modèle. Sorties : URL du serveur MCP, URL de l'agent, ID du bot.
- Déploiement : `azd up` (ou script `az` équivalent) qui construit les images dans l'ACR et déploie. Une seule commande, rejouable.
- Secrets : aucun dans le code ni dans le HTML ; identité managée partout où c'est possible, sinon Key Vault.
- Prérequis à vérifier ce soir : abonnement et droits (création de ressources et d'une inscription de bot), quota du modèle dans la région, widgets HTML activés sur le tenant Teams.

## 8. Application Teams

Manifeste avec un bot (portée personnelle), l'ID de l'inscription du bot, nom « Agent Exploitation Mirelys ». Chargement latéral (sideload) sur le tenant de démo. Vérifier que les widgets HTML sont activés pour le tenant et que les administrateurs n'ont pas désactivé les bots qui envoient des widgets.

## 9. Jalons pour Claude Code (une PR par jalon, testée, Azure en priorité)

1. **Squelette Azure** : Bicep, Dockerfiles, `azd up` avec un serveur MCP minimal et un agent qui répond « bonjour » dans Teams. Objectif : la chaîne Teams → agent → MCP tourne sur Azure le plus tôt possible.
2. **MCP complet** : outils, ressources `ui://`, données synthétiques, tests unitaires, essai avec MCP Inspector, redéploiement.
3. **Widgets** : occupation (inline et plein écran), simulation, confirmation, avec un banc d'essai local qui émule l'hôte (handshake, taille, `tools/call`). Ajouter dans l'agent les trois modes d'affichage (texte, carte adaptive, widget).
4. **Agent Teams** : client MCP, envoi du widget, route `widget.callTool`, stockage des correlationId, essai dans Teams sur le déploiement Azure.
5. **Rapport** : `get_revenue_report` et son widget (bonus).
6. **Enregistrements** : vidéo de la démo qui marche (plan B), captures des états.

Repères horaires (à ajuster) : jalon 1 déployé ce soir avant 20 h ; jalons 2 à 4 avant minuit ; enregistrement de la vidéo plan B jeudi à 7 h. Si Teams n'affiche toujours pas le widget à 8 h, bascule sur les maquettes du canvas et dis-le. Un tunnel de développement reste un secours pour déboguer, pas la cible.

## 10. Points à vérifier ou à décider

- Widgets HTML activés sur le tenant ? Droits Azure pour créer ressources et bot ?
- Modèle de langage disponible pour l'agent ?
- Dépôt GitHub : nom, public ou privé, organisation.
- Les MCP Apps de Copilot Studio ne s'affichent pas dans Teams d'après la documentation : à confirmer sur ton tenant. Ici, Teams est servi par l'agent Teams SDK.
- Noms d'hôtels : Coast (Biarritz, Nice, Cassis) et Signature (La Baule) : cohérents avec la marque Mirelys du canvas ; à confirmer avec ton kit Mirelys.
- Tout est fictif : aucun nom de client réel dans le code ni dans les données.
