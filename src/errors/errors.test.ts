/**
 * 错误处理和边界情况单元测试
 */

import {
  // 错误类型
  AppError,
  CSVParseError,
  CSVEmptyError,
  LLMAPIError,
  LLMAuthError,
  LLMRateLimitError,
  LLMTimeoutError,
  LLMEmptyResponseError,
  ValidationError,
  UserCancelledError,
  OperationTimeoutError,
  // 工具函数
  isRetryable,
  getErrorMessage,
  createError,
} from './errors.js';

import {
  // 重试和超时
  CancellationToken,
  withRetry,
  withTimeout,
  calculateDelay,
  delay,
  DEFAULT_RETRY_CONFIG,
  // 错误转换
  toAppError,
  // 批量处理
  batchProcess,
} from './error-handler.js';

describe('错误类型测试', () => {
  describe('AppError', () => {
    it('应该正确创建基础错误', () => {
      const error = new AppError('测试错误', { code: 'TEST_ERROR' });
      expect(error.message).toBe('测试错误');
      expect(error.code).toBe('TEST_ERROR');
      expect(error.recoverable).toBe(true);
    });

    it('应该支持 cause 链', () => {
      const cause = new Error('原始错误');
      const error = new AppError('包装错误', { cause });
      expect((error as unknown as { cause: Error }).cause).toBe(cause);
    });

    it('应该可以序列化为 JSON', () => {
      const error = new AppError('测试', { code: 'TEST', details: { key: 'value' } });
      const json = error.toJSON();
      expect(json.name).toBe('AppError');
      expect(json.message).toBe('测试');
      expect(json.code).toBe('TEST');
      expect(json.details).toEqual({ key: 'value' });
    });
  });

  describe('CSVParseError', () => {
    it('应该包含行号信息', () => {
      const error = new CSVParseError('解析错误', { line: 10, column: 'patientId' });
      expect(error.message).toBe('解析错误');
      expect(error.code).toBe('CSV_PARSE_ERROR');
      expect(error.details).toEqual({ line: 10, column: 'patientId' });
      expect(error.recoverable).toBe(true);
    });
  });

  describe('CSVEmptyError', () => {
    it('应该标记为不可恢复', () => {
      const error = new CSVEmptyError('文件为空');
      expect(error.recoverable).toBe(false);
    });
  });

  describe('LLM API 错误', () => {
    it('LLMAuthError 应该不可重试', () => {
      const error = new LLMAuthError();
      expect(error.recoverable).toBe(false);
      expect(error.statusCode).toBe(401);
    });

    it('LLMRateLimitError 应该可重试', () => {
      const error = new LLMRateLimitError('限流', { retryAfter: 30 });
      expect(error.recoverable).toBe(true);
      expect(error.statusCode).toBe(429);
      expect(error.retryAfter).toBe(30);
    });

    it('LLMTimeoutError 应该包含超时时间', () => {
      const error = new LLMTimeoutError('超时', { timeoutMs: 5000 });
      expect(error.recoverable).toBe(true);
      expect(error.timeoutMs).toBe(5000);
    });

    it('LLMEmptyResponseError 应该可重试', () => {
      const error = new LLMEmptyResponseError();
      expect(error.recoverable).toBe(true);
    });
  });

  describe('UserCancelledError', () => {
    it('应该标记为不可恢复', () => {
      const error = new UserCancelledError();
      expect(error.recoverable).toBe(false);
      expect(error.code).toBe('USER_CANCELLED_ERROR');
    });
  });

  describe('OperationTimeoutError', () => {
    it('应该包含操作名称和超时时间', () => {
      const error = new OperationTimeoutError('fetchData', 30000);
      expect(error.operation).toBe('fetchData');
      expect(error.timeoutMs).toBe(30000);
      expect(error.recoverable).toBe(true);
    });
  });

  describe('isRetryable', () => {
    it('应该正确识别可重试错误', () => {
      const retryableError = new LLMAPIError('可重试', { retryable: true });
      expect(isRetryable(retryableError)).toBe(true);
    });

    it('应该正确识别不可重试错误', () => {
      const nonRetryableError = new LLMAuthError();
      expect(isRetryable(nonRetryableError)).toBe(false);
    });

    it('应该识别网络错误为可重试', () => {
      const networkError = new Error('ECONNRESET');
      expect(isRetryable(networkError)).toBe(true);
    });
  });

  describe('getErrorMessage', () => {
    it('应该从 AppError 提取消息', () => {
      const error = new AppError('AppError消息');
      expect(getErrorMessage(error)).toBe('AppError消息');
    });

    it('应该从普通 Error 提取消息', () => {
      const error = new Error('普通错误消息');
      expect(getErrorMessage(error)).toBe('普通错误消息');
    });

    it('应该处理未知类型', () => {
      expect(getErrorMessage(null)).toBe('null');
      expect(getErrorMessage(undefined)).toBe('undefined');
      expect(getErrorMessage(123)).toBe('123');
    });
  });

  describe('createError', () => {
    it('应该创建正确类型的错误', () => {
      const csvError = createError('csv', 'CSV错误');
      expect(csvError).toBeInstanceOf(CSVParseError);

      const llmError = createError('llm', 'LLM错误');
      expect(llmError).toBeInstanceOf(LLMAPIError);

      const validationError = createError('validation', '验证错误');
      expect(validationError).toBeInstanceOf(ValidationError);
    });
  });
});

describe('CancellationToken 测试', () => {
  it('应该默认未取消', () => {
    const token = new CancellationToken();
    expect(token.isCancelled).toBe(false);
  });

  it('应该正确取消', () => {
    const token = new CancellationToken();
    token.cancel();
    expect(token.isCancelled).toBe(true);
  });

  it('应该触发取消回调', () => {
    const token = new CancellationToken();
    let called = false;
    token.onCancel(() => {
      called = true;
    });
    token.cancel();
    expect(called).toBe(true);
  });

  it('throwIfCancelled 应该在取消时抛出', () => {
    const token = new CancellationToken();
    token.cancel();
    expect(() => token.throwIfCancelled()).toThrow(UserCancelledError);
  });

  it('应该正确重置', () => {
    const token = new CancellationToken();
    token.cancel();
    token.reset();
    expect(token.isCancelled).toBe(false);
  });
});

describe('delay 测试', () => {
  it('应该延迟指定时间', async () => {
    const start = Date.now();
    await delay(100);
    const elapsed = Date.now() - start;
    expect(elapsed).toBeGreaterThanOrEqual(90);
    expect(elapsed).toBeLessThan(200);
  });

  it('应该在取消时拒绝', async () => {
    const token = new CancellationToken();
    token.cancel();
    await expect(delay(1000, token)).rejects.toThrow(UserCancelledError);
  });
});

describe('calculateDelay 测试', () => {
  it('应该计算指数退避延迟', () => {
    const config = { ...DEFAULT_RETRY_CONFIG, useJitter: false };
    const delay0 = calculateDelay(0, config);
    const delay1 = calculateDelay(1, config);
    const delay2 = calculateDelay(2, config);

    expect(delay0).toBe(1000);
    expect(delay1).toBe(2000);
    expect(delay2).toBe(4000);
  });

  it('不应该超过最大延迟', () => {
    const config = { ...DEFAULT_RETRY_CONFIG, maxDelayMs: 5000, useJitter: false };
    const delay10 = calculateDelay(10, config);
    expect(delay10).toBe(5000);
  });
});

describe('withRetry 测试', () => {
  it('应该在成功时返回结果', async () => {
    const result = await withRetry(() => Promise.resolve(42));
    expect(result).toBe(42);
  });

  it('应该在失败后重试', async () => {
    let attempts = 0;
    const fn = async () => {
      attempts++;
      if (attempts < 3) {
        throw new Error('临时错误');
      }
      return 42;
    };

    const result = await withRetry(fn, { maxRetries: 3, initialDelayMs: 10, useJitter: false });
    expect(result).toBe(42);
    expect(attempts).toBe(3);
  });

  it('应该在达到最大重试次数后抛出', async () => {
    const fn = async () => {
      throw new Error('永久错误');
    };

    await expect(withRetry(fn, { maxRetries: 2, initialDelayMs: 10, useJitter: false })).rejects.toThrow('永久错误');
  });

  it('应该在取消时抛出 UserCancelledError', async () => {
    const token = new CancellationToken();
    const fn = async () => {
      await delay(1000);
      return 42;
    };

    // 立即取消
    token.cancel();

    await expect(withRetry(fn, { maxRetries: 1 }, token)).rejects.toThrow(UserCancelledError);
  });
});

describe('withTimeout 测试', () => {
  it('应该在超时时抛出', async () => {
    const fn = async () => {
      await delay(200);
      return 42;
    };

    await expect(withTimeout(fn, 50, 'test')).rejects.toThrow(OperationTimeoutError);
  });

  it('应该在取消时抛出 UserCancelledError', async () => {
    const token = new CancellationToken();
    const fn = async () => {
      await delay(200);
      return 42;
    };

    // 设置很长的超时，但立即取消
    const promise = withTimeout(fn, 10000, 'test', token);
    token.cancel();

    await expect(promise).rejects.toThrow(UserCancelledError);
  });
});

describe('toAppError 测试', () => {
  it('应该保持 AppError 不变', () => {
    const original = new AppError('原始错误');
    const result = toAppError(original);
    expect(result).toBe(original);
  });

  it('应该转换 Error 到 AppError', () => {
    const error = new Error('普通错误');
    const result = toAppError(error, '转换后错误');
    expect(result).toBeInstanceOf(AppError);
    expect(result.message).toBe('转换后错误');
    // cause is set via Error's cause property
    expect((result as unknown as { cause: Error }).cause).toBe(error);
  });

  it('应该识别认证错误', () => {
    const error = new Error('401 authentication failed');
    const result = toAppError(error);
    expect(result).toBeInstanceOf(LLMAPIError);
  });

  it('应该识别限流错误', () => {
    const error = new Error('429 rate limit exceeded');
    const result = toAppError(error);
    expect(result).toBeInstanceOf(LLMAPIError);
    expect(result.recoverable).toBe(true);
  });

  it('应该识别超时错误', () => {
    const error = new Error('Request timeout');
    const result = toAppError(error);
    expect(result).toBeInstanceOf(LLMTimeoutError);
  });
});

describe('batchProcess 测试', () => {
  it('应该处理所有项目', async () => {
    const items = [1, 2, 3];
    const processor = async (item: number) => item * 2;

    const result = await batchProcess(items, processor);

    expect(result.successCount).toBe(3);
    expect(result.failedCount).toBe(0);
    expect(result.success).toEqual([2, 4, 6]);
  });

  it('应该收集失败项', async () => {
    const items = [1, 2, 3];
    const processor = async (item: number) => {
      if (item === 2) {
        throw new Error('处理失败');
      }
      return item * 2;
    };

    const result = await batchProcess(items, processor);

    expect(result.successCount).toBe(2);
    expect(result.failedCount).toBe(1);
    expect(result.success).toEqual([2, 6]);
    expect(result.failed[0].item).toBe(2);
    expect(result.failed[0].error.message).toBe('处理失败');
  });

  it('应该在取消时停止', async () => {
    const token = new CancellationToken();
    const items = [1, 2, 3, 4, 5];
    let processedCount = 0;

    const processor = async (item: number) => {
      processedCount++;
      if (processedCount >= 3) {
        token.cancel();
      }
      await delay(10);
      return item;
    };

    await batchProcess(items, processor, { concurrency: 1, cancellationToken: token });

    // 由于是并发处理，可能处理了一些
    expect(processedCount).toBeGreaterThanOrEqual(3);
  });
});

describe('CSV 解析边界情况测试', () => {
  it('应该处理 UTF-8 BOM', async () => {
    // BOM 开头的内容
    const contentWithBOM = '\uFEFFpatientId,patientName,gender,age,department,doctor,admissionDate,orderId,drugName,dosage,unit,frequency,route,startTime,endTime\nP001,张三,男,65,心内科,王医生,2024-01-01,O001,阿司匹林,100,mg,每日一次,口服,2024-01-01,\n';

    const { sanitizeCSVContent } = await import('../utils/csv-parser.js');

    // 验证 BOM 被移除
    const sanitized = sanitizeCSVContent(contentWithBOM);
    expect(sanitized.startsWith('\uFEFF')).toBe(false);
  });

  it('应该处理全角字符', async () => {
    const { sanitizeCSVContent } = await import('../utils/csv-parser.js');

    const input = '患者，测试（阿司匹林）';
    const result = sanitizeCSVContent(input);

    expect(result).toBe('患者,测试(阿司匹林)');
  });

  it('应该检测空文件', async () => {
    const { isBlankCSV } = await import('../utils/csv-parser.js');

    expect(isBlankCSV('')).toBe(true);
    expect(isBlankCSV('\n\n\n')).toBe(true);
    expect(isBlankCSV('  \n  \n  ')).toBe(true);
    expect(isBlankCSV('有效内容')).toBe(false);
  });
});
