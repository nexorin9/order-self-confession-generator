/**
 * 错误处理和重试机制
 *
 * 提供：
 * - 指数退避重试
 * - 超时控制
 * - 用户取消支持
 * - 错误分类和转换
 */

import {
  AppError,
  LLMAPIError,
  LLMTimeoutError,
  LLMRateLimitError,
  isRetryable,
  OperationTimeoutError,
  UserCancelledError,
} from './errors.js';

// ============== 用户取消令牌 ==============

/**
 * 用户取消令牌
 * 用于支持用户取消长时间运行的操作
 */
export class CancellationToken {
  private _cancelled = false;
  private _cancelCallback?: () => void;

  /**
   * 检查是否已取消
   */
  get isCancelled(): boolean {
    return this._cancelled;
  }

  /**
   * 取消操作
   */
  cancel(): void {
    this._cancelled = true;
    if (this._cancelCallback) {
      this._cancelCallback();
    }
  }

  /**
   * 设置取消回调
   */
  onCancel(callback: () => void): void {
    this._cancelCallback = callback;
  }

  /**
   * 抛出如果已取消
   */
  throwIfCancelled(): void {
    if (this._cancelled) {
      throw new UserCancelledError();
    }
  }

  /**
   * 重置取消状态
   */
  reset(): void {
    this._cancelled = false;
    this._cancelCallback = undefined;
  }
}

/**
 * 全局取消令牌
 */
export const globalCancellationToken = new CancellationToken();

// ============== 重试配置 ==============

/**
 * 重试配置
 */
export interface RetryConfig {
  /** 最大重试次数 */
  maxRetries: number;
  /** 初始延迟（毫秒） */
  initialDelayMs: number;
  /** 最大延迟（毫秒） */
  maxDelayMs: number;
  /** 退避倍数 */
  backoffMultiplier: number;
  /** 是否使用抖动 */
  useJitter: boolean;
  /** 重试条件函数 */
  shouldRetry?: (error: unknown, attempt: number) => boolean;
}

/**
 * 默认重试配置
 */
export const DEFAULT_RETRY_CONFIG: RetryConfig = {
  maxRetries: 3,
  initialDelayMs: 1000,
  maxDelayMs: 30000,
  backoffMultiplier: 2,
  useJitter: true,
};

/**
 * LLM API 重试配置
 */
export const LLM_RETRY_CONFIG: RetryConfig = {
  maxRetries: 3,
  initialDelayMs: 2000,
  maxDelayMs: 60000,
  backoffMultiplier: 2,
  useJitter: true,
  shouldRetry: (error: unknown) => {
    // 只对可重试的错误进行重试
    if (!isRetryable(error)) {
      return false;
    }
    // 限流错误需要更长等待
    if (error instanceof LLMRateLimitError) {
      return true;
    }
    // 超时错误可以重试
    if (error instanceof LLMTimeoutError) {
      return true;
    }
    // 其他 LLM API 错误
    if (error instanceof LLMAPIError) {
      return true;
    }
    return false;
  },
};

// ============== 延迟工具 ==============

/**
 * 计算延迟时间（带指数退避）
 */
export function calculateDelay(attempt: number, config: RetryConfig): number {
  let delay = config.initialDelayMs * Math.pow(config.backoffMultiplier, attempt);

  // 限制最大延迟
  delay = Math.min(delay, config.maxDelayMs);

  // 添加抖动（防止雷群效应）
  if (config.useJitter) {
    const jitter = delay * 0.1 * Math.random();
    delay = delay + jitter;
  }

  return Math.floor(delay);
}

/**
 * 延迟指定时间
 */
export function delay(ms: number, cancellationToken?: CancellationToken): Promise<void> {
  return new Promise((resolve, reject) => {
    // 如果提供了取消令牌
    if (cancellationToken) {
      if (cancellationToken.isCancelled) {
        reject(new UserCancelledError());
        return;
      }

      const timeoutId = setTimeout(() => {
        resolve();
      }, ms);

      cancellationToken.onCancel(() => {
        clearTimeout(timeoutId);
        reject(new UserCancelledError());
      });
    } else {
      setTimeout(() => {
        resolve();
      }, ms);
    }
  });
}

// ============== 重试包装器 ==============

/**
 * 带重试的函数执行
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  config: Partial<RetryConfig> = {},
  cancellationToken?: CancellationToken
): Promise<T> {
  const fullConfig: RetryConfig = { ...DEFAULT_RETRY_CONFIG, ...config };
  let lastError: unknown;

  for (let attempt = 0; attempt <= fullConfig.maxRetries; attempt++) {
    // 检查是否取消
    if (cancellationToken) {
      cancellationToken.throwIfCancelled();
    }

    try {
      return await fn();
    } catch (error) {
      lastError = error;

      // 检查是否应该重试
      const shouldRetry = fullConfig.shouldRetry
        ? fullConfig.shouldRetry(error, attempt)
        : isRetryable(error);

      // 如果不可重试或已达到最大重试次数
      if (!shouldRetry || attempt >= fullConfig.maxRetries) {
        throw error;
      }

      // 计算延迟
      const delayMs = calculateDelay(attempt, fullConfig);

      // 如果是限流错误，检查是否有 retry-after 信息
      if (error instanceof LLMRateLimitError && error.retryAfter) {
        await delay(error.retryAfter * 1000, cancellationToken);
      } else {
        await delay(delayMs, cancellationToken);
      }
    }
  }

  throw lastError;
}

// ============== 超时包装器 ==============

/**
 * 带超时限制的函数执行
 */
export async function withTimeout<T>(
  fn: () => Promise<T>,
  timeoutMs: number,
  operationName?: string,
  cancellationToken?: CancellationToken
): Promise<T> {
  return new Promise(async (resolve, reject) => {
    // 如果已取消，直接拒绝
    if (cancellationToken?.isCancelled) {
      reject(new UserCancelledError());
      return;
    }

    const timeoutId = setTimeout(() => {
      reject(new OperationTimeoutError(operationName || 'operation', timeoutMs));
    }, timeoutMs);

    // 设置取消回调
    if (cancellationToken) {
      cancellationToken.onCancel(() => {
        clearTimeout(timeoutId);
        reject(new UserCancelledError());
      });
    }

    try {
      const result = await fn();
      clearTimeout(timeoutId);
      resolve(result);
    } catch (error) {
      clearTimeout(timeoutId);
      reject(error);
    }
  });
}

// ============== 组合包装器 ==============

/**
 * 带重试和超时的函数执行
 */
export async function withRetryAndTimeout<T>(
  fn: () => Promise<T>,
  options: {
    timeoutMs?: number;
    operationName?: string;
    retryConfig?: Partial<RetryConfig>;
    cancellationToken?: CancellationToken;
  } = {}
): Promise<T> {
  const { timeoutMs = 60000, operationName, retryConfig = {}, cancellationToken } = options;

  const wrappedFn = async () => {
    return withTimeout(fn, timeoutMs, operationName, cancellationToken);
  };

  return withRetry(wrappedFn, retryConfig, cancellationToken);
}

// ============== 错误转换 ==============

/**
 * 将未知错误转换为 AppError
 */
export function toAppError(error: unknown, defaultMessage?: string): AppError {
  if (error instanceof AppError) {
    return error;
  }

  if (error instanceof Error) {
    // 尝试识别常见错误类型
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

// ============== 错误边界处理 ==============

/**
 * 错误边界函数
 * 捕获错误并调用处理函数
 */
export function errorBoundary<T>(
  fn: () => T,
  errorHandler: (error: AppError) => T
): T {
  try {
    return fn();
  } catch (error) {
    if (error instanceof AppError) {
      return errorHandler(error);
    }
    return errorHandler(toAppError(error));
  }
}

/**
 * 异步错误边界函数
 */
export async function asyncErrorBoundary<T>(
  fn: () => Promise<T>,
  errorHandler: (error: AppError) => Promise<T | void> | T | void
): Promise<T | void> {
  try {
    return await fn();
  } catch (error) {
    const appError = error instanceof AppError ? error : toAppError(error);
    return await errorHandler(appError);
  }
}

// ============== 大数据量处理错误边界 ==============

/**
 * 批量处理失败项
 */
export interface FailedItem<T> {
  item: T;
  error: AppError;
}

/**
 * 批量处理结果
 */
export interface BatchResult<T> {
  success: T[];
  failed: FailedItem<T>[];
  total: number;
  successCount: number;
  failedCount: number;
}

/**
 * 批量处理（带错误收集）
 */
export async function batchProcess<T>(
  items: T[],
  processor: (item: T) => Promise<T>,
  options: {
    concurrency?: number;
    onError?: (item: T, error: AppError) => void;
    cancellationToken?: CancellationToken;
  } = {}
): Promise<BatchResult<T>> {
  const { concurrency = 5, onError, cancellationToken } = options;
  const results: BatchResult<T> = {
    success: [],
    failed: [],
    total: items.length,
    successCount: 0,
    failedCount: 0,
  };

  // 分批处理
  for (let i = 0; i < items.length; i += concurrency) {
    // 检查取消
    if (cancellationToken?.isCancelled) {
      break;
    }

    const batch = items.slice(i, i + concurrency);

    const batchResults = await Promise.allSettled(
      batch.map((item) => processor(item))
    );

    for (let j = 0; j < batchResults.length; j++) {
      const result = batchResults[j];
      const item = batch[j];

      if (result.status === 'fulfilled') {
        results.success.push(result.value);
        results.successCount++;
      } else {
        const error = result.reason instanceof AppError
          ? result.reason
          : toAppError(result.reason);

        results.failed.push({ item, error });
        results.failedCount++;

        if (onError) {
          onError(item, error);
        }
      }
    }
  }

  return results;
}
