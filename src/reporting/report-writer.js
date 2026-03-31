import path from 'node:path'
import { writeJson, writeText } from '../utils/fs.js'

function summarize(runResults) {
  let total = 0
  let passed = 0
  let failed = 0
  let skipped = 0

  for (const suiteResult of runResults) {
    for (const result of suiteResult.results) {
      total += 1
      if (result.skipped) {
        skipped += 1
      } else if (result.ok) {
        passed += 1
      } else {
        failed += 1
      }
    }
  }

  return { total, passed, failed, skipped }
}

function toMarkdown(report) {
  const lines = [
    `# Test Report`,
    ``,
    `- Project: ${report.projectName}`,
    `- Trigger: ${report.trigger}`,
    `- Risk: ${report.risk}`,
    `- Total: ${report.summary.total}`,
    `- Passed: ${report.summary.passed}`,
    `- Failed: ${report.summary.failed}`,
    `- Skipped: ${report.summary.skipped}`,
    ``
  ]

  for (const suite of report.suites) {
    lines.push(`## ${suite.suiteId}`)
    lines.push(``)
    for (const result of suite.results) {
      const status = result.skipped ? 'SKIPPED' : result.ok ? 'PASS' : 'FAIL'
      lines.push(`- [${status}] ${result.id} ${result.name}`)
      if (result.failures?.length) {
        lines.push(`  - Failures: ${result.failures.join(' | ')}`)
      }
    }
    lines.push(``)
  }

  return `${lines.join('\n')}\n`
}

export async function writeReports(config, analysis, plan, runResults) {
  const summary = summarize(runResults)
  const report = {
    projectName: config.projectName,
    trigger: config.trigger,
    risk: analysis.risk,
    modules: analysis.modules,
    summary,
    summaryLine: `${config.projectName}: total=${summary.total}, passed=${summary.passed}, failed=${summary.failed}, skipped=${summary.skipped}`,
    plan,
    suites: runResults
  }

  const jsonPath = path.join(config.outputDir, 'report.json')
  const markdownPath = path.join(config.outputDir, 'report.md')
  await writeJson(jsonPath, report)
  await writeText(markdownPath, toMarkdown(report))

  return {
    report,
    jsonPath,
    markdownPath
  }
}
