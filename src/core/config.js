import path from 'node:path'
import { readJson } from '../utils/fs.js'

export async function loadConfig(configPath) {
  const config = await readJson(configPath)
  if (!config) {
    throw new Error(`Config not found or invalid JSON: ${configPath}`)
  }

  const outputDir = config.outputDir ?? path.resolve(process.cwd(), 'artifacts')
  return {
    ...config,
    configPath,
    outputDir
  }
}

export function parseCliArgs(argv) {
  const args = [...argv]
  const command = args[0] ?? 'run'
  let configPath = ''

  for (let index = 1; index < args.length; index += 1) {
    const current = args[index]
    if (current === '--config') {
      configPath = args[index + 1] ?? ''
      index += 1
    }
  }

  if (!configPath) {
    throw new Error('Missing required --config <path>')
  }

  return { command, configPath }
}
