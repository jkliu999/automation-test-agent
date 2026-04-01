import path from 'node:path'
import { listFiles, readJson, readText } from '../utils/fs.js'
import { maybeEnhanceAnalysis } from '../llm/index.js'

const MODULE_KEYWORDS = {
  order: ['order', 'checkout', 'cart'],
  payment: ['payment', 'pay', 'billing'],
  user: ['user', 'login', 'auth', 'account'],
  report: ['report', 'export', 'dashboard'],
  api: ['api', 'controller', 'handler', 'route'],
  web: ['page', 'component', 'web', 'view', 'tsx', 'jsx', 'html']
}

function collectKeywordsFromText(text) {
  const normalized = text.toLowerCase()
  const matched = new Set()
  for (const [moduleName, words] of Object.entries(MODULE_KEYWORDS)) {
    if (words.some(word => normalized.includes(word))) {
      matched.add(moduleName)
    }
  }
  return [...matched]
}

function inferSuites({ trigger, modules, changedFiles, openApi }) {
  const joined = changedFiles.join(' ').toLowerCase()
  const moduleSet = new Set(modules)
  const suites = new Set()

  if (moduleSet.has('web') || joined.includes('tsx') || joined.includes('page')) {
    suites.add('webSmoke')
  }

  if (moduleSet.has('api') || openApi.pathCount > 0 || joined.includes('handler')) {
    suites.add('apiRegression')
  }

  if (moduleSet.has('order') || moduleSet.has('payment')) {
    suites.add('orderPaymentE2E')
    suites.add('dataConsistency')
  }

  if (trigger === 'release') {
    suites.add('releaseValidation')
  }

  if (trigger === 'schedule') {
    suites.add('patrol')
  }

  if (trigger === 'pr') {
    suites.add('releaseValidation')
  }

  if (moduleSet.has('report')) {
    suites.add('dataConsistency')
  }

  return [...suites]
}

function inferRisk(modules, changedFiles) {
  const count = changedFiles.length
  const hasMoneyFlow =
    modules.includes('order') || modules.includes('payment')
  if (hasMoneyFlow) return 'high'
  if (count >= 10) return 'high'
  if (count >= 4) return 'medium'
  return 'low'
}

async function loadChangedFiles(config) {
  if (Array.isArray(config.changedFiles) && config.changedFiles.length > 0) {
    return config.changedFiles
  }

  if (config.diffPath) {
    const diff = await readText(config.diffPath, '')
    const lines = diff.split('\n')
    const files = lines
      .filter(line => line.startsWith('diff --git '))
      .map(line => {
        const parts = line.split(' ')
        const target = parts[3] ?? ''
        return target.replace(/^b\//, '')
      })
      .filter(Boolean)
    return [...new Set(files)]
  }

  return []
}

async function loadOpenApiSummary(config) {
  const openApi = await readJson(config.openApiPath, {})
  const paths = Object.keys(openApi?.paths ?? {})
  return {
    pathCount: paths.length,
    paths
  }
}

export async function analyzeProject(config) {
  const changedFiles = await loadChangedFiles(config)
  const prdText = await readText(config.prdPath, '')
  const openApi = await loadOpenApiSummary(config)
  const repoFiles = await listFiles(config.repoPath, 300)
  const repoRelative = repoFiles.map(file => path.relative(config.repoPath, file))

  const moduleKeywords = new Set([
    ...collectKeywordsFromText(prdText),
    ...collectKeywordsFromText(changedFiles.join(' ')),
    ...collectKeywordsFromText(repoRelative.join(' ')),
    ...collectKeywordsFromText(openApi.paths.join(' '))
  ])

  const modules = [...moduleKeywords].sort()
  const recommendedSuites = inferSuites({
    trigger: config.trigger,
    modules,
    changedFiles,
    openApi
  })
  const risk = inferRisk(modules, changedFiles)

  const baseline = {
    modules,
    risk,
    recommendedSuites
  }

  let llmEnhancement = null
  try {
    llmEnhancement = await maybeEnhanceAnalysis(config, {
      projectName: config.projectName,
      trigger: config.trigger,
      baseline,
      changedFiles,
      openApiPaths: openApi.paths,
      prdText
    })
  } catch (error) {
    llmEnhancement = {
      error: error instanceof Error ? error.message : String(error)
    }
  }

  const finalModules = [
    ...new Set([
      ...modules,
      ...((llmEnhancement?.modules ?? []).filter(Boolean))
    ])
  ].sort()
  const finalRecommendedSuites = [
    ...new Set([
      ...recommendedSuites,
      ...((llmEnhancement?.recommendedSuites ?? []).filter(Boolean))
    ])
  ]
  const finalRisk =
    llmEnhancement?.risk === 'low' ||
    llmEnhancement?.risk === 'medium' ||
    llmEnhancement?.risk === 'high'
      ? llmEnhancement.risk
      : risk

  return {
    projectName: config.projectName,
    trigger: config.trigger,
    repoPath: config.repoPath,
    changedFiles,
    modules: finalModules,
    risk: finalRisk,
    openApi,
    recommendedSuites: finalRecommendedSuites,
    notableFlows: llmEnhancement?.notableFlows ?? [],
    assumptions: llmEnhancement?.assumptions ?? [],
    llmEnhancement:
      llmEnhancement && !llmEnhancement.error ? llmEnhancement : undefined,
    llmEnhancementError: llmEnhancement?.error,
    summary: {
      changedFileCount: changedFiles.length,
      repoFileSample: repoRelative.slice(0, 50)
    }
  }
}
