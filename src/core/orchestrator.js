import path from 'node:path'
import { analyzeProject } from './analyzer.js'
import { createTestPlan } from './planner.js'
import { generateArtifacts } from './generator.js'
import { writeJson } from '../utils/fs.js'
import { runApiSuite } from '../executors/api-executor.js'
import { runDbSuite } from '../executors/db-executor.js'
import { runWebSuite } from '../executors/web-executor.js'
import { startMockServer } from '../executors/mock-server.js'
import { writeReports } from '../reporting/report-writer.js'
import { sendNotifications } from '../executors/notify-executor.js'

function findArtifact(artifacts, suiteId) {
  return artifacts.find(item => item.suiteId === suiteId)
}

export async function runAnalyze(config) {
  const analysis = await analyzeProject(config)
  await writeJson(path.join(config.outputDir, 'analysis.json'), analysis)
  return analysis
}

export async function runPlan(config, analysis) {
  const plan = await createTestPlan(config, analysis)
  await writeJson(path.join(config.outputDir, 'test-plan.json'), plan)
  return plan
}

export async function runGenerate(config, plan) {
  const artifacts = await generateArtifacts(config, plan)
  await writeJson(path.join(config.outputDir, 'generated-tests.json'), artifacts)
  return artifacts
}

export async function runExecute(config, plan, artifacts) {
  const runResults = []

  for (const suite of plan.suites) {
    if (
      suite.type === 'apiRegression' ||
      suite.type === 'orderPaymentE2E' ||
      suite.type === 'releaseValidation'
    ) {
      runResults.push(await runApiSuite(suite))
      continue
    }

    if (suite.type === 'webSmoke' || suite.type === 'patrol') {
      runResults.push(
        await runWebSuite(suite, findArtifact(artifacts, suite.suiteId))
      )
      continue
    }

    if (suite.type === 'dataConsistency') {
      runResults.push(await runDbSuite(suite, config))
      continue
    }
  }

  await writeJson(path.join(config.outputDir, 'run-results.json'), runResults)
  return runResults
}

export async function runPipeline(config) {
  const mockServer = await startMockServer(config)
  try {
    const analysis = await runAnalyze(config)
    const plan = await runPlan(config, analysis)
    const artifacts = await runGenerate(config, plan)
    const runResults = await runExecute(config, plan, artifacts)
    const reports = await writeReports(config, analysis, plan, runResults)
    const notifications = await sendNotifications(config, reports.report)

    return {
      analysis,
      plan,
      artifacts,
      runResults,
      reports,
      notifications
    }
  } finally {
    if (mockServer) {
      await mockServer.close()
    }
  }
}
