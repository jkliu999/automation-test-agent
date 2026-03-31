export async function runApiSuite(suite) {
  const results = []

  for (const testCase of suite.cases) {
    const requestInit = {
      method: testCase.request.method,
      headers: {
        'content-type': 'application/json'
      }
    }

    if (testCase.request.body !== undefined) {
      requestInit.body = JSON.stringify(testCase.request.body)
    }

    try {
      const response = await fetch(testCase.request.url, requestInit)
      const text = await response.text()
      const assertionFailures = []

      for (const assertion of testCase.assertions) {
        if (assertion.type === 'status' && response.status !== assertion.equals) {
          assertionFailures.push(
            `expected status ${assertion.equals}, got ${response.status}`
          )
        }
        if (
          assertion.type === 'statusIn' &&
          !assertion.equals.includes(response.status)
        ) {
          assertionFailures.push(
            `expected status in ${assertion.equals.join(', ')}, got ${response.status}`
          )
        }
      }

      results.push({
        id: testCase.id,
        name: testCase.name,
        ok: assertionFailures.length === 0,
        status: response.status,
        failures: assertionFailures,
        evidence: {
          url: testCase.request.url,
          responseSnippet: text.slice(0, 400)
        }
      })
    } catch (error) {
      results.push({
        id: testCase.id,
        name: testCase.name,
        ok: false,
        status: 0,
        failures: [
          error instanceof Error ? error.message : String(error)
        ],
        evidence: {
          url: testCase.request.url
        }
      })
    }
  }

  return {
    suiteId: suite.suiteId,
    type: suite.type,
    results
  }
}
