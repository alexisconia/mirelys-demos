#!/bin/sh
# Variante « outils figés » : les définitions d'outils sont dans le paquet (mcp-tools.json),
# Copilot ne les découvre pas à l'exécution. Produit build/mirelys-copilot-figes.zip.
set -e
cd "$(dirname "$0")"
MCP_URL="${MCP_URL:-$(azd env get-value MCP_URL 2>/dev/null || true)}"
[ -n "$MCP_URL" ] || { echo "MCP_URL introuvable." >&2; exit 1; }
mkdir -p build/figes
sed "s#\${MCP_URL}#$MCP_URL#g" ai-plugin.pinned.template.json > build/figes/ai-plugin.json
sed 's/"version": "1.0.0"/"version": "1.0.1"/' manifest.json > build/figes/manifest.json
cp declarativeAgent.json mcp-tools.json color.png outline.png build/figes/
(cd build/figes && rm -f ../mirelys-copilot-figes.zip && zip -q ../mirelys-copilot-figes.zip manifest.json declarativeAgent.json ai-plugin.json mcp-tools.json color.png outline.png)
echo "Paquet Copilot (outils figés) : $(pwd)/build/mirelys-copilot-figes.zip"
