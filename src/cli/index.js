#!/usr/bin/env node
import process from 'node:process'
import { parseCliArgs, loadConfig } from '../core/config.js'
import {
  runAnalyze,
  runPlan,
  runGenerate,
  runExecute,
  runPipeline
} from '../core/orchestrator.js'
import { readJson } from '../utils/fs.js'
import { logError, logInfo } from '../utils/log.js'

async function main() {
  const { command, configPath } = parseCliArgs(process.argv.slice(2))
  const config = await loadConfig(configPath)

  if (command === 'analyze') {
    const analysis = await runAnalyze(config)
    logInfo('analysis completed', analysis)
    return
  }

  if (command === 'plan') {
    const analysis = await runAnalyze(config)
    const plan = await runPlan(config, analysis)
    logInfo('plan completed', plan)
    return
  }

  if (command === 'generate') {
    const analysis = await runAnalyze(config)
    const plan = await runPlan(config, analysis)
    const artifacts = await runGenerate(config, plan)
    logInfo('artifact generation completed', artifacts)
    return
  }

  if (command === 'run') {
    const output = await runPipeline(config)
    logInfo('run completed', output.reports.report.summary)
    return
  }

  if (command === 'gate') {
    const output = await runPipeline(config)
    const failed = output.reports.report.summary.failed
    logInfo('gate result', output.reports.report.summary)
    if (failed > 0) {
      process.exitCode = 1
    }
    return
  }

  if (command === 'execute-existing') {
    const plan = await readJson(`${config.outputDir}/test-plan.json`)
    const artifacts = await readJson(`${config.outputDir}/generated-tests.json`)
    if (!plan || !artifacts) {
      throw new Error('Missing generated plan/artifacts in outputDir')
    }
    const results = await runExecute(config, plan, artifacts)
    logInfo('execute-existing completed', results)
    return
  }

  throw new Error(`Unknown command: ${command}`)
}

main().catch(error => {
  logError(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
})
