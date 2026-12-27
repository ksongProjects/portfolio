export type FeatureServiceKey = 'finance' | 'budget' | 'mini-games'

type FeatureServiceDefinition = {
  key: FeatureServiceKey
  label: string
  envVar: string
  description: string
  gatewayRoute: string
  /** Public address used when the variable is not set. */
  defaultUrl?: string
}

export type FeatureServiceStatus = FeatureServiceDefinition & {
  baseUrl: string | null
  isConfigured: boolean
}

const featureServices: Record<FeatureServiceKey, FeatureServiceDefinition> = {
  finance: {
    key: 'finance',
    label: 'Finance service',
    envVar: 'FINANCE_SERVICE_URL',
    description: 'Real-time portfolio pricing, holdings snapshots, and market-data adapters.',
    gatewayRoute: '/api/finance',
  },
  budget: {
    key: 'budget',
    label: 'Budget service',
    envVar: 'BUDGET_SERVICE_URL',
    description: 'Budget plans, transaction categorization, and forecasting workflows.',
    gatewayRoute: '/api/budget',
  },
  'mini-games': {
    key: 'mini-games',
    label: 'Mini games server',
    envVar: 'MINI_GAMES_SERVICE_URL',
    description: 'Live matches of Puddle Kings. Browsers and the phone app connect to it directly by WebSocket.',
    gatewayRoute: '/api/mini-games',
    defaultUrl: 'https://mini-games-server-production.up.railway.app',
  },
}

function sanitizeServiceUrl(value?: string | null) {
  const trimmed = value?.trim()

  if (!trimmed) {
    return null
  }

  try {
    const parsed = new URL(trimmed)

    if (!['http:', 'https:'].includes(parsed.protocol)) {
      return null
    }

    return parsed.toString().replace(/\/$/, '')
  } catch {
    return null
  }
}

export function getFeatureServiceStatus(key: FeatureServiceKey): FeatureServiceStatus {
  const definition = featureServices[key]
  const baseUrl = sanitizeServiceUrl(process.env[definition.envVar] || definition.defaultUrl)

  return {
    ...definition,
    baseUrl,
    isConfigured: baseUrl !== null,
  }
}
