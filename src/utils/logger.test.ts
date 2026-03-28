/**
 * 日志系统测试
 */

import {
  LogLevel,
  LogLevelName,
  configureLogger,
  setVerbose,
  getLoggerConfig,
  getLogLevel,
  setLogLevel,
  setLogLevelFromString,
  debug,
  info,
  warn,
  error,
  closeLogger,
  createLogger,
} from './logger.js';

// 保存原始配置
const originalConsole = process.stdout.write;
const originalStderr = process.stderr.write;
let consoleOutput = '';
let stderrOutput = '';

function captureConsole(): void {
  consoleOutput = '';
  stderrOutput = '';
  process.stdout.write = (chunk: string) => {
    consoleOutput += chunk;
    return true;
  };
  process.stderr.write = (chunk: string) => {
    stderrOutput += chunk;
    return true;
  };
}

function restoreConsole(): void {
  process.stdout.write = originalConsole;
  process.stderr.write = originalStderr;
}

function clearOutput(): void {
  consoleOutput = '';
  stderrOutput = '';
}

describe('日志系统', () => {
  beforeEach(() => {
    captureConsole();
    clearOutput();
    // 重置为默认配置
    configureLogger({
      level: LogLevel.INFO,
      consoleEnabled: true,
      file: { enabled: false },
      includeTimestamp: false,
      includeContext: true,
      colorize: false,
    });
    setVerbose(false);
  });

  afterEach(() => {
    restoreConsole();
    closeLogger();
  });

  describe('LogLevel 枚举', () => {
    test('LogLevel 值正确', () => {
      expect(LogLevel.DEBUG).toBe(0);
      expect(LogLevel.INFO).toBe(1);
      expect(LogLevel.WARN).toBe(2);
      expect(LogLevel.ERROR).toBe(3);
    });

    test('LogLevelName 映射正确', () => {
      expect(LogLevelName[LogLevel.DEBUG]).toBe('DEBUG');
      expect(LogLevelName[LogLevel.INFO]).toBe('INFO');
      expect(LogLevelName[LogLevel.WARN]).toBe('WARN');
      expect(LogLevelName[LogLevel.ERROR]).toBe('ERROR');
    });
  });

  describe('configureLogger', () => {
    test('配置日志级别', () => {
      configureLogger({ level: LogLevel.DEBUG });
      expect(getLogLevel()).toBe(LogLevel.DEBUG);
    });

    test('配置控制台输出', () => {
      configureLogger({ consoleEnabled: false });
      info('test');
      expect(consoleOutput).toBe('');
    });

    test('深度合并配置', () => {
      configureLogger({
        level: LogLevel.WARN,
        file: { enabled: true, filePath: './test.log' },
      });

      const config = getLoggerConfig();
      expect(config.level).toBe(LogLevel.WARN);
      expect(config.file.enabled).toBe(true);
      expect(config.file.filePath).toBe('./test.log');
      expect(config.file.maxFileSize).toBe(10 * 1024 * 1024);  // 默认值保留
    });
  });

  describe('setVerbose', () => {
    test('verbose 模式默认关闭', () => {
      expect(getLoggerConfig().level).toBe(LogLevel.INFO);
    });

    test('setVerbose 开启时调整日志级别', () => {
      configureLogger({ level: LogLevel.ERROR });
      setVerbose(true);

      const config = getLoggerConfig();
      expect(config.level).toBe(LogLevel.INFO);  // 自动调整到 INFO
    });
  });

  describe('setLogLevel', () => {
    test('设置日志级别', () => {
      setLogLevel(LogLevel.ERROR);
      expect(getLogLevel()).toBe(LogLevel.ERROR);
    });
  });

  describe('setLogLevelFromString', () => {
    test('有效的日志级别字符串', () => {
      expect(setLogLevelFromString('debug')).toBe(true);
      expect(getLogLevel()).toBe(LogLevel.DEBUG);

      expect(setLogLevelFromString('INFO')).toBe(true);
      expect(getLogLevel()).toBe(LogLevel.INFO);

      expect(setLogLevelFromString('warn')).toBe(true);
      expect(getLogLevel()).toBe(LogLevel.WARN);

      expect(setLogLevelFromString('ERROR')).toBe(true);
      expect(getLogLevel()).toBe(LogLevel.ERROR);
    });

    test('无效的日志级别字符串', () => {
      expect(setLogLevelFromString('invalid')).toBe(false);
      expect(setLogLevelFromString('')).toBe(false);
    });
  });

  describe('日志输出', () => {
    test('debug 日志默认不输出', () => {
      configureLogger({ level: LogLevel.INFO });
      debug('debug message');
      expect(consoleOutput).toBe('');
    });

    test('debug 日志在 DEBUG 级别输出', () => {
      configureLogger({ level: LogLevel.DEBUG });
      debug('debug message');
      expect(consoleOutput).toContain('[DEBUG]');
      expect(consoleOutput).toContain('debug message');
    });

    test('info 日志输出', () => {
      info('info message');
      expect(consoleOutput).toContain('[INFO]');
      expect(consoleOutput).toContain('info message');
    });

    test('warn 日志输出', () => {
      warn('warn message');
      expect(consoleOutput).toContain('[WARN]');
      expect(consoleOutput).toContain('warn message');
    });

    test('error 日志输出到 stderr', () => {
      error('error message');
      expect(stderrOutput).toContain('[ERROR]');
      expect(stderrOutput).toContain('error message');
    });

    test('error 日志包含错误堆栈', () => {
      const err = new Error('test error');
      error('error with stack', err);
      expect(stderrOutput).toContain('test error');
      expect(stderrOutput).toContain('Error: test error');
    });

    test('带上下文的日志', () => {
      info('message with context', { key: 'value', num: 123 });
      expect(consoleOutput).toContain('message with context');
      expect(consoleOutput).toContain('"key":"value"');
      expect(consoleOutput).toContain('"num":123');
    });

    test('verbose 模式下 debug 输出', () => {
      setVerbose(true);
      configureLogger({ level: LogLevel.INFO });
      debug('verbose debug message');
      expect(consoleOutput).toContain('[DEBUG]');
      expect(consoleOutput).toContain('verbose debug message');
    });
  });

  describe('Logger 类', () => {
    test('创建日志记录器', () => {
      const logger = createLogger({ component: 'test' });
      logger.info('test message');
      expect(consoleOutput).toContain('[INFO]');
      expect(consoleOutput).toContain('test message');
      expect(consoleOutput).toContain('"component":"test"');
    });

    test('child 方法创建子日志记录器', () => {
      const parent = createLogger({ component: 'parent' });
      const child = parent.child({ subcomponent: 'child' });

      child.info('child message');
      expect(consoleOutput).toContain('"component":"parent"');
      expect(consoleOutput).toContain('"subcomponent":"child"');
    });

    test('child 覆盖父上下文', () => {
      const parent = createLogger({ component: 'parent', id: 1 });
      const child = parent.child({ id: 2 });

      child.info('override message');
      expect(consoleOutput).toContain('"component":"parent"');
      expect(consoleOutput).toContain('"id":2');  // 应该是 2，不是 1
    });

    test('Logger 实例 debug 方法', () => {
      const logger = createLogger();
      configureLogger({ level: LogLevel.DEBUG });
      logger.debug('debug from logger');
      expect(consoleOutput).toContain('[DEBUG]');
      expect(consoleOutput).toContain('debug from logger');
    });

    test('Logger 实例 warn 方法', () => {
      const logger = createLogger();
      logger.warn('warn from logger');
      expect(consoleOutput).toContain('[WARN]');
    });

    test('Logger 实例 error 方法', () => {
      const logger = createLogger();
      const err = new Error('logger error');
      logger.error('error from logger', err);
      expect(stderrOutput).toContain('[ERROR]');
      expect(stderrOutput).toContain('logger error');
    });
  });

  describe('closeLogger', () => {
    test('关闭日志系统不抛出错误', () => {
      expect(() => closeLogger()).not.toThrow();
    });
  });
});
