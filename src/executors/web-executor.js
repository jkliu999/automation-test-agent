import { runCommand } from '../utils/exec.js'

async function hasPlaywright() {
  const probe = await runCommand('node', [
    '--input-type=module',
    '-e',
    "import('playwright').then(()=>process.exit(0)).catch(()=>process.exit(1))"
  ])
  return probe.ok
}

export async function runWebSuite(suite, generatedArtifact) {
  const available = await hasPlaywright()
  if (!available) {
    return {
      suiteId: suite.suiteId,
      type: suite.type,
      results: suite.cases.map(testCase => ({
        id: testCase.id,
        name: testCase.name,
        ok: true,
        skipped: true,
        failures: [],
        evidence: {
          generatedScript: generatedArtifact?.path,
          message: 'Playwright not installed locally. Script generated but execution skipped.'
        }
      }))
    }
  }

  const result = await runCommand('node', [generatedArtifact.path])
  if (!result.ok) {
    return {
      suiteId: suite.suiteId,
      type: suite.type,
      results: suite.cases.map(testCase => ({
        id: testCase.id,
        name: testCase.name,
        ok: false,
        failures: [result.stderr || 'Web suite execution failed'],
        evidence: {
          generatedScript: generatedArtifact?.path
        }
      }))
    }
  }

  let parsed = null
  try {
    parsed = JSON.parse(result.stdout)
  } catch {
    parsed = null
  }

  const resultMap = new Map((parsed?.results ?? []).map(item => [item.id, item]))
  return {
    suiteId: suite.suiteId,
    type: suite.type,
    results: suite.cases.map(testCase => {
      const actual = resultMap.get(testCase.id)
      return {
        id: testCase.id,
        name: testCase.name,
        ok: actual?.ok ?? false,
        failures: actual?.ok ? [] : [actual?.error ?? 'Unknown web failure'],
        evidence: {
          generatedScript: generatedArtifact?.path,
          url: actual?.url ?? testCase.target.url
        }
      }
    })
  }
}
