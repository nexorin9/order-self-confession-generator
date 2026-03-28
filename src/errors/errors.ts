/**
 * 自定义错误类型定义
 *
 * 为系统提供结构化的错误分类，便于错误处理和调试
 */

// ============== 错误基类 ==============

/**
 * 应用错误基类
 */
export class AppError extends Error {
  /** 错误代码 */
  public code: string;
  /** 错误详情 */
  public readonly details?: unknown;
  /** 是否可恢复 */
  public readonly recoverable: boolean;
  /** HTTP 状态码（用于 API 错误） */
  public readonly statusCode?: number;
  /** 错误原因 */
  public readonly cause?: Error;

  constructor(
    message: string,
    options: {
      code?: string;
      details?: unknown;
      recoverable?: boolean;
      statusCode?: number;
      cause?: Error;
    } = {}
  ) {
    super(message);
    this.name = this.constructor.name;
    this.code = options.code || 'APP_ERROR';
    this.details = options.details;
    this.recoverable = options.recoverable ?? true;
    this.statusCode = options.statusCode;
    this.cause = options.cause;

    // 捕获堆栈信息
    Error.captureStackTrace(this, this.constructor);
  }

  /**
   * 将错误转换为 JSON 对象
   */
  toJSON(): Record<string, unknown> {
    return {
      name: this.name,
      message: this.message,
      code: this.code,
      details: this.details,
      recoverable: this.recoverable,
      statusCode: this.statusCode,
      stack: this.stack,
    };
  }
}

// ============== CSV 解析错误 ==============

/**
 * CSV 解析错误
 */
export class CSVParseError extends AppError {
  constructor(
    message: string,
    options: {
      line?: number;
      column?: string;
      details?: unknown;
      cause?: Error;
    } = {}
  ) {
    const detailsObj = options.details as Record<string, unknown> | undefined;
    super(message, {
      code: 'CSV_PARSE_ERROR',
      details: { line: options.line, column: options.column, ...detailsObj },
      recoverable: true,
      cause: options.cause,
    });
  }
}

/**
 * CSV 编码错误
 */
export class CSVEncodingError extends AppError {
  constructor(message: string, options: { file?: string; cause?: Error } = {}) {
    super(message, {
      code: 'CSV_ENCODING_ERROR',
      details: { file: options.file },
      recoverable: true,
      cause: options.cause,
    });
  }
}

/**
 * CSV 格式错误
 */
export class CSVFormatError extends AppError {
  constructor(message: string, options: { expected?: string; actual?: string; cause?: Error } = {}) {
    super(message, {
      code: 'CSV_FORMAT_ERROR',
      details: { expected: options.expected, actual: options.actual },
      recoverable: true,
      cause: options.cause,
    });
  }
}

/**
 * CSV 空文件错误
 */
export class CSVEmptyError extends AppError {
  constructor(message: string = 'CSV 文件为空或无有效数据', options: { file?: string } = {}) {
    super(message, {
      code: 'CSV_EMPTY_ERROR',
      details: { file: options.file },
      recoverable: false,
    });
  }
}

// ============== LLM API 错误 ==============

/**
 * LLM API 错误基类
 */
export class LLMAPIError extends AppError {
  constructor(
    message: string,
    options: {
      statusCode?: number;
      retryable?: boolean;
      details?: unknown;
      cause?: Error;
    } = {}
  ) {
    super(message, {
      code: 'LLM_API_ERROR',
      details: options.details,
      recoverable: options.retryable ?? true,
      statusCode: options.statusCode,
      cause: options.cause,
    });
  }
}

/**
 * API 认证错误
 */
export class LLMAuthError extends LLMAPIError {
  constructor(message: string = 'API 认证失败，请检查 API Key', options: { cause?: Error } = {}) {
    super(message, {
      statusCode: 401,
      retryable: false,
      cause: options.cause,
    });
    this.code = 'LLM_AUTH_ERROR';
  }
}

/**
 * API 限流错误
 */
export class LLMRateLimitError extends LLMAPIError {
  /** 重试所需秒数 */
  public readonly retryAfter?: number;

  constructor(
    message: string = 'API 请求过于频繁，请稍后重试',
    options: { retryAfter?: number; cause?: Error } = {}
  ) {
    super(message, {
      statusCode: 429,
      retryable: true,
      cause: options.cause,
    });
    this.code = 'LLM_RATE_LIMIT_ERROR';
    this.retryAfter = options.retryAfter;
  }
}

/**
 * API 超时错误
 */
export class LLMTimeoutError extends LLMAPIError {
  /** 超时时间（毫秒） */
  public readonly timeoutMs: number;

  constructor(message: string = 'API 请求超时', options: { timeoutMs?: number; cause?: Error } = {}) {
    super(message, {
      statusCode: 408,
      retryable: true,
      cause: options.cause,
    });
    this.code = 'LLM_TIMEOUT_ERROR';
    this.timeoutMs = options.timeoutMs || 60000;
  }
}

/**
 * API 配额不足错误
 */
export class LLMQuotaError extends LLMAPIError {
  constructor(message: string = 'API 配额不足', options: { cause?: Error } = {}) {
    super(message, {
      statusCode: 403,
      retryable: false,
      cause: options.cause,
    });
    this.code = 'LLM_QUOTA_ERROR';
  }
}

/**
 * 模型不支持错误
 */
export class LLMModelError extends LLMAPIError {
  constructor(message: string, options: { model?: string; cause?: Error } = {}) {
    super(message, {
      statusCode: 400,
      retryable: false,
      details: { model: options.model },
      cause: options.cause,
    });
    this.code = 'LLM_MODEL_ERROR';
  }
}

/**
 * LLM 生成内容为空错误
 */
export class LLMEmptyResponseError extends LLMAPIError {
  constructor(message: string = 'LLM 返回内容为空', options: { cause?: Error } = {}) {
    super(message, {
      statusCode: 200,
      retryable: true,
      cause: options.cause,
    });
    this.code = 'LLM_EMPTY_RESPONSE_ERROR';
  }
}

// ============== 规则引擎错误 ==============

/**
 * 规则引擎错误
 */
export class RuleEngineError extends AppError {
  constructor(
    message: string,
    options: { ruleType?: string; details?: unknown; cause?: Error } = {}
  ) {
    const detailsObj = options.details as Record<string, unknown> | undefined;
    super(message, {
      code: 'RULE_ENGINE_ERROR',
      details: { ruleType: options.ruleType, ...detailsObj },
      recoverable: true,
      cause: options.cause,
    });
  }
}

/**
 * 规则数据加载错误
 */
export class RuleDataLoadError extends RuleEngineError {
  constructor(message: string, options: { file?: string; cause?: Error } = {}) {
    super(message, {
      ruleType: 'data_load',
      details: { file: options.file },
      cause: options.cause,
    });
    this.code = 'RULE_DATA_LOAD_ERROR';
  }
}

/**
 * 规则执行错误
 */
export class RuleExecutionError extends RuleEngineError {
  constructor(
    message: string,
    options: { ruleName?: string; patientId?: string; cause?: Error } = {}
  ) {
    super(message, {
      ruleType: 'execution',
      details: { ruleName: options.ruleName, patientId: options.patientId },
      cause: options.cause,
    });
    this.code = 'RULE_EXECUTION_ERROR';
  }
}

// ============== 数据验证错误 ==============

/**
 * 数据验证错误
 */
export class ValidationError extends AppError {
  /** 验证失败的字段 */
  public readonly fields: Record<string, string>;

  constructor(
    message: string,
    options: { fields?: Record<string, string>; cause?: Error } = {}
  ) {
    super(message, {
      code: 'VALIDATION_ERROR',
      details: { fields: options.fields },
      recoverable: false,
      cause: options.cause,
    });
    this.fields = options.fields || {};
  }
}

/**
 * 必填字段验证错误
 */
export class RequiredFieldError extends ValidationError {
  constructor(field: string, options: { context?: string } = {}) {
    const context = options.context ? ` (${options.context})` : '';
    super(`缺少必填字段: ${field}${context}`, {
      fields: { [field]: 'required' },
    });
    this.code = 'REQUIRED_FIELD_ERROR';
  }
}

/**
 * 数据类型错误
 */
export class TypeError_ extends ValidationError {
  constructor(field: string, options: { expected?: string; actual?: string; cause?: Error } = {}) {
    super(`字段 ${field} 类型错误`, {
      fields: { [field]: `expected ${options.expected}, got ${options.actual}` },
      cause: options.cause,
    });
    this.code = 'TYPE_ERROR';
  }
}

// ============== 文件系统错误 ==============

/**
 * 文件系统错误
 */
export class FileSystemError extends AppError {
  constructor(
    message: string,
    options: { path?: string; operation?: string; cause?: Error } = {}
  ) {
    super(message, {
      code: 'FILE_SYSTEM_ERROR',
      details: { path: options.path, operation: options.operation },
      recoverable: true,
      cause: options.cause,
    });
  }
}

/**
 * 文件不存在错误
 */
export class FileNotFoundError extends FileSystemError {
  constructor(path: string) {
    super(`文件不存在: ${path}`, { path, operation: 'read' });
    this.code = 'FILE_NOT_FOUND_ERROR';
  }
}

/**
 * 文件写入错误
 */
export class FileWriteError extends FileSystemError {
  constructor(path: string, options: { cause?: Error } = {}) {
    super(`无法写入文件: ${path}`, { path, operation: 'write', cause: options.cause });
    this.code = 'FILE_WRITE_ERROR';
  }
}

/**
 * 目录创建错误
 */
export class DirectoryCreateError extends FileSystemError {
  constructor(path: string, options: { cause?: Error } = {}) {
    super(`无法创建目录: ${path}`, { path, operation: 'mkdir', cause: options.cause });
    this.code = 'DIRECTORY_CREATE_ERROR';
  }
}

// ============== 用户中断错误 ==============

/**
 * 用户取消操作错误
 */
export class UserCancelledError extends AppError {
  constructor(message: string = '用户取消了操作') {
    super(message, {
      code: 'USER_CANCELLED_ERROR',
      recoverable: false,
    });
  }
}

/**
 * 操作超时错误
 */
export class OperationTimeoutError extends AppError {
  /** 超时时间（毫秒） */
  public readonly timeoutMs: number;
  /** 操作名称 */
  public readonly operation: string;

  constructor(operation: string, timeoutMs: number) {
    super(`操作超时: ${operation} (${timeoutMs}ms)`);
    this.name = 'OperationTimeoutError';
    this.code = 'OPERATION_TIMEOUT_ERROR';
    this.timeoutMs = timeoutMs;
    this.operation = operation;
  }
}

// ============== 错误处理工具 ==============

/**
 * 检查错误是否可重试
 */
export function isRetryable(error: unknown): boolean {
  if (error instanceof AppError) {
    return error.recoverable;
  }
  if (error instanceof Error) {
    // 网络错误通常可重试
    if (error.message.includes('ECONNRESET') || error.message.includes('ETIMEDOUT')) {
      return true;
    }
    // OpenAI API 错误
    if (error.message.includes('429') || error.message.includes('rate limit')) {
      return true;
    }
    // 其他错误默认可重试（以便实现重试逻辑）
    return true;
  }
  return false;
}

/**
 * 获取错误的友好描述
 */
export function getErrorMessage(error: unknown): string {
  if (error instanceof AppError) {
    return error.message;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
}

/**
 * 错误工厂函数
 */
export function createError(
  type: 'csv' | 'llm' | 'rule' | 'validation' | 'file' | 'user',
  message: string,
  details?: unknown
): AppError {
  switch (type) {
    case 'csv':
      return new CSVParseError(message, { details });
    case 'llm':
      return new LLMAPIError(message, { details });
    case 'rule':
      return new RuleEngineError(message, { details });
    case 'validation':
      return new ValidationError(message, { cause: (details as { cause?: Error })?.cause });
    case 'file':
      return new FileSystemError(message, { cause: (details as { cause?: Error })?.cause });
    case 'user':
      return new UserCancelledError(message);
    default:
      return new AppError(message, { details });
  }
}

/**
 * 将未知错误转换为 AppError
 */
export function toAppError(error: unknown, defaultMessage?: string): AppError {
  if (error instanceof AppError) {
    return error;
  }

  if (error instanceof Error) {
    const message = error.message;

    // OpenAI API 错误识别
    if (message.includes('401') || message.includes('authentication')) {
      return new LLMAPIError(defaultMessage || 'API 认证失败', {
        statusCode: 401,
        retryable: false,
        cause: error,
      });
    }

    if (message.includes('429') || message.includes('rate limit')) {
      return new LLMRateLimitError(defaultMessage || 'API 请求限流', { cause: error });
    }

    if (message.includes('timeout') || message.includes('ETIMEDOUT')) {
      return new LLMTimeoutError(defaultMessage || 'API 请求超时', { cause: error });
    }

    if (message.includes('quota') || message.includes('exceeded')) {
      return new LLMAPIError(defaultMessage || 'API 配额不足', {
        statusCode: 403,
        retryable: false,
        cause: error,
      });
    }

    // 网络连接错误
    if (message.includes('ECONNREFUSED') || message.includes('ENOTFOUND')) {
      return new LLMAPIError(defaultMessage || '网络连接失败', {
        retryable: true,
        cause: error,
      });
    }

    // 默认包装为 AppError
    return new AppError(defaultMessage || error.message, {
      cause: error,
    });
  }

  // 完全未知的错误
  return new AppError(defaultMessage || '发生未知错误', {
    details: { originalError: error },
  });
}
