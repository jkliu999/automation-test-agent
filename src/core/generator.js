import path from 'node:path'
import { ensureDir, writeJson, writeText } from '../utils/fs.js'

function buildWebScriptContent(suite) {
  const targets = suite.cases
    .map(testCase => `  { id: ${JSON.stringify(testCase.id)}, url: ${JSON.stringify(testCase.target.url)} }`)
    .join(',\n')

  return `import { chromium } from 'playwright'

const targets = [
${targets}
]

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage()
  const results = []

  for (const target of targets) {
    try {
      await page.goto(target.url, { waitUntil: 'domcontentloaded', timeout: 30000 })
      const content = await page.content()
      results.push({
        id: target.id,
        ok: content.includes('</'),
        url: target.url
      })
    } catch (error) {
      results.push({
        id: target.id,
        ok: false,
        url: target.url,
        error: error instanceof Error ? error.message : String(error)
      })
    }
  }

  await browser.close()
  console.log(JSON.stringify({ suiteId: ${JSON.stringify(suite.suiteId)}, results }, null, 2))
}

main().catch(error => {
  console.error(error)
  process.exit(1)
})
`
}

export async function generateArtifacts(config, plan) {
  const generatedDir = path.join(config.outputDir, 'generated-tests')
  await ensureDir(generatedDir)
  const artifacts = []

  for (const suite of plan.suites) {
    if (suite.type === 'webSmoke' || suite.type === 'patrol') {
      const scriptPath = path.join(generatedDir, `${suite.suiteId}.playwright.js`)
      await writeText(scriptPath, buildWebScriptContent(suite))
      artifacts.push({
        suiteId: suite.suiteId,
        type: suite.type,
        path: scriptPath
      })
      continue
    }

    const jsonPath = path.join(generatedDir, `${suite.suiteId}.json`)
    await writeJson(jsonPath, suite)
    artifacts.push({
      suiteId: suite.suiteId,
      type: suite.type,
      path: jsonPath
    })
  }

  return artifacts
}
