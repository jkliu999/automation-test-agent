import { runCommand } from '../utils/exec.js'

export async function runDbSuite(suite, config) {
  const results = []
  const shellCommand = config?.db?.shellCommand ?? ''

  for (const testCase of suite.cases) {
    if (!config?.db?.enabled || !shellCommand) {
      results.push({
        id: testCase.id,
        name: testCase.name,
        ok: true,
        skipped: true,
        failures: [],
        evidence: {
          message: 'DB executor disabled. Configure config.db.enabled and config.db.shellCommand.'
        }
      })
      continue
    }

    const commandParts = shellCommand.split(' ').filter(Boolean)
    const [command, ...args] = commandParts
    const result = await runCommand(command, [...args, testCase.command])
    results.push({
      id: testCase.id,
      name: testCase.name,
      ok: result.ok,
      failures: result.ok ? [] : [result.stderr || 'DB command failed'],
      evidence: {
        stdout: result.stdout.slice(0, 600),
        stderr: result.stderr.slice(0, 600)
      }
    })
  }

  return {
    suiteId: suite.suiteId,
    type: suite.type,
    results
  }
}
