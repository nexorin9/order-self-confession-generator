/**
 * OpenAI API 客户端封装
 *
 * 提供 LLM 调用能力，支持：
 * - 标准 API 调用
 * - 流式输出
 * - Mock 模式（无需真实 API key）
 * - 重试机制和超时控制
 * - 用户取消支持
 */

import OpenAI from 'openai';
import { UnifiedConflictDetail, PatientConflictResult } from '../rules/rule-engine.js';
import { withRetry, withTimeout, CancellationToken, LLM_RETRY_CONFIG } from '../errors/error-handler.js';
import {
  AppError,
  LLMAPIError,
  LLMTimeoutError,
  LLMRateLimitError,
  LLMAuthError,
  LLMEmptyResponseError,
  toAppError,
} from '../errors/errors.js';

// ============== 配置类型 ==============

/** LLM 配置 */
export interface LLMConfig {
  /** API Key */
  apiKey?: string;
  /** API Base URL（可选，用于代理或自定义端点） */
  baseURL?: string;
  /** 模型名称 */
  model?: string;
  /** 最大 token 数 */
  maxTokens?: number;
  /** 温度参数 */
  temperature?: number;
  /** 是否使用 Mock 模式 */
  mockMode?: boolean;
}

// ============== 类型定义 ==============

/** 医嘱独白生成结果 */
export interface ConfessionResult {
  /** 独白文本 */
  confession: string;
  /** 冲突类型 */
  conflictTypes: string[];
  /** 涉及药品 */
  drugs: string[];
  /** 严重程度 */
  severity: string;
  /** 是否为 Mock 输出 */
  isMock: boolean;
}

/** 多医嘱综合独白结果 */
export interface ComprehensiveConfessionResult {
  /** 患者姓名 */
  patientName: string;
  /** 患者ID */
  patientId: string;
  /** 综合独白 */
  comprehensiveConfession: string;
  /** 各冲突的独白 */
  conflictConfessions: ConfessionResult[];
  /** 总体评估 */
  overallAssessment: string;
  /** 是否为 Mock 输出 */
  isMock: boolean;
}

/** 流式回调类型 */
export type StreamCallback = (text: string) => void;

// ============== Mock 数据 ==============

/** Mock 独白模板 */
const MOCK_CONFESSIONS: Record<string, string[]> = {
  '剂量': [
    '我是一颗小小的药片，被服用了这么多次，我有点担心我的剂量是不是太大了...',
    '每当我被服用时，我都在想：这个剂量对吗？我会不会给主人带来负担？',
  ],
  '配伍': [
    '我和我的小伙伴们被同时服用，我有点担心我们之间会不会产生什么不好的反应...',
    '当我看到其他药物被同时处方时，我的内心充满了疑虑：我们真的能和平共处吗？',
  ],
  '跨科': [
    '我来自心内科，但我听说还有来自其他科室的兄弟姐妹们也在被使用，我们之间会不会有什么冲突？',
    '当我得知其他科室也在给这位患者开药时，我不禁在想：我们的治疗目标一致吗？',
  ],
  '综合': [
    '作为这袋输液，我被挂在这里已经有一段时间了。我在思考：我是否真的适合这位患者？',
    '我是这片药品，从我被开出的那一刻起，我就一直在思考：我真的用对了吗？',
  ],
};

/**
 * 生成 Mock 独白
 */
function generateMockConfession(conflicts: UnifiedConflictDetail[]): string {
  if (conflicts.length === 0) {
    return '我是一款药品，今天被正确地处方和使用，没有任何疑虑。我的使命是帮助患者恢复健康。';
  }

  const sources = [...new Set(conflicts.map((c) => c.source))];
  const source = sources[0] || '综合';
  const templates = MOCK_CONFESSIONS[source] || MOCK_CONFESSIONS['综合'];

  let confession = templates[Math.floor(Math.random() * templates.length)] + '\n\n';

  // 添加冲突描述
  confession += '我的担心来自以下几个方面：\n';
  for (const conflict of conflicts.slice(0, 3)) {
    confession += `- ${conflict.description}\n`;
  }

  confession += '\n我希望医生能再确认一下这些用药是否真的合适。';

  return confession;
}

/**
 * 生成 Mock 综合独白
 */
function generateMockComprehensiveConfession(
  patientResult: PatientConflictResult
): ComprehensiveConfessionResult {
  const conflicts = patientResult.conflicts;

  if (conflicts.length === 0) {
    return {
      patientName: patientResult.patientName,
      patientId: patientResult.patientId,
      comprehensiveConfession:
        '我是为这位患者开具的所有药品。今天，我们被正确地处方和使用，没有发现任何冲突或疑虑。我们相信治疗方案是合适的。',
      conflictConfessions: [],
      overallAssessment: '用药方案无明显问题，可继续执行。',
      isMock: true,
    };
  }

  const confession = generateMockConfession(conflicts);

  return {
    patientName: patientResult.patientName,
    patientId: patientResult.patientId,
    comprehensiveConfession: confession,
    conflictConfessions: conflicts.map((c) => ({
      confession: generateMockConfession([c]),
      conflictTypes: [c.type],
      drugs: c.drugs,
      severity: c.severity,
      isMock: true,
    })),
    overallAssessment: `共发现 ${conflicts.length} 个潜在问题，其中高危 ${patientResult.highSeverityCount} 个，中危 ${patientResult.mediumSeverityCount} 个，低危 ${patientResult.lowSeverityCount} 个。建议关注。`,
    isMock: true,
  };
}

// ============== LLM 客户端类 ==============

/**
 * LLM 客户端
 */
export class LLMClient {
  private client: OpenAI | null = null;
  private config: LLMConfig;
  private mockMode: boolean;
  private cancellationToken?: CancellationToken;

  constructor(config: LLMConfig = {}, cancellationToken?: CancellationToken) {
    this.config = {
      model: 'gpt-4o-mini',
      maxTokens: 2000,
      temperature: 0.7,
      mockMode: false,
      ...config,
    };

    this.mockMode = this.config.mockMode || false;
    this.cancellationToken = cancellationToken;

    if (!this.mockMode && this.config.apiKey) {
      this.client = new OpenAI({
        apiKey: this.config.apiKey,
        baseURL: this.config.baseURL,
      });
    }
  }

  /**
   * 检查是否使用 Mock 模式
   */
  isMockMode(): boolean {
    return this.mockMode;
  }

  /**
   * 设置 Mock 模式
   */
  setMockMode(mock: boolean): void {
    this.mockMode = mock;
  }

  /**
   * 设置取消令牌
   */
  setCancellationToken(token?: CancellationToken): void {
    this.cancellationToken = token;
  }

  /**
   * 取消当前操作
   */
  cancel(): void {
    this.cancellationToken?.cancel();
  }

  /**
   * 执行 API 调用（带重试和超时）
   */
  private async executeAPICall<T>(
    apiCall: () => Promise<T>,
    operationName: string,
    timeoutMs: number = 60000
  ): Promise<T> {
    if (this.mockMode) {
      return apiCall();
    }

    if (!this.client) {
      throw new LLMAPIError('LLM 客户端未初始化，请检查 API Key 配置');
    }

    return withRetry(
      () => withTimeout(apiCall, timeoutMs, operationName, this.cancellationToken),
      LLM_RETRY_CONFIG,
      this.cancellationToken
    );
  }

  /**
   * 生成医嘱独白（单条冲突）
   */
  async generateConfession(
    conflict: UnifiedConflictDetail,
    patientName?: string
  ): Promise<ConfessionResult> {
    if (this.mockMode) {
      return {
        confession: generateMockConfession([conflict]),
        conflictTypes: [conflict.type],
        drugs: conflict.drugs,
        severity: conflict.severity,
        isMock: true,
      };
    }

    if (!this.client) {
      throw new LLMAPIError('LLM 客户端未初始化，请检查 API Key 配置');
    }

    const prompt = this.buildConfessionPrompt(conflict, patientName);

    const response = await this.executeAPICall(
      async () => {
        try {
          return await this.client!.chat.completions.create({
            model: this.config.model || 'gpt-4o-mini',
            messages: [{ role: 'user', content: prompt }],
            max_tokens: this.config.maxTokens || 2000,
            temperature: this.config.temperature || 0.7,
          });
        } catch (error) {
          // 转换错误为结构化错误
          throw this.wrapAPIError(error);
        }
      },
      'generateConfession',
      (this.config.maxTokens || 2000) * 10 // 估算：每 token 约 4 字符，10ms/字符
    );

    const content = response.choices[0]?.message?.content;
    if (!content || content.trim() === '') {
      throw new LLMEmptyResponseError('LLM 返回内容为空');
    }

    return {
      confession: content,
      conflictTypes: [conflict.type],
      drugs: conflict.drugs,
      severity: conflict.severity,
      isMock: false,
    };
  }

  /**
   * 生成医嘱独白（多条冲突）
   */
  async generateMultiConflictConfession(
    conflicts: UnifiedConflictDetail[],
    patientName?: string
  ): Promise<ConfessionResult> {
    if (this.mockMode) {
      return {
        confession: generateMockConfession(conflicts),
        conflictTypes: [...new Set(conflicts.map((c) => c.type))],
        drugs: [...new Set(conflicts.flatMap((c) => c.drugs))],
        severity: conflicts[0]?.severity || '低危',
        isMock: true,
      };
    }

    if (!this.client) {
      throw new LLMAPIError('LLM 客户端未初始化，请检查 API Key 配置');
    }

    const prompt = this.buildMultiConflictPrompt(conflicts, patientName);

    const response = await this.executeAPICall(
      async () => {
        try {
          return await this.client!.chat.completions.create({
            model: this.config.model || 'gpt-4o-mini',
            messages: [{ role: 'user', content: prompt }],
            max_tokens: this.config.maxTokens || 2000,
            temperature: this.config.temperature || 0.7,
          });
        } catch (error) {
          throw this.wrapAPIError(error);
        }
      },
      'generateMultiConflictConfession'
    );

    const content = response.choices[0]?.message?.content;
    if (!content || content.trim() === '') {
      throw new LLMEmptyResponseError('LLM 返回内容为空');
    }

    return {
      confession: content,
      conflictTypes: [...new Set(conflicts.map((c) => c.type))],
      drugs: [...new Set(conflicts.flatMap((c) => c.drugs))],
      severity: conflicts[0]?.severity || '低危',
      isMock: false,
    };
  }

  /**
   * 生成患者综合独白
   */
  async generateComprehensiveConfession(
    patientResult: PatientConflictResult
  ): Promise<ComprehensiveConfessionResult> {
    if (this.mockMode) {
      return generateMockComprehensiveConfession(patientResult);
    }

    if (!this.client) {
      throw new LLMAPIError('LLM 客户端未初始化，请检查 API Key 配置');
    }

    const prompt = this.buildComprehensivePrompt(patientResult);

    const response = await this.executeAPICall(
      async () => {
        try {
          return await this.client!.chat.completions.create({
            model: this.config.model || 'gpt-4o-mini',
            messages: [{ role: 'user', content: prompt }],
            max_tokens: this.config.maxTokens || 3000,
            temperature: this.config.temperature || 0.7,
          });
        } catch (error) {
          throw this.wrapAPIError(error);
        }
      },
      'generateComprehensiveConfession',
      (this.config.maxTokens || 3000) * 10
    );

    const content = response.choices[0]?.message?.content;
    if (!content || content.trim() === '') {
      throw new LLMEmptyResponseError('LLM 返回内容为空');
    }

    return {
      patientName: patientResult.patientName,
      patientId: patientResult.patientId,
      comprehensiveConfession: content,
      conflictConfessions: [],
      overallAssessment: `共发现 ${patientResult.totalConflicts} 个潜在问题，其中高危 ${patientResult.highSeverityCount} 个，中危 ${patientResult.mediumSeverityCount} 个，低危 ${patientResult.lowSeverityCount} 个。`,
      isMock: false,
    };
  }

  /**
   * 生成流式医嘱独白
   */
  async *generateConfessionStream(
    conflict: UnifiedConflictDetail,
    patientName?: string,
    onChunk?: StreamCallback
  ): AsyncGenerator<string> {
    if (this.mockMode) {
      const mockConfession = generateMockConfession([conflict]);
      for (const char of mockConfession) {
        if (onChunk) onChunk(char);
        yield char;
      }
      return;
    }

    if (!this.client) {
      throw new LLMAPIError('LLM 客户端未初始化，请检查 API Key 配置');
    }

    // 检查取消
    this.cancellationToken?.throwIfCancelled();

    const prompt = this.buildConfessionPrompt(conflict, patientName);

    let fullContent = '';

    try {
      const stream = await this.client.chat.completions.create({
        model: this.config.model || 'gpt-4o-mini',
        messages: [{ role: 'user', content: prompt }],
        max_tokens: this.config.maxTokens || 2000,
        temperature: this.config.temperature || 0.7,
        stream: true,
      });

      for await (const chunk of stream) {
        // 检查取消
        this.cancellationToken?.throwIfCancelled();

        const text = chunk.choices[0]?.delta?.content || '';
        if (text) {
          fullContent += text;
          if (onChunk) onChunk(text);
          yield text;
        }
      }
    } catch (error) {
      throw this.wrapAPIError(error);
    }

    if (fullContent.trim() === '') {
      throw new LLMEmptyResponseError('LLM 流式返回内容为空');
    }
  }

  /**
   * 批量生成独白（带速率控制）
   */
  async generateBatchConfessions(
    conflicts: UnifiedConflictDetail[],
    patientName?: string,
    batchSize: number = 5,
    delayMs: number = 1000
  ): Promise<ConfessionResult[]> {
    const results: ConfessionResult[] = [];

    for (let i = 0; i < conflicts.length; i += batchSize) {
      // 检查取消
      this.cancellationToken?.throwIfCancelled();

      const batch = conflicts.slice(i, i + batchSize);

      const batchResults = await Promise.all(
        batch.map((conflict) => this.generateConfession(conflict, patientName))
      );

      results.push(...batchResults);

      // 批次间隔延迟（避免 API 限流）
      if (i + batchSize < conflicts.length) {
        await new Promise((resolve, reject) => {
          const timeoutId = setTimeout(resolve, delayMs);
          this.cancellationToken?.onCancel(() => {
            clearTimeout(timeoutId);
            reject(new Error('User cancelled'));
          });
        });
      }
    }

    return results;
  }

  /**
   * 包装 API 错误
   */
  private wrapAPIError(error: unknown): AppError {
    if (error instanceof AppError) {
      return error;
    }

    if (error instanceof Error) {
      const message = error.message;

      // 认证错误
      if (message.includes('401') || message.includes('authentication') || message.includes('api key')) {
        return new LLMAuthError('API 认证失败，请检查 API Key', { cause: error });
      }

      // 限流错误
      if (message.includes('429') || message.includes('rate limit') || message.includes('限流')) {
        // 尝试从消息中提取 retry-after
        const retryMatch = message.match(/retry[- ]after[:\s]*(\d+)/i);
        const retryAfter = retryMatch ? parseInt(retryMatch[1], 10) : undefined;
        return new LLMRateLimitError('API 请求过于频繁，请稍后重试', { retryAfter, cause: error });
      }

      // 超时错误
      if (message.includes('timeout') || message.includes('ETIMEDOUT') || message.includes('超时')) {
        return new LLMTimeoutError('API 请求超时', { cause: error });
      }

      // 配额错误
      if (message.includes('quota') || message.includes('exceeded') || message.includes('配额')) {
        return new LLMAPIError('API 配额不足', { statusCode: 403, retryable: false, cause: error });
      }

      // 其他 API 错误
      return new LLMAPIError(message, { cause: error });
    }

    return toAppError(error, 'LLM API 调用失败');
  }

  // ============== Prompt 构建 ==============

  /**
   * 构建单条冲突的独白 Prompt
   */
  private buildConfessionPrompt(conflict: UnifiedConflictDetail, patientName?: string): string {
    const patientContext = patientName ? `患者：${patientName}\n` : '';

    return `你是一位药物，现在需要你以第一人称的方式，表达对自己被处方的一些疑虑和担忧。

${patientContext}药物：我(${conflict.drugs.join('、')})
冲突类型：${conflict.type}
严重程度：${conflict.severity}
问题描述：${conflict.description}
${conflict.suggestion ? `建议：${conflict.suggestion}` : ''}

请以第一人称"我"的视角，写一段 200-300 字的内心独白，表达：
1. 对这个问题的担忧和疑虑
2. 希望医生关注的问题
3. 温和而专业的表达方式

语气要求：
- 使用"我担心..."、"我想确认..."等柔和表达
- 不要过于严厉或指责
- 以帮助患者安全用药为出发点
- 符合中式医院/医保从业者的表达习惯

请开始写：`;
  }

  /**
   * 构建多条冲突的独白 Prompt
   */
  private buildMultiConflictPrompt(conflicts: UnifiedConflictDetail[], patientName?: string): string {
    const patientContext = patientName ? `患者：${patientName}\n` : '';

    let conflictsDetail = '';
    for (const conflict of conflicts) {
      conflictsDetail += `\n- 药物：${conflict.drugs.join('、')}，类型：${conflict.type}，程度：${conflict.severity}，描述：${conflict.description}`;
    }

    return `你是一位药物，现在需要你以第一人称的方式，表达对自己被处方的一些疑虑和担忧。

${patientContext}共有 ${conflicts.length} 个问题：${conflictsDetail}

请以第一人称"我"的视角，写一段 300-400 字的内心独白：
1. 整合多个问题，表达综合性的担忧
2. 区分主要问题和次要问题
3. 提出整体性的用药安全建议
4. 语气温和，不指责，以帮助为导向

请开始写：`;
  }

  /**
   * 构建患者综合独白 Prompt
   */
  private buildComprehensivePrompt(patientResult: PatientConflictResult): string {
    const patient = patientResult.patientName
      ? `${patientResult.patientName}（ID: ${patientResult.patientId}）`
      : `ID: ${patientResult.patientId}`;

    let conflictsDetail = '';
    for (const conflict of patientResult.conflicts) {
      conflictsDetail += `\n- ${conflict.drugs.join('、')}（${conflict.source}）：${conflict.description}，程度：${conflict.severity}`;
    }

    return `你是一位医院药房审核系统，现在需要你以第一人称的方式，表达对一位患者全部用药方案的内心独白。

患者：${patient}
用药冲突数量：${patientResult.totalConflicts} 个
- 高危：${patientResult.highSeverityCount} 个
- 中危：${patientResult.mediumSeverityCount} 个
- 低危：${patientResult.lowSeverityCount} 个

冲突详情：${conflictsDetail}

请以第一人称"我"的视角，写一段 400-500 字的综合独白：
1. 对整体用药方案的担忧
2. 重点关注高危和中危冲突
3. 提出整体性的审方建议
4. 温和而专业的表达，符合中式医院/医保从业者的沟通习惯
5. 不做有罪推定，而是以"协办"、"解释"、"质控提示"的姿态

请开始写：`;
  }
}

// ============== 工厂函数 ==============

let globalClient: LLMClient | null = null;
let globalCancelToken: CancellationToken | null = null;

/**
 * 获取全局 LLM 客户端实例
 */
export function getLLMClient(config?: LLMConfig, cancellationToken?: CancellationToken): LLMClient {
  if (!globalClient) {
    globalClient = new LLMClient(config, cancellationToken);
  } else if (cancellationToken) {
    globalClient.setCancellationToken(cancellationToken);
  }
  return globalClient;
}

/**
 * 初始化全局 LLM 客户端
 */
export function initLLMClient(config: LLMConfig, cancellationToken?: CancellationToken): LLMClient {
  globalClient = new LLMClient(config, cancellationToken);
  return globalClient;
}

/**
 * 重置全局 LLM 客户端
 */
export function resetLLMClient(): void {
  globalClient = null;
}

/**
 * 获取全局取消令牌
 */
export function getGlobalCancellationToken(): CancellationToken {
  if (!globalCancelToken) {
    globalCancelToken = new CancellationToken();
  }
  return globalCancelToken;
}

/**
 * 取消全局操作
 */
export function cancelGlobalOperation(): void {
  globalCancelToken?.cancel();
}
