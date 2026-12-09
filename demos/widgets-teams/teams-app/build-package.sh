#!/bin/sh
# Génère teams-app/build/mirelys-agent.zip à partir des sorties azd (BOT_ID).
# Lancé automatiquement après `azd provision`, ou à la main : ./teams-app/build-package.sh
set -e
cd "$(dirname "$0")"
BOT_ID="${BOT_ID:-$(azd env get-value BOT_ID 2>/dev/null || true)}"
if [ -z "$BOT_ID" ]; then
  echo "BOT_ID introuvable (lancer azd provision d'abord, ou exporter BOT_ID)." >&2
  exit 1
fi
mkdir -p build
sed "s/\${BOT_ID}/$BOT_ID/g" manifest.template.json > build/manifest.json
cp color.png outline.png build/
(cd build && rm -f mirelys-agent.zip && zip -q mirelys-agent.zip manifest.json color.png outline.png)
echo "Paquet Teams prêt : $(pwd)/build/mirelys-agent.zip (bot $BOT_ID)"
