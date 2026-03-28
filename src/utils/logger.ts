/**
 * 日志记录系统
 *
 * 功能：
 * - 日志级别：debug, info, warn, error
 * - 日志输出：控制台 + 文件（可选）
 * - 支持 --verbose 模式详细输出
 * - 日志文件轮转（防止占用过大）
 */

import fs from 'fs';
import path from 'path';

// ============== 类型定义 ==============

/** 日志级别 */
export enum LogLevel {
  DEBUG = 0,
  INFO = 1,
  WARN = 2,
  ERROR = 3,
}

/** 日志级别名称 */
export const LogLevelName: Record<LogLevel, string> = {
  [LogLevel.DEBUG]: 'DEBUG',
  [LogLevel.INFO]: 'INFO',
  [LogLevel.WARN]: 'WARN',
  [LogLevel.ERROR]: 'ERROR',
};

/** 日志级别颜色（ANSI） */
export const LogLevelColor: Record<LogLevel, string> = {
  [LogLevel.DEBUG]: '\x1b[36m',    // 青色
  [LogLevel.INFO]: '\x1b[32m',    // 绿色
  [LogLevel.WARN]: '\x1b[33m',    // 黄色
  [LogLevel.ERROR]: '\x1b[31m',   // 红色
};

/** 日志条目 */
export interface LogEntry {
  timestamp: number;
  level: LogLevel;
  levelName: string;
  message: string;
  context?: Record<string, unknown>;
  error?: {
    message: string;
    stack?: string;
  };
}

/** 文件日志配置 */
export interface FileLogConfig {
  enabled: boolean;
  filePath: string;
  maxFileSize: number;    // bytes
  maxBackupDays: number;  // days
  maxFiles: number;       // 保留的轮转文件数量
}

/** 日志配置 */
export interface LoggerConfig {
  level: LogLevel;
  consoleEnabled: boolean;
  file: FileLogConfig;
  includeTimestamp: boolean;
  includeContext: boolean;
  colorize: boolean;
}

/** 日志配置输入（允许 file 部分属性） */
export interface LoggerConfigInput {
  level?: LogLevel;
  consoleEnabled?: boolean;
  file?: Partial<FileLogConfig>;
  includeTimestamp?: boolean;
  includeContext?: boolean;
  colorize?: boolean;
}

/** 默认配置 */
const DEFAULT_CONFIG: LoggerConfig = {
  level: LogLevel.INFO,
  consoleEnabled: true,
  file: {
    enabled: false,
    filePath: './logs/app.log',
    maxFileSize: 10 * 1024 * 1024,  // 10MB
    maxBackupDays: 7,
    maxFiles: 5,
  },
  includeTimestamp: true,
  includeContext: true,
  colorize: true,
};

// ============== 日志状态 ==============

let currentConfig: LoggerConfig = { ...DEFAULT_CONFIG };
let currentLevel: LogLevel = DEFAULT_CONFIG.level;
let isVerbose: boolean = false;
let fileWriteStream: fs.WriteStream | null = null;

// ============== 辅助函数 ==============

/** 获取当前时间戳 */
function getTimestamp(): string {
  const now = new Date();
  return now.toISOString();
}

/** 格式化日志消息 */
function formatMessage(level: LogLevel, message: string, context?: Record<string, unknown>): string {
  const parts: string[] = [];

  // 时间戳
  if (currentConfig.includeTimestamp) {
    parts.push(`[${getTimestamp()}]`);
  }

  // 级别
  parts.push(`[${LogLevelName[level]}]`);

  // 消息
  parts.push(message);

  // 上下文
  if (context && currentConfig.includeContext && Object.keys(context).length > 0) {
    parts.push(JSON.stringify(context));
  }

  return parts.join(' ');
}

/** 格式化控制台输出（带颜色） */
function formatConsoleMessage(entry: LogEntry): string {
  const { level, message, context } = entry;
  const color = currentConfig.colorize ? LogLevelColor[level] : '';
  const reset = currentConfig.colorize ? '\x1b[0m' : '';

  const parts: string[] = [];

  // 时间戳
  if (currentConfig.includeTimestamp) {
    parts.push(`\x1b[2m[${getTimestamp()}]\x1b[0m`);
  }

  // 级别（带颜色）
  parts.push(`${color}[${LogLevelName[level]}]${reset}`);

  // 消息
  parts.push(message);

  // 上下文
  if (context && currentConfig.includeContext && Object.keys(context).length > 0) {
    parts.push(`\x1b[2m${JSON.stringify(context)}\x1b[0m`);
  }

  return parts.join(' ');
}

/** 检查日志文件是否需要轮转 */
function shouldRotate(): boolean {
  if (!fileWriteStream || !currentConfig.file.enabled) {
    return false;
  }

  try {
    const stats = fs.statSync(currentConfig.file.filePath);
    return stats.size >= currentConfig.file.maxFileSize;
  } catch {
    return false;
  }
}

/** 轮转日志文件 */
function rotateLogFile(): void {
  if (!currentConfig.file.enabled) {
    return;
  }

  const { filePath, maxFiles } = currentConfig.file;

  // 关闭当前流
  if (fileWriteStream) {
    fileWriteStream.end();
    fileWriteStream = null;
  }

  // 移动现有文件
  for (let i = maxFiles - 1; i >= 1; i--) {
    const oldPath = `${filePath}.${i}`;
    const newPath = `${filePath}.${i + 1}`;

    if (fs.existsSync(oldPath)) {
      if (i === maxFiles - 1) {
        fs.unlinkSync(oldPath);  // 删除最旧的
      } else {
        fs.renameSync(oldPath, newPath);
      }
    }
  }

  // 当前文件变成 .1
  if (fs.existsSync(filePath)) {
    fs.renameSync(filePath, `${filePath}.1`);
  }

  // 清理过期的备份文件（按天数）
  cleanupOldLogs();
}

/** 清理过期的日志文件 */
function cleanupOldLogs(): void {
  if (!currentConfig.file.enabled) {
    return;
  }

  const { filePath, maxBackupDays } = currentConfig.file;
  const dir = path.dirname(filePath);
  const baseName = path.basename(filePath);

  try {
    const files = fs.readdirSync(dir);
    const now = Date.now();
    const maxAge = maxBackupDays * 24 * 60 * 60 * 1000;

    for (const file of files) {
      if (file.startsWith(baseName) && file !== baseName) {
        const fileFullPath = path.join(dir, file);
        const stats = fs.statSync(fileFullPath);
        const age = now - stats.mtimeMs;

        if (age > maxAge) {
          fs.unlinkSync(fileFullPath);
        }
      }
    }
  } catch {
    // 忽略错误
  }
}

/** 确保日志目录存在 */
function ensureLogDir(): void {
  if (!currentConfig.file.enabled) {
    return;
  }

  const dir = path.dirname(currentConfig.file.filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

/** 获取或创建文件写入流 */
function getFileStream(): fs.WriteStream | null {
  if (!currentConfig.file.enabled) {
    return null;
  }

  if (!fileWriteStream) {
    ensureLogDir();
    fileWriteStream = fs.createWriteStream(currentConfig.file.filePath, {
      flags: 'a',
      encoding: 'utf-8',
    });

    // 监听错误
    fileWriteStream.on('error', () => {
      fileWriteStream = null;
    });
  }

  return fileWriteStream;
}

/** 关闭文件流 */
function closeFileStream(): void {
  if (fileWriteStream) {
    fileWriteStream.end();
    fileWriteStream = null;
  }
}

// ============== 日志写入核心 ==============

/** 写入日志条目 */
function writeLog(level: LogLevel, message: string, context?: Record<string, unknown>, error?: Error): void {
  // verbose 模式下，所有级别的日志都显示（包括 DEBUG）
  // 非 verbose 模式下，只显示 >= currentLevel 的日志
  if (!isVerbose && level < currentLevel) {
    return;
  }

  const entry: LogEntry = {
    timestamp: Date.now(),
    level,
    levelName: LogLevelName[level],
    message,
    context,
    error: error ? { message: error.message, stack: error.stack } : undefined,
  };

  // 写入控制台
  if (currentConfig.consoleEnabled) {
    const formatted = formatConsoleMessage(entry);
    const stream = level >= LogLevel.ERROR ? process.stderr : process.stdout;
    stream.write(formatted + '\n');

    // 如果有错误，输出错误堆栈
    if (error && error.stack) {
      stream.write(`${currentConfig.colorize ? '\x1b[31m' : ''}${error.stack}${currentConfig.colorize ? '\x1b[0m' : ''}\n`);
    }
  }

  // 写入文件
  const fileStream = getFileStream();
  if (fileStream) {
    // 检查是否需要轮转
    if (shouldRotate()) {
      rotateLogFile();
    }

    const fileFormatted = formatMessage(level, message, context);
    fileStream.write(fileFormatted + '\n');

    if (error && error.stack) {
      fileStream.write(error.stack + '\n');
    }
  }
}

// ============== 公开 API ==============

/** 配置日志系统 */
export function configureLogger(config: LoggerConfigInput): void {
  currentConfig = deepMergeConfig(currentConfig, config);

  // 更新日志级别
  if (config.level !== undefined) {
    currentLevel = config.level;
  }

  // 如果文件日志被禁用，关闭文件流
  if (config.file && !config.file.enabled) {
    closeFileStream();
  }

  // 如果更改了文件路径，关闭旧流
  if (config.file && config.file.filePath !== DEFAULT_CONFIG.file.filePath) {
    closeFileStream();
  }
}

/** 深度合并配置对象 */
function deepMergeConfig(target: LoggerConfig, source: LoggerConfigInput): LoggerConfig {
  const result = { ...target };

  if (source.level !== undefined) {
    result.level = source.level;
  }
  if (source.consoleEnabled !== undefined) {
    result.consoleEnabled = source.consoleEnabled;
  }
  if (source.includeTimestamp !== undefined) {
    result.includeTimestamp = source.includeTimestamp;
  }
  if (source.includeContext !== undefined) {
    result.includeContext = source.includeContext;
  }
  if (source.colorize !== undefined) {
    result.colorize = source.colorize;
  }
  if (source.file !== undefined) {
    result.file = { ...result.file, ...source.file };
  }

  return result;
}

/** 设置 verbose 模式 */
export function setVerbose(verbose: boolean): void {
  isVerbose = verbose;

  // verbose 模式下，最低显示 info 级别
  if (verbose && currentLevel > LogLevel.INFO) {
    currentLevel = LogLevel.INFO;
    currentConfig.level = LogLevel.INFO;
  }
}

/** 获取当前配置 */
export function getLoggerConfig(): LoggerConfig {
  return { ...currentConfig };
}

/** 获取当前日志级别 */
export function getLogLevel(): LogLevel {
  return currentLevel;
}

/** 设置日志级别 */
export function setLogLevel(level: LogLevel): void {
  currentLevel = level;
  currentConfig.level = level;
}

/** 从字符串设置日志级别 */
export function setLogLevelFromString(levelStr: string): boolean {
  const upper = levelStr.toUpperCase();
  const found = Object.entries(LogLevelName).find(([, name]) => name === upper);

  if (found) {
    setLogLevel(parseInt(found[0]) as LogLevel);
    return true;
  }

  return false;
}

/** debug 级别日志 */
export function debug(message: string, context?: Record<string, unknown>): void {
  writeLog(LogLevel.DEBUG, message, context);
}

/** info 级别日志 */
export function info(message: string, context?: Record<string, unknown>): void {
  writeLog(LogLevel.INFO, message, context);
}

/** warn 级别日志 */
export function warn(message: string, context?: Record<string, unknown>): void {
  writeLog(LogLevel.WARN, message, context);
}

/** error 级别日志 */
export function error(message: string, error?: Error, context?: Record<string, unknown>): void {
  writeLog(LogLevel.ERROR, message, context, error);
}

/** 关闭日志系统 */
export function closeLogger(): void {
  closeFileStream();
}

// ============== 创建日志记录器实例（可选的类方式） ==============

/**
 * 日志记录器类
 * 提供更面向对象的日志接口
 */
export class Logger {
  private context: Record<string, unknown>;

  constructor(context?: Record<string, unknown>) {
    this.context = context || {};
  }

  /** 创建带上下文的日志记录器 */
  child(extraContext: Record<string, unknown>): Logger {
    return new Logger({ ...this.context, ...extraContext });
  }

  debug(message: string, context?: Record<string, unknown>): void {
    writeLog(LogLevel.DEBUG, message, { ...this.context, ...context });
  }

  info(message: string, context?: Record<string, unknown>): void {
    writeLog(LogLevel.INFO, message, { ...this.context, ...context });
  }

  warn(message: string, context?: Record<string, unknown>): void {
    writeLog(LogLevel.WARN, message, { ...this.context, ...context });
  }

  error(message: string, error?: Error, context?: Record<string, unknown>): void {
    writeLog(LogLevel.ERROR, message, { ...this.context, ...context }, error);
  }
}

/** 创建日志记录器 */
export function createLogger(context?: Record<string, unknown>): Logger {
  return new Logger(context);
}
