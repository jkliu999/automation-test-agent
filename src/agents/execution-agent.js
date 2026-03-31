import { runExecute } from '../core/orchestrator.js'

export async function runExecutionAgent(config, plan, artifacts) {
  return runExecute(config, plan, artifacts)
}
