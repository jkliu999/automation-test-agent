import { analyzeProject } from '../core/analyzer.js'

export async function runImpactAnalyzerAgent(config) {
  return analyzeProject(config)
}
