type Level = 'info' | 'warn' | 'error' | 'debug'

function log(level: Level, message: string, data?: unknown) {
  const ts = new Date().toISOString()
  const prefix = {
    info:  '📋',
    warn:  '⚠️ ',
    error: '❌',
    debug: '🔍',
  }[level]

  const base = `${prefix} [${ts}] ${message}`

  if (data !== undefined) {
    console[level === 'debug' ? 'log' : level](base, data)
  } else {
    console[level === 'debug' ? 'log' : level](base)
  }
}

export const logger = {
  info:  (msg: string, data?: unknown) => log('info',  msg, data),
  warn:  (msg: string, data?: unknown) => log('warn',  msg, data),
  error: (msg: string, data?: unknown) => log('error', msg, data),
  debug: (msg: string, data?: unknown) => log('debug', msg, data),
}
