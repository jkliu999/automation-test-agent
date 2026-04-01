import { readText } from '../utils/fs.js'
import { maybeEnhancePlan } from '../llm/index.js'
import { mergePlanEnhancement } from '../utils/plan-merge.js'

function buildApiRegressionSuite(config, analysis) {
  const cases = []
  if (analysis.openApi.paths.includes('/health')) {
    cases.push({
      id: 'API-HEALTH-001',
      name: 'GET /health returns 200',
      type: 'api',
      request: {
        method: 'GET',
        url: `${config.baseUrl}/health`
      },
      assertions: [{ type: 'status', equals: 200 }]
    })
  }

  analysis.openApi.paths.slice(0, 5).forEach((routePath, index) => {
    if (routePath === '/health') return
    cases.push({
      id: `API-SMOKE-${String(index + 1).padStart(3, '0')}`,
      name: `Smoke check for ${routePath}`,
      type: 'api',
      request: {
        method: routePath.includes('{') ? 'GET' : 'GET',
        url: `${config.apiBaseUrl}${routePath.replace('{id}', 'test-id')}`
      },
      assertions: [{ type: 'statusIn', equals: [200, 201, 202, 204, 404] }]
    })
  })

  return {
    suiteId: 'api-regression',
    type: 'apiRegression',
    priority: analysis.risk === 'high' ? 'high' : 'medium',
    cases
  }
}

function buildWebSmokeSuite(config, analysis) {
  const entryPaths = config?.web?.entryPaths ?? ['/', '/login']
  const cases = entryPaths.map((entryPath, index) => ({
    id: `WEB-SMOKE-${String(index + 1).padStart(3, '0')}`,
    name: `Open ${entryPath}`,
    type: 'web',
    target: {
      url: `${config.baseUrl}${entryPath}`
    },
    assertions: [{ type: 'documentContains', equals: '</' }]
  }))

  return {
    suiteId: 'web-smoke',
    type: 'webSmoke',
    priority: analysis.risk === 'high' ? 'high' : 'medium',
    cases
  }
}

function buildOrderPaymentSuite(config) {
  return {
    suiteId: 'order-payment-e2e',
    type: 'orderPaymentE2E',
    priority: 'high',
    cases: [
      {
        id: 'E2E-ORDER-001',
        name: 'Create order endpoint reachable',
        type: 'api',
        request: {
          method: 'POST',
          url: `${config.apiBaseUrl}/orders`,
          body: { sku: 'test-sku-001', quantity: 1 }
        },
        assertions: [{ type: 'statusIn', equals: [200, 201, 202, 400, 401] }]
      },
      {
        id: 'E2E-PAYMENT-001',
        name: 'Payment endpoint reachable',
        type: 'api',
        request: {
          method: 'POST',
          url: `${config.apiBaseUrl}/payments`,
          body: { orderId: 'test-order', amount: 100 }
        },
        assertions: [{ type: 'statusIn', equals: [200, 201, 202, 400, 401] }]
      }
    ]
  }
}

function buildReleaseValidationSuite(config) {
  return {
    suiteId: 'release-validation',
    type: 'releaseValidation',
    priority: 'high',
    cases: [
      {
        id: 'REL-API-001',
        name: 'Release health gate',
        type: 'api',
        request: {
          method: 'GET',
          url: `${config.baseUrl}/health`
        },
        assertions: [{ type: 'status', equals: 200 }]
      }
    ]
  }
}

function buildDataConsistencySuite() {
  return {
    suiteId: 'data-consistency',
    type: 'dataConsistency',
    priority: 'medium',
    cases: [
      {
        id: 'DATA-001',
        name: 'Order and payment consistency placeholder',
        type: 'db',
        command:
          'echo "Provide a DB shell command in config.db.shellCommand to enable DB checks."'
      }
    ]
  }
}

function buildPatrolSuite(config) {
  return {
    suiteId: 'patrol',
    type: 'patrol',
    priority: 'medium',
    cases: [
      {
        id: 'PATROL-001',
        name: 'Home page patrol',
        type: 'web',
        target: { url: `${config.baseUrl}/` },
        assertions: [{ type: 'documentContains', equals: '</' }]
      },
      {
        id: 'PATROL-002',
        name: 'API health patrol',
        type: 'api',
        request: { method: 'GET', url: `${config.baseUrl}/health` },
        assertions: [{ type: 'status', equals: 200 }]
      }
    ]
  }
}

export async function createTestPlan(config, analysis) {
  const suites = []
  const enabledSuites = config.suites ?? {}
  const selected = new Set(analysis.recommendedSuites)

  if (enabledSuites.webSmoke && selected.has('webSmoke')) {
    suites.push(buildWebSmokeSuite(config, analysis))
  }
  if (enabledSuites.apiRegression && selected.has('apiRegression')) {
    suites.push(buildApiRegressionSuite(config, analysis))
  }
  if (enabledSuites.orderPaymentE2E && selected.has('orderPaymentE2E')) {
    suites.push(buildOrderPaymentSuite(config))
  }
  if (enabledSuites.releaseValidation && selected.has('releaseValidation')) {
    suites.push(buildReleaseValidationSuite(config))
  }
  if (enabledSuites.dataConsistency && selected.has('dataConsistency')) {
    suites.push(buildDataConsistencySuite(config))
  }
  if (enabledSuites.patrol && selected.has('patrol')) {
    suites.push(buildPatrolSuite(config))
  }

  let plan = {
    projectName: config.projectName,
    trigger: config.trigger,
    risk: analysis.risk,
    modules: analysis.modules,
    suites
  }

  let llmEnhancement = null
  try {
    const prdText = await readText(config.prdPath, '')
    llmEnhancement = await maybeEnhancePlan(config, {
      projectName: config.projectName,
      analysis,
      plan,
      prdText
    })
  } catch (error) {
    llmEnhancement = {
      error: error instanceof Error ? error.message : String(error)
    }
  }

  if (llmEnhancement && !llmEnhancement.error) {
    plan = mergePlanEnhancement(plan, llmEnhancement)
    plan.llmEnhancement = llmEnhancement
  }

  if (llmEnhancement?.error) {
    plan.llmEnhancementError = llmEnhancement.error
  }

  return plan
}
