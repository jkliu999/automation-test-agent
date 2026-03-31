import { createTestPlan } from '../core/planner.js'

export async function runCasePlannerAgent(config, analysis) {
  return createTestPlan(config, analysis)
}
