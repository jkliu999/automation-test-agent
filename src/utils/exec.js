import { spawn } from 'node:child_process'

export async function runCommand(command, args = [], options = {}) {
  return new Promise(resolve => {
    const child = spawn(command, args, {
      cwd: options.cwd,
      env: { ...process.env, ...options.env },
      stdio: ['ignore', 'pipe', 'pipe']
    })

    let stdout = ''
    let stderr = ''

    child.stdout.on('data', chunk => {
      stdout += chunk.toString()
    })

    child.stderr.on('data', chunk => {
      stderr += chunk.toString()
    })

    child.on('close', code => {
      resolve({
        ok: code === 0,
        code: code ?? -1,
        stdout,
        stderr
      })
    })

    child.on('error', error => {
      resolve({
        ok: false,
        code: -1,
        stdout,
        stderr: `${stderr}\n${error.message}`.trim()
      })
    })
  })
}
