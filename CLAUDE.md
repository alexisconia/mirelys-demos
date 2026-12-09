# Instructions pour Claude Code

- Lire `demos/widgets-teams/SPEC.md` avant toute chose : c'est la source de vérité de la démo.
- Travailler jalon par jalon (section 9 de la spec), une branche et une PR par jalon, tests à jour.
- Priorité : la démo tourne sur Azure (Bicep + `azd up`). Le tunnel de développement ne sert qu'à déboguer.
- Pas de secret dans le code, les images ou le HTML des widgets. Identité managée d'abord.
- Données synthétiques seulement, en français. Aucun nom de client réel.
- Quand la documentation ne dit pas quelque chose (versions, limites, API expérimentales des widgets Teams), le noter dans le README du dossier au lieu de l'inventer.
- Lire la page Learn « Send HTML widgets » et « Serve MCP-generated HTML widgets », puis la spécification MCP Apps (version 2026-01-26), avant d'écrire le serveur MCP ou un widget.
