/**
 * 服务端日志。
 *
 * 只在 Worker 入口配置一次（`sink` 用 LogTape 默认 console sink，不自定义格式）。
 * 库代码只取 logger 并记录诊断信息；用户可见提示由消息协议返回，日志不当 UI 用。
 */

import { configureSync, getConsoleSink, getLogger, type Logger } from '@logtape/logtape';

let configured = false;

/** Worker 入口调用一次；重复调用（例如模块热重载）会被忽略。 */
export function configureLogging(): void {
  if (configured) return;
  configured = true;
  configureSync({
    sinks: { console: getConsoleSink() },
    loggers: [
      { category: ['app'], lowestLevel: 'info', sinks: ['console'] },
      // LogTape 自身的诊断日志默认会刷屏，只留警告以上。
      { category: ['logtape', 'meta'], lowestLevel: 'warning', sinks: ['console'] },
    ],
  });
}

/** 取 `app` 分类下的 logger：`getLogger(['app', 'ship'])`。 */
export function appLogger(module: string): Logger {
  return getLogger(['app', module]);
}
