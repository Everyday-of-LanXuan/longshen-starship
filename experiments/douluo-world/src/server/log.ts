/**
 * 日志层：只用 LogTape（CLAUDE.md 日志规范）。
 */
import { configureSync, getConsoleSink, getLogger } from '@logtape/logtape';

let configured = false;

export function configureLogging(): void {
  if (configured) return;
  configured = true;
  configureSync({
    sinks: { console: getConsoleSink() },
    loggers: [
      { category: ['logtape', 'meta'], lowestLevel: 'warning', sinks: ['console'] },
      { category: ['ship'], lowestLevel: 'info', sinks: ['console'] },
    ],
  });
}

export function appLogger(module: string) {
  return getLogger(['ship', module]);
}
