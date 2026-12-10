---
name: rapport-de-revenu-hebdomadaire
description: Produit le point de revenu hebdomadaire des hôtels Mirelys pour le comité de direction (revenu, occupation, écart au budget, hôtels à surveiller). À utiliser quand l'utilisateur demande un rapport de revenu, un chiffre d'affaires, un écart au budget, un point hebdo, un bilan de la semaine ou une synthèse pour le CODIR. Données fictives de démonstration.
---

# Rapport de revenu hebdomadaire

Format du point de revenu que la direction des opérations Mirelys présente chaque lundi au comité de direction. Toutes les données viennent du serveur MCP Mirelys et sont fictives.

## Quand utiliser cette skill

- « Fais-moi le rapport de revenu de la semaine 51 », « où en est-on par rapport au budget ? », « prépare le point pour le CODIR ».

## Comment faire

1. Récupère les chiffres de la semaine (2026-W51 par défaut) : `get_revenue_summary` (texte) dans le chat Copilot ; dans l'agent, `get_revenue_report` affiche en plus le widget des indicateurs et du détail par hôtel.
2. Rédige ensuite une synthèse en français, structurée ainsi, en moins de 120 mots :
   - **En une phrase** : revenu de la semaine, taux d'occupation, écart au budget (signe et pourcentage).
   - **Ce qui tient** : les hôtels au-dessus du budget, avec leur écart.
   - **Ce qui décroche** : les hôtels sous le budget, avec leur écart, du plus grave au moins grave.
   - **Action proposée** : une seule recommandation concrète, par exemple optimiser une offre sur l'hôtel le plus en retard (renvoie vers la skill « optimiser-une-offre »).
3. Pour la semaine 51, les repères sont : 412 k€, 71 % d'occupation, −1,8 % sur le budget ; Coast Nice et Coast Biarritz au-dessus, Signature La Baule et Coast Cassis en dessous.

## Points d'attention

- Écris les montants en k€ et les pourcentages avec une virgule décimale (−1,8 %), à la française.
- Ton professionnel et sobre : pas d'emoji dans une synthèse destinée au comité de direction.
- Seule la semaine 51 a un rapport de revenu dans les données de démonstration. Pour une autre semaine, dis-le et propose plutôt l'occupation (outil `get_occupancy`).
- N'invente aucun chiffre et rappelle en fin de synthèse que les données sont fictives.
