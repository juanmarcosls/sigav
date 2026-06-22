"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.logger = void 0;
function log(level, message, data) {
    const ts = new Date().toISOString();
    const prefix = {
        info: '📋',
        warn: '⚠️ ',
        error: '❌',
        debug: '🔍',
    }[level];
    const base = `${prefix} [${ts}] ${message}`;
    if (data !== undefined) {
        console[level === 'debug' ? 'log' : level](base, data);
    }
    else {
        console[level === 'debug' ? 'log' : level](base);
    }
}
exports.logger = {
    info: (msg, data) => log('info', msg, data),
    warn: (msg, data) => log('warn', msg, data),
    error: (msg, data) => log('error', msg, data),
    debug: (msg, data) => log('debug', msg, data),
};
//# sourceMappingURL=logger.js.map