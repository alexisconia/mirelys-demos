#!/bin/sh
# Génère copilot-app/build/mirelys-copilot.zip (agent déclaratif + plugin MCP) à partir de MCP_URL (sortie azd).
set -e
cd "$(dirname "$0")"
MCP_URL="${MCP_URL:-$(azd env get-value MCP_URL 2>/dev/null || true)}"
if [ -z "$MCP_URL" ]; then
  echo "MCP_URL introuvable (lancer azd provision d'abord, ou exporter MCP_URL)." >&2
  exit 1
fi
mkdir -p build
sed "s#\${MCP_URL}#$MCP_URL#g" ai-plugin.template.json > build/ai-plugin.json
cp manifest.json declarativeAgent.json color.png outline.png build/
(cd build && rm -f mirelys-copilot.zip && zip -q mirelys-copilot.zip manifest.json declarativeAgent.json ai-plugin.json color.png outline.png)
echo "Paquet Copilot prêt : $(pwd)/build/mirelys-copilot.zip (MCP $MCP_URL)"
