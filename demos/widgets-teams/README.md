# Widgets HTML dans Teams avec un serveur MCP

Voir `SPEC.md` (source de vérité). Cas fictif Mirelys Hotels & Resorts, données synthétiques.

```
mcp/        Serveur MCP « mirelys-ops-mcp » (outils, ressources ui://, widgets HTML, banc d'essai)
agent/      Agent Teams SDK TypeScript (modes texte / carte / widget, route widget.callTool)
infra/      Bicep (ACR, Container Apps, identité managée, Azure Bot + canal Teams)
teams-app/  Manifeste Teams et script de paquet (sideload)
copilot-app/ Agent déclaratif Microsoft 365 Copilot + plugin MCP (même serveur, même widget)
copilot-plugin/ Plugin Microsoft 365 Copilot construit avec WIQD : agent + 3 skills + connecteur MCP
azure.yaml  Projet azd : `azd up` déploie tout
```

## État

| Jalon | État |
|---|---|
| 1. Squelette Azure (Bicep, Dockerfiles, azd) | Déployé le 9 décembre avec `azd up` (France Central, `rg-mirelys-demo`) : MCP et agent répondent. |
| 2. MCP complet | Fait : 4 outils, 2 ressources `ui://`, 8 tests unitaires. |
| 3. Widgets + banc d'essai + 3 modes | Fait : widget occupation (inline, plein écran, simulation, confirmation, publication, `ui/update-model-context`), widget rapport, banc d'essai local. Modes texte / carte / widget dans l'agent. |
| 4 bis. App Teams « Mirelys Exploitation Center » | Onglet Tableau de bord (`/dashboard`) + onglet Conversation ; les offres publiées par l'agent apparaissent en direct. Paquet 1.0.3 à recharger dans Teams. |
| 4. Agent Teams | Déployé, testé de bout en bout contre le serveur MCP. **Reste à charger le paquet dans Teams et à essayer.** |
| 5. Rapport (bonus) | Fait (widget `ui://mirelys/revenue-report`). |
| 6. Enregistrements | À faire. |

## Déployer (une commande)

Prérequis : `az login` et `azd auth login` **sur le tenant et l'abonnement de démo**, droits de création de ressources et d'un Azure Bot.

```sh
cd demos/widgets-teams
azd auth login --tenant-id <tenant-démo>
azd env new mirelys-demo --location francecentral --subscription <id-abonnement>
azd up
```

`azd up` crée l'infrastructure, construit les images dans l'ACR (`remoteBuild`, Docker local inutile), les déploie, puis génère `teams-app/build/mirelys-agent.zip` (hook `postprovision`). Rejouable.

Puis dans Teams : Applications > Gérer vos applications > Charger une application personnalisée > `mirelys-agent.zip`.

Sorties utiles : `azd env get-values` (`MCP_URL`, `AGENT_URL`, `BOT_ID`).

## Microsoft 365 Copilot (même serveur MCP)

Agent déclaratif « Mirelys Exploitation » avec un plugin MCP (`RemoteMCPServer`, découverte dynamique des outils, authentification `None` pour la démo). Ici, c'est **Copilot qui choisit l'outil** ; le widget `ui://mirelys/occupancy` est le même que dans Teams.

```sh
./copilot-app/build-package.sh   # lit MCP_URL dans azd, produit copilot-app/build/mirelys-copilot.zip
```

Charger le zip dans Teams (Applications > Charger une application personnalisée), puis ouvrir https://m365.cloud.microsoft/chat, choisir l'agent « Mirelys Exploitation », accepter la connexion au serveur MCP.

Écarts Copilot / Teams documentés (« Supported MCP Apps capabilities in Copilot ») et traités :
- `hostContext.availableDisplayModes` absent : le widget tente quand même le plein écran (Copilot le prend en charge).
- `host-context-changed` absent : le widget ne sait pas quand l'utilisateur quitte le plein écran (bouton « Réduire » disponible).
- CORS : le serveur accepte les origines `*.widget-renderer.usercontent.microsoft`.
- Robustesse : la semaine est acceptée sous la forme que le modèle choisit (« 15 décembre », 2026-12-15T00:00:00Z, 15/12, W51…) et l'en-tête `Accept` est complété si le client n'annonce pas les deux formats exigés par le SDK (sinon 406). Chaque requête est journalisée (`az containerapp logs show -g rg-mirelys-demo -n <ca-mcp-…> --tail 50`).
- Vérifié le 10 décembre (journal du serveur) : dans Copilot, le widget appelle bien les outils réservés au widget (`_meta.ui.visibility: ["app"]` : optimize_portfolio, optimize_offer…).
- **Cache de Copilot** : après une modification des outils côté serveur, Copilot a continué à échouer pendant la soirée (il listait les outils sans jamais les appeler), puis tout a fonctionné le lendemain matin sans autre changement. Après toute modification des outils, prévoir du délai et tester dans une nouvelle conversation avant une démo. Les correctifs appliqués entre-temps (semaine en texte libre, schémas à type unique, CORS) restent en place ; on ne sait pas lequel a compté.

Prérequis : licence Microsoft 365 Copilot, chargement d'applications personnalisées autorisé.

## Plugin Microsoft 365 Copilot (WIQD)

`copilot-plugin/` est un projet Work IQ Dev Tools (WIQD 1.3.0) qui regroupe dans un seul paquet :

- **l'agent déclaratif** « Mirelys Exploitation » (instructions, 4 suggestions, action MCP vers le serveur pour les widgets) ;
- **trois skills** (`appPackage/skills/`) : `optimiser-une-offre`, `rapport-de-revenu-hebdomadaire`, `annonce-d-offre-multilingue` ;
- **un connecteur MCP distant** (`agentConnectors`) vers le serveur Azure, avec la description des outils (`mcp-tools.json`, capturée depuis `tools/list`).

Prérequis : Node.js ≥ 24.15 (WIQD le vérifie ; `nvm use 24`), EULA WIQD accepté, `wiqd auth login --interactive` dans un vrai terminal.

```sh
cd demos/widgets-teams/copilot-plugin
wiqd plugin validate --mode source      # contrôles hors ligne
wiqd plugin provision --env local       # enregistre le plugin dans le tenant (portée personnelle)
wiqd plugin package --env local         # appPackage/build/appPackage.local.zip
wiqd plugin validate --mode package --package-file appPackage/build/appPackage.local.zip
```

État au 10 décembre : validation source et validation du paquet par le service Microsoft 365 réussies (0 erreur, 0 avertissement), plugin provisionné en portée personnelle. Le paquet hors ligne (`--offline`) ne prend pas en charge l'agent : il faut provisionner. Partage : `wiqd plugin share` ; catalogue de l'organisation : `wiqd plugin publish` (approbation administrateur).

### Scénario Copilot : les briques dans le chat, puis l'agent

Deux points d'entrée sur le même serveur MCP :

| Point d'entrée | Utilisé par | Outils |
|---|---|---|
| `/mcp/texte` | connecteur du plugin (chat Copilot) | `get_occupancy_summary`, `get_offer_recommendations`, `get_revenue_summary` : texte seul, lecture seule |
| `/mcp` | agent « Mirelys Exploitation plugin » (et agent Teams) | widgets, simulation, optimiseur, publication après confirmation |

**Acte A, chat Copilot sans agent : skills + connecteur, texte seul.** Dans Copilot Chat (pas dans l'agent), plugin activé :

1. « Quel est le taux d'occupation des hôtels Mirelys la semaine du 15 décembre ? » : réponse texte (`get_occupancy_summary`).
2. « Quel hôtel faut-il soutenir et avec quelle remise ? » : skill `optimiser-une-offre` + `get_offer_recommendations` : tableau texte, Cassis 15 %, potentiel +28,1 k€.
3. « Prépare le point de revenu de la semaine 51 pour le comité de direction » : skill `rapport-de-revenu-hebdomadaire` + `get_revenue_summary` : synthèse en 4 blocs.
4. « Rédige l'annonce de l'offre de -15 % sur Coast Cassis pour les équipes et les clients » : skill `annonce-d-offre-multilingue` : 5 langues.

À dire : les skills apportent le savoir-faire métier, le connecteur les données ; tout reste du texte, et le chat ne peut rien publier.

**Acte B, l'agent « Mirelys Exploitation plugin » : l'expérience complète.**

5. « Quel est le taux d'occupation de Coast Cassis la semaine du 15 décembre ? » : texte (même réponse, mais l'agent connaît déjà son contexte et propose le tableau de bord).
6. « Montre-moi l'occupation de tous les hôtels » : widget, carte, optimiseur de portefeuille, courbe déplaçable.
7. Publier l'offre : confirmation « Action sensible », affiche en 5 langues, « Annoncer aux équipes ».

À dire : l'agent ajoute une identité et des règles (instructions, suggestions), l'interface interactive (MCP Apps) et l'action encadrée (publication après confirmation), sur les mêmes données et les mêmes skills.

Le choix des outils est fait par Copilot : probable, pas garanti ; répéter les phrases avant la démo. Après chaque modification des outils, prévoir le délai de prise en compte de Copilot.

Si le contrat `mcp-tools.json` change côté serveur, le recapturer (voir l'historique git) puis reprovisionner.

## Essayer en local (sans Teams)

```sh
cd demos/widgets-teams/mcp && npm ci
ENABLE_HARNESS=true npm run dev
# Ouvrir http://localhost:3001/harness : émule l'hôte Teams (handshake, taille, tools/call, plein écran, contexte)
```

Tests : `npm test` dans `mcp/` et dans `agent/` (le test de l'agent démarre le serveur MCP et fait l'aller-retour widget → `handleMcpWidgetTool` → MCP).

## Script de la démo

Script détaillé à dérouler (phrases à copier, texte à dire, redémarrage après `azd down`) : [`SCRIPT-DEMO.md`](SCRIPT-DEMO.md).

**Ressources Azure supprimées le 10 décembre 2026** (`azd down`) : pour tout reconstruire, suivre « Redémarrer la démo » dans `SCRIPT-DEMO.md`.

L'app Teams « **Mirelys Exploitation Center** » (version 1.0.3) a deux onglets : **Tableau de bord** (l'« app existante », servie par le serveur MCP sur `/dashboard`) et **Conversation** (l'Agent Exploitation).

Suggestions de l'onglet Conversation (`commandLists` du manifeste, au-dessus de la zone de saisie), formulées en questions : « Comment est l'occupation S51 ? », « Et l'occupation en semaine 52 ? », « Quel revenu en semaine 51 ? », « Peux-tu rédiger l'annonce ? », « Où en est l'offre publiée ? », « Peux-tu répondre en texte / en carte / en widget ? », « Que sais-tu faire ? ». Chaque titre est envoyé tel quel et routé par `agent/src/intent.ts` (test dans `agent/test`) ; `mode texte` / `mode carte` / `mode widget` restent acceptés.

**Acte 0, l'app existante.** Ouvrir l'app : le tableau de bord interactif (5 indicateurs avec mini-courbe, carte de France à anneaux d'occupation, courbes S50 à S52 avec seuil 60 %, revenu et budget par hôtel, fiche « Point faible de la semaine » sur Cassis, « Offres actives » vide). Survoler les courbes (détail par semaine), cliquer la légende pour masquer un hôtel, toucher un hôtel sur la carte ou les barres pour le sélectionner. Le tableau des données reste dans « Voir les données en tableau ». Message : Mirelys a déjà son app de suivi dans Teams.

**Acte 1, l'agent dans la même app.** Onglet Conversation :

1. `mode texte` puis « Comment est l'occupation la semaine du 15 décembre ? »
2. `mode carte`, même question : tableau + boutons 10 / 15 / 20 % (Action.Execute, carte mise à jour).
3. `mode widget`, même question : carte de France (Cassis pulse en rouge) + barres + badge « ⚡ appels MCP · 0 token de modèle ».
3 bis. « Agrandir » : tableau de bord pleine page. À droite, l'optimiseur de portefeuille (un appel `optimize_portfolio`) : +28,1 k€ de potentiel, Cassis en tête. Changer de semaine (S50 / S51 / S52) : carte, barres et classement se mettent à jour.
4. Toucher Cassis (carte ou ligne) : plein écran, la courbe revenu/remise se dessine, étoile sur l'optimum (un seul appel `optimize_offer`).
5. Faire glisser la courbe (doigt ou souris) ou le curseur : barres, pastille de la carte, indicateurs et gain en k€ bougent en direct, sans réseau. Puis « ★ Aller à l'optimum » : le curseur glisse jusqu'à 15 % (+13,4 k€, indice 117). Dire à voix haute l'hypothèse fictive.
6. « Publier l'offre » → « Action sensible » → « Confirmer » : l'affiche de l'offre défile en FR / EN / ES / IT / DE.
7. « 📣 Annoncer aux équipes » : le widget poste un message dans la conversation (`ui/message`) et l'agent répond avec le brouillon d'annonce.

**Acte 2, retour à l'app existante.** Onglet Tableau de bord : notification « Nouvelle offre publiée par l'agent », Cassis sélectionné automatiquement : anneau de la carte à 66 %, projection en pointillés sur la courbe (48 % → 66 %), jauge « → 66 % projeté avec l'offre », « Offres actives » et indicateurs mis à jour (occupation projetée 75,8 %, gain estimé +13,4 k€) (rafraîchissement toutes les 5 s). Message : l'agent agit dans le système existant.

**Acte 3, Copilot.** Basculer sur Microsoft 365 Copilot avec le plugin (voir « Scénario Copilot » plus bas).

Bonus : « Fais-moi le rapport de revenu de la semaine 51 ».

**Avant chaque répétition**, remettre le tableau de bord à zéro (les offres publiées sont en mémoire, une seule réplique) :

```sh
RG=$(azd env get-value AZURE_RESOURCE_GROUP)
MCP=$(az containerapp list -g $RG --query "[?starts_with(name,'ca-mcp-')].name | [0]" -o tsv)
az containerapp revision restart -g $RG -n $MCP \
  --revision $(az containerapp revision list -g $RG -n $MCP --query "[?properties.trafficWeight==\`100\`].name | [0]" -o tsv)
```

Version de repli sans ces ajouts : tag `v1-stable` (`git checkout v1-stable && azd deploy`).

## Choix et écarts à la spec

- **Pas de modèle de langage ce soir.** L'agent choisit l'outil par mots-clés (`agent/src/intent.ts`) et répond avec le `content` de l'outil. C'est déterministe pour le direct et évite la dépendance au quota d'un modèle. Brancher Azure OpenAI / Foundry reste une évolution ; ne pas dire en démo que le modèle choisit l'outil.
- **Identité du bot** : identité managée affectée par l'utilisateur (`msaAppType: UserAssignedMSI`), la même que celle qui tire les images. Le Teams SDK l'utilise via `CLIENT_ID` = `MANAGED_IDENTITY_CLIENT_ID` (cas « Same as client id » documenté dans `AppOptions`). Aucun secret.
- **Routes des widgets en mémoire** (code Learn) : `maxReplicas: 1` sur l'agent. Après un redémarrage, les widgets des anciens messages répondent « Ce widget n'est plus disponible » : reposer la question. À rendre durable en production.
- **Repli du widget** : si l'hôte n'envoie pas `ui/notifications/tool-result` dans les 1,5 s, le widget appelle lui-même `get_occupancy` (outil visible `app`).
- `callMcpTool`, `handleMcpWidgetTool`, `correlationIdOf`, `widgetMarkdown` : aides de l'exemple Learn (pas des exports du SDK), copiées dans `agent/src/`.

## Ce que la documentation ne dit pas (noté, pas inventé)

- Versions : rien dans la doc. Épinglées au premier essai : `@microsoft/teams.apps` / `teams.api` / `teams.cards` 2.2.2, `@modelcontextprotocol/sdk` 1.32.2, Node 22 dans les images.
- La doc Learn envoie `appInfo` dans `ui/initialize`, la spec MCP Apps 2026-01-26 montre `clientInfo` : les widgets envoient les deux.
- Version du manifeste Teams requise pour les widgets : non précisée. Manifeste 1.19 utilisé ; à ajuster si Teams refuse.
- Activation tenant : la doc dit seulement que les administrateurs peuvent désactiver les bots qui envoient des widgets. À vérifier sur le tenant de démo.
- Forme exacte de `ui/notifications/tool-result` envoyée par Teams à partir de `toolOutput` : non décrite ; le widget accepte le `CallToolResult` standard et a le repli ci-dessus.
