---
name: optimiser-une-offre
description: Analyse l'occupation des hôtels Mirelys pour une semaine et recommande la remise qui maximise le revenu. À utiliser quand l'utilisateur parle d'occupation, de taux de remplissage, d'hôtel peu rempli, de remise, de promotion, d'offre à lancer ou demande « que faire pour remplir Cassis ? ». Données fictives de démonstration.
---

# Optimiser une offre

Méthode de la direction des opérations Mirelys Hotels & Resorts pour décider d'une remise ciblée. Toutes les données viennent du serveur MCP Mirelys et sont fictives.

## Quand utiliser cette skill

- L'utilisateur veut savoir comment se remplissent les hôtels sur une semaine.
- Il cherche quel hôtel soutenir, avec quelle remise, et ce que cela rapporterait.
- Formulations typiques : « occupation de la semaine du 15 décembre », « quel hôtel est en retard ? », « faut-il faire une promo sur Cassis ? ».

## Comment faire

1. Commence par l'occupation : `get_occupancy_summary` (texte). Passe une date (2026-12-15) ou une semaine ISO (2026-W51). Sans précision, utilise 2026-W51 (semaine du 14 décembre 2026).
   - **Dans le chat Copilot** (outils texte du connecteur) : enchaîne avec `get_offer_recommendations` et présente un tableau texte (hôtel, remise, occupation avant → après, gain en k€), puis le potentiel total. Termine en indiquant que la simulation interactive et la publication se font dans l'agent « Mirelys Exploitation plugin ».
   - **Dans l'agent** : n'ouvre le tableau de bord interactif (`get_occupancy`) que si l'utilisateur demande à voir, afficher, comparer ou simuler.
2. Avec le tableau de bord, le widget affiche la carte, les barres et l'optimiseur. Dans ta réponse, reste court : cite l'hôtel le plus faible avec son taux et son écart à la semaine précédente, puis la moyenne du groupe.
3. Invite l'utilisateur à toucher l'hôtel dans le widget, ou à cliquer sur « Agrandir » pour voir l'optimiseur de portefeuille. La courbe revenu / remise se calcule dans le widget, sans nouvel échange avec toi.
4. Si l'utilisateur te demande directement une recommandation chiffrée, donne la remise optimale et le gain estimé tels que le widget ou les outils les ont renvoyés. Pour Coast Cassis en semaine 51 : 15 %, occupation 48 % → 66 %, indice de revenu 117, environ +13,4 k€.
5. Rappelle l'hypothèse fictive du modèle : +1,2 point d'occupation par point de remise jusqu'à 15 %, +0,4 au-delà.

## Points d'attention

- Ne publie jamais une offre toi-même. La publication se fait dans le widget, après la confirmation « Action sensible » de l'utilisateur.
- N'invente aucun chiffre : utilise uniquement ceux renvoyés par les outils.
- Si une semaine n'a pas de données (seules les semaines 50, 51 et 52 de 2026 existent), dis-le et propose la semaine la plus proche.
- Pour un bilan financier de la semaine, utilise plutôt la skill « rapport-de-revenu-hebdomadaire ». Pour annoncer une offre déjà publiée, utilise « annonce-d-offre-multilingue ».
