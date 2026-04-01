function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function normalizeCase(testCase) {
  if (!isPlainObject(testCase) || typeof testCase.id !== 'string') {
    return null
  }
  return testCase
}

export function mergePlanEnhancement(plan, enhancement) {
  if (!enhancement) return plan

  const nextPlan = {
    ...plan,
    notes: [...(plan.notes ?? []), ...(enhancement.notes ?? [])],
    suites: plan.suites.map(suite => {
      const extras = enhancement.extraCasesBySuiteId?.[suite.suiteId]
      if (!Array.isArray(extras) || extras.length === 0) {
        return suite
      }

      const existingIds = new Set(suite.cases.map(testCase => testCase.id))
      const mergedCases = [...suite.cases]
      for (const extra of extras) {
        const normalized = normalizeCase(extra)
        if (!normalized || existingIds.has(normalized.id)) continue
        mergedCases.push(normalized)
      }

      return {
        ...suite,
        cases: mergedCases
      }
    })
  }

  for (const extraSuite of enhancement.extraSuites ?? []) {
    if (!isPlainObject(extraSuite) || typeof extraSuite.suiteId !== 'string') {
      continue
    }
    if (nextPlan.suites.some(suite => suite.suiteId === extraSuite.suiteId)) {
      continue
    }
    nextPlan.suites.push({
      ...extraSuite,
      cases: Array.isArray(extraSuite.cases)
        ? extraSuite.cases.map(normalizeCase).filter(Boolean)
        : []
    })
  }

  return nextPlan
}
