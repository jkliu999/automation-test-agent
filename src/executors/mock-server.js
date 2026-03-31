import http from 'node:http'

export async function startMockServer(config) {
  if (!config?.mockServer?.enabled) {
    return null
  }

  const routes = config.mockServer.routes ?? {}
  const port = config.mockServer.port ?? 3456

  const server = http.createServer((request, response) => {
    const method = request.method ?? 'GET'
    const url = request.url ?? '/'
    const key = `${method} ${url}`
    const route = routes[key]

    if (!route) {
      response.writeHead(404, { 'content-type': 'application/json' })
      response.end(JSON.stringify({ error: `Route not found: ${key}` }))
      return
    }

    response.writeHead(route.status ?? 200, route.headers ?? {})
    response.end(route.body ?? '')
  })

  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, '127.0.0.1', () => {
      server.removeListener('error', reject)
      resolve()
    })
  })

  return {
    port,
    close: () =>
      new Promise((resolve, reject) => {
        server.close(error => {
          if (error) {
            reject(error)
            return
          }
          resolve()
        })
      })
  }
}
