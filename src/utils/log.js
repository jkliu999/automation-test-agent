export function logInfo(message, data) {
  if (data !== undefined) {
    console.log(`[info] ${message}`, data)
    return
  }
  console.log(`[info] ${message}`)
}

export function logWarn(message, data) {
  if (data !== undefined) {
    console.warn(`[warn] ${message}`, data)
    return
  }
  console.warn(`[warn] ${message}`)
}

export function logError(message, data) {
  if (data !== undefined) {
    console.error(`[error] ${message}`, data)
    return
  }
  console.error(`[error] ${message}`)
}
