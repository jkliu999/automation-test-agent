export async function sendNotifications(config, report) {
  const notifications = config.notifications ?? []
  const outputs = []

  for (const notification of notifications) {
    if (notification.type === 'stdout') {
      console.log('[notification]')
      console.log(report.summaryLine)
      outputs.push({ type: 'stdout', ok: true })
      continue
    }

    if (notification.type === 'webhook' && notification.url) {
      try {
        const response = await fetch(notification.url, {
          method: 'POST',
          headers: {
            'content-type': 'application/json'
          },
          body: JSON.stringify(report)
        })
        outputs.push({
          type: 'webhook',
          ok: response.ok,
          status: response.status
        })
      } catch (error) {
        outputs.push({
          type: 'webhook',
          ok: false,
          error: error instanceof Error ? error.message : String(error)
        })
      }
    }
  }

  return outputs
}
