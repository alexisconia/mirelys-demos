# Script de démo : Mirelys Exploitation Center (Teams) et Microsoft 365 Copilot

Cas fictif Mirelys Hotels & Resorts, données synthétiques. App Teams « Mirelys Exploitation Center » version 1.0.3.
Personnage : Camille, directrice d'exploitation.

Légende : **Tu fais** = action à l'écran, *« … »* = texte à dire.

---

## Avant de commencer (10 minutes avant)

> **Ressources Azure supprimées ?** Suivre d'abord « Redémarrer la démo après suppression des ressources Azure », en fin de document (à faire la veille).

1. **Remettre le tableau de bord à zéro** (les offres publiées en répétition restent en mémoire) :

   ```sh
   cd demos/widgets-teams
   RG=$(azd env get-value AZURE_RESOURCE_GROUP)
   MCP=$(az containerapp list -g $RG --query "[?starts_with(name,'ca-mcp-')].name | [0]" -o tsv)
   az containerapp revision restart -g $RG -n $MCP \
     --revision $(az containerapp revision list -g $RG -n $MCP --query "[?properties.trafficWeight==\`100\`].name | [0]" -o tsv)
   ```

2. **Teams** : vérifier que l'app est en version 1.0.3, ouvrir une conversation propre.
3. **Copilot** : préparer deux nouvelles conversations, une dans Copilot Chat (plugin activé), une dans l'agent « Mirelys Exploitation plugin ».
4. **Répéter une fois les phrases Copilot** : le choix de l'outil par Copilot est probable, pas garanti.
5. **Plan B** : la vidéo de secours est prête.

---

## Partie 1 : Teams, app « Mirelys Exploitation Center »

### Acte 0 : l'app existante (≈ 30 s)

**Tu fais :** ouvrir l'app, onglet **Tableau de bord**.

**À l'écran :**

- 5 indicateurs : occupation moyenne 71,3 %, revenu 412 k€, écart au budget −1,8 %, 1 hôtel sous 60 %, 0 offre active.
- Carte de France avec les anneaux d'occupation, courbes S50 à S52 avec le seuil de 60 %.
- Fiche « Point faible de la semaine » : Coast Cassis, 48 %.

**Tu fais :** survoler une courbe (détail de la semaine), toucher Biarritz sur la carte (les autres hôtels s'estompent).

> *« Camille dirige l'exploitation de Mirelys. Voici l'app qu'elle utilise déjà tous les jours dans Teams : occupation, revenu, budget. Cette semaine, un hôtel décroche : Coast Cassis, à 48 %, sous notre seuil de 60. L'app le montre, mais elle ne propose rien. »*

### Acte 1 : l'agent dans la même app (≈ 2 min 30)

**Tu fais :** onglet **Conversation**. Les questions sont dans les suggestions, au-dessus de la zone de saisie.

#### 1. Le texte

- Envoyer :

  ```text
  Peux-tu répondre en texte ?
  ```
- Puis :

  ```text
  Comment est l'occupation S51 ?
  ```
- À l'écran : Biarritz 91 %, Nice 84 %, La Baule 62 %, Cassis 48 %, moyenne 71,3 %.

> *« Premier niveau : le chat. La réponse est juste, mais il faut tout lire, et on ne peut rien en faire. »*

#### 2. La carte adaptive

- Envoyer :

  ```text
  Peux-tu répondre en carte ?
  ```
- Puis à nouveau :

  ```text
  Comment est l'occupation S51 ?
  ```
- À l'écran : un tableau par hôtel et des boutons 10 / 15 / 20 %. Cliquer 15 % : la carte se met à jour.

> *« Deuxième niveau : la carte adaptive. C'est mieux structuré et il y a des actions. Mais chaque clic repasse par l'agent, et il n'y a pas de visualisation. »*

#### 3. Le widget

- Envoyer :

  ```text
  Peux-tu répondre en widget ?
  ```
- Puis :

  ```text
  Comment est l'occupation S51 ?
  ```
- À l'écran : carte de France où Cassis pulse en rouge, barres, badge « ⚡ appels MCP · 0 token de modèle ».

> *« Troisième niveau : un widget HTML, servi par notre serveur MCP selon le standard MCP Apps. C'est la même donnée, mais cette fois c'est une vraie interface. »*

#### 3 bis. L'optimiseur

- Cliquer **« Agrandir »** : tableau de bord pleine page, optimiseur de portefeuille à droite (+28,1 k€ de potentiel, Cassis en tête).
- Passer de S50 à S51 puis à S52 : la carte, les barres et le classement suivent.

> *« Le widget appelle lui-même le serveur. Pas de modèle, pas de latence de génération. »*

#### 4. La courbe de Cassis

- Toucher Cassis : plein écran, la courbe revenu/remise se dessine, une étoile marque l'optimum.

#### 5. Faire glisser la courbe

- Faire glisser la courbe ou le curseur : barres, carte, indicateurs et gain bougent en direct.
- Cliquer **« ★ Aller à l'optimum »** : le curseur s'arrête à **15 %**, soit **+13,4 k€**, indice 117.

> *« Tout bouge en direct, sans réseau. L'optimum est à 15 % : plus 13 400 euros. Précision importante : l'hypothèse de réaction de la demande est fictive, c'est une démo. »*

#### 6. Publier l'offre

- **« Publier l'offre »** → **« Action sensible »** → **« Confirmer »** : l'affiche défile en FR / EN / ES / IT / DE.

> *« Publier est une action sensible : l'humain confirme. Ensuite, l'offre est prête en cinq langues. »*

#### 7. Annoncer aux équipes

- **« 📣 Annoncer aux équipes »** : le widget poste un message dans la conversation, l'agent répond avec le brouillon d'annonce.
- Option :

  ```text
  Où en est l'offre publiée ?
  ```

> *« Le widget peut aussi relancer l'agent. L'interface et la conversation travaillent ensemble. »*

### Acte 2 : retour à l'app existante (≈ 30 s)

**Tu fais :** revenir sur l'onglet **Tableau de bord**, sans recharger (mise à jour automatique toutes les 5 s).

**À l'écran :**

- Notification « Nouvelle offre publiée par l'agent ».
- Cassis sélectionné automatiquement : anneau à **66 %**, projection 48 % → 66 % en pointillés sur la courbe.
- Jauge : « → 66 % projeté avec l'offre ».
- Indicateurs : 1 offre active, occupation projetée 75,8 %, gain estimé +13,4 k€.

> *« Et voilà le point clé : l'agent n'a pas seulement répondu. Il a agi dans le système existant, et l'app de Camille le reflète immédiatement. »*

---

## Partie 2 : Microsoft 365 Copilot (≈ 2 min)

> *« Le même serveur MCP sert aussi Microsoft 365 Copilot. »*

### Acte A : Copilot Chat sans agent (skills + connecteur, texte seul)

Dans Copilot Chat, plugin activé :

1. Envoyer :

   ```text
   Quel est le taux d'occupation des hôtels Mirelys la semaine du 15 décembre ?
   ```

   Résultat : réponse en texte.

2. Envoyer :

   ```text
   Quel hôtel faut-il soutenir et avec quelle remise ?
   ```

   Résultat : skill d'optimisation : tableau (Cassis, 15 %, potentiel +28,1 k€).

3. Envoyer :

   ```text
   Prépare le point de revenu de la semaine 51 pour le comité de direction
   ```

   Résultat : skill de rapport : synthèse en 4 blocs.

4. Envoyer :

   ```text
   Rédige l'annonce de l'offre de -15 % sur Coast Cassis pour les équipes et les clients
   ```

   Résultat : annonce en 5 langues.

> *« Dans le chat, les skills apportent le savoir-faire métier et le connecteur apporte les données. Mais tout reste du texte, et le chat ne peut rien publier. »*

### Acte B : l'agent « Mirelys Exploitation plugin »

5. Envoyer :

   ```text
   Quel est le taux d'occupation de Coast Cassis la semaine du 15 décembre ?
   ```

   Résultat : texte ; l'agent connaît son contexte et propose le tableau de bord.

6. Envoyer :

   ```text
   Montre-moi l'occupation de tous les hôtels
   ```

   Résultat : widget, carte, optimiseur, courbe déplaçable.

7. **Publier l'offre** : confirmation « Action sensible », affiche en 5 langues, « Annoncer aux équipes ».

> *« L'agent ajoute trois choses aux mêmes données et aux mêmes skills : une identité avec ses règles, une interface interactive grâce à MCP Apps, et une action encadrée, la publication après confirmation. »*

### Bonus (si le temps le permet)

Dans Teams ou dans l'agent : rapport de revenu (412 k€, 71 %, −1,8 % sur le budget).

```text
Quel revenu en semaine 51 ?
```

---

## Conclusion (≈ 15 s)

> *« Un seul serveur MCP, trois niveaux de réponse, et deux surfaces : Teams et Copilot. Avec, à chaque fois, l'humain qui confirme avant que l'agent agisse. »*

---

## Pièges à éviter

- **Ne pas dire « le modèle choisit l'outil » dans Teams** : l'agent Teams route par mots-clés (déterministe pour le direct). Dans Copilot, c'est bien Copilot qui choisit.
- **Chiffres et hypothèse de demande fictifs** : le dire à voix haute à l'étape 5.
- **« Ce widget n'est plus disponible »** après un redéploiement : reposer la question.
- **Copilot ne déclenche pas l'outil** : reformuler une fois, puis passer à la vidéo de secours.
- **Repli complet** : tag `v1-stable` (`git checkout v1-stable && azd deploy`).

---

## Redémarrer la démo après suppression des ressources Azure

Le groupe de ressources a été supprimé le 10 décembre 2026 (`azd down --force --purge`). L'environnement azd local `mirelys-demo` est conservé. Ce qui change à la reconstruction :

- **Noms des ressources** : identiques (calculés à partir de l'abonnement, de l'environnement et de la région).
- **Adresses** : le domaine de l'environnement Container Apps est tiré au hasard (ex. `purplestone-1a714844`), donc `MCP_URL` et `AGENT_URL` changent.
- **Identité du bot** : nouvelle identité managée, donc nouveau `BOT_ID`, qui est aussi l'identifiant de l'app Teams.

### 1. Azure (≈ 10 min)

```sh
cd demos/widgets-teams
az login
azd auth login
azd up            # infra + images + déploiement ; génère aussi teams-app/build/mirelys-agent.zip
azd env get-value MCP_URL
azd env get-value BOT_ID
```

Vérifier :

```sh
curl -s "$(azd env get-value MCP_URL | sed 's#/mcp$##')/healthz"
```

### 2. App Teams « Mirelys Exploitation Center »

1. Dans Teams, désinstaller l'ancienne app (elle porte l'ancien `BOT_ID` et ne répond plus).
2. Charger le nouveau paquet : Applications > Gérer vos applications > Charger une application personnalisée.

```text
demos/widgets-teams/teams-app/build/mirelys-agent.zip
```

Si le paquet n'a pas été généré par `azd up` :

```sh
./teams-app/build-package.sh
```

### 3. Plugin Microsoft 365 Copilot (WIQD)

Les adresses du serveur MCP sont écrites dans `copilot-plugin/appPackage/ai-plugin.json` (`/mcp`) et `manifest.json` (`/mcp/texte`). Les remplacer par la nouvelle adresse :

```sh
cd demos/widgets-teams
MCP_URL=$(azd env get-value MCP_URL)
sed -i '' -E "s#https://[^\"]+\.azurecontainerapps\.io/mcp#$MCP_URL#g" \
  copilot-plugin/appPackage/ai-plugin.json copilot-plugin/appPackage/manifest.json
grep -n "azurecontainerapps" copilot-plugin/appPackage/ai-plugin.json copilot-plugin/appPackage/manifest.json
```

Puis reprovisionner (Node ≥ 24.15) :

```sh
cd copilot-plugin
nvm use 24
wiqd auth login --interactive
wiqd plugin validate --mode source
wiqd plugin provision --env local
```

`mcp-tools.json` n'a pas à être recapturé tant que les outils du serveur n'ont pas changé.

Copilot peut mettre plusieurs heures à prendre en compte le nouveau connecteur (constaté le 9 décembre) : **reconstruire la veille de la démo**, puis tester dans une nouvelle conversation.

### 4. Variante sans WIQD (app Copilot simple)

```sh
./copilot-app/build-package.sh   # lit MCP_URL dans azd
```

Charger `copilot-app/build/mirelys-copilot.zip` dans Teams.

### 5. Avant la démo

- Remettre le tableau de bord à zéro (commande en haut de ce document).
- Dérouler une fois le script complet, Teams puis Copilot.

### Pour éteindre à nouveau

```sh
cd demos/widgets-teams
azd down --force --purge
```

Puis désinstaller l'app Teams. Compter une vingtaine de minutes (l'environnement Container Apps est lent à supprimer).
