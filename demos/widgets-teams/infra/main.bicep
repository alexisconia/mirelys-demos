// Démo Mirelys : widgets HTML dans Teams avec un serveur MCP.
// Déploiement : `azd up` depuis demos/widgets-teams. Aucun secret : identité managée partout.
targetScope = 'subscription'

@minLength(1)
@maxLength(40)
@description('Nom de l\'environnement azd (préfixe des ressources).')
param environmentName string

@minLength(1)
@description('Région Azure des ressources.')
param location string

@description('Nom affiché du bot.')
param botDisplayName string = 'Agent Exploitation Mirelys'

var tags = { 'azd-env-name': environmentName, demo: 'mirelys-widgets-teams' }
var token = toLower(uniqueString(subscription().id, environmentName, location))

resource rg 'Microsoft.Resources/resourceGroups@2024-03-01' = {
  name: 'rg-${environmentName}'
  location: location
  tags: tags
}

module resources 'resources.bicep' = {
  name: 'resources'
  scope: rg
  params: {
    location: location
    tags: tags
    token: token
    botDisplayName: botDisplayName
  }
}

output AZURE_RESOURCE_GROUP string = rg.name
output AZURE_CONTAINER_REGISTRY_ENDPOINT string = resources.outputs.registryLoginServer
output AZURE_CONTAINER_REGISTRY_NAME string = resources.outputs.registryName
output MCP_URL string = resources.outputs.mcpUrl
output AGENT_URL string = resources.outputs.agentUrl
output BOT_ID string = resources.outputs.botId
output BOT_TENANT_ID string = tenant().tenantId
