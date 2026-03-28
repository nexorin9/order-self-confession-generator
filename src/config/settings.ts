/**
 * 配置管理模块
 *
 * 提供统一的配置读取、验证和管理功能：
 * - 支持 .env 文件、环境变量、默认值三层配置
 * - 提供配置验证（必填项、格式检查）
 * - 支持配置热重载
 */

import dotenv from 'dotenv';
import fs from 'fs';

// ============== 配置类型定义 ==============

/** API 配置 */
export interface APIConfig {
  /** API Key（必填） */
  apiKey: string;
  /** API Base URL（可选，用于代理或自定义端点） */
  baseURL: string;
  /** 模型名称 */
  model: string;
  /** 最大 token 数 */
  maxTokens: number;
  /** 温度参数 */
  temperature: number;
}

/** 应用配置 */
export interface AppConfig {
  /** 应用名称 */
  name: string;
  /** 版本号 */
  version: string;
  /** 输出目录 */
  outputDir: string;
  /** 默认输出格式 */
  defaultFormat: 'json' | 'markdown' | 'html';
  /** 是否启用检查点 */
  checkpointEnabled: boolean;
  /** 检查点有效期（小时） */
  checkpointTTL: number;
  /** 分片大小（患者数） */
  chunkSize: number;
  /** 批次间隔（毫秒） */
  batchDelayMs: number;
  /** 批次大小 */
  batchSize: number;
}

/** 日志配置 */
export interface LogConfig {
  /** 日志级别 */
  level: 'debug' | 'info' | 'warn' | 'error';
  /** 是否输出到文件 */
  fileEnabled: boolean;
  /** 日志文件路径 */
  filePath: string;
  /** 最大文件大小（MB） */
  maxFileSize: number;
  /** 最大保留天数 */
  max保留Days: number;
}

/** 完整配置 */
export interface Settings {
  /** API 配置 */
  api: APIConfig;
  /** 应用配置 */
  app: AppConfig;
  /** 日志配置 */
  log: LogConfig;
  /** Mock 模式 */
  mockMode: boolean;
  /** 详细输出模式 */
  verbose: boolean;
}

// ============== 默认值定义 ==============

/** API 默认配置 */
const DEFAULT_API_CONFIG: APIConfig = {
  apiKey: '',
  baseURL: '',
  model: 'gpt-4o-mini',
  maxTokens: 2000,
  temperature: 0.7,
};

/** 应用默认配置 */
const DEFAULT_APP_CONFIG: AppConfig = {
  name: 'order-self-confession-generator',
  version: '1.0.0',
  outputDir: './reports',
  defaultFormat: 'json',
  checkpointEnabled: true,
  checkpointTTL: 24,
  chunkSize: 100,
  batchDelayMs: 1000,
  batchSize: 5,
};

/** 日志默认配置 */
const DEFAULT_LOG_CONFIG: LogConfig = {
  level: 'info',
  fileEnabled: false,
  filePath: './logs/app.log',
  maxFileSize: 10,
  max保留Days: 7,
};

/** 默认配置 */
const DEFAULT_SETTINGS: Settings = {
  api: DEFAULT_API_CONFIG,
  app: DEFAULT_APP_CONFIG,
  log: DEFAULT_LOG_CONFIG,
  mockMode: false,
  verbose: false,
};

// ============== 配置验证 ==============

/** 配置验证错误 */
export class ConfigValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigValidationError';
  }
}

/** 验证 API 配置 */
function validateAPIConfig(config: APIConfig, required: boolean = false): void {
  if (required && !config.apiKey) {
    throw new ConfigValidationError('OPENAI_API_KEY 是必填配置项');
  }

  if (config.apiKey && !config.apiKey.startsWith('sk-')) {
    throw new ConfigValidationError('OPENAI_API_KEY 格式不正确，应以 sk- 开头');
  }

  if (config.baseURL && !config.baseURL.startsWith('http')) {
    throw new ConfigValidationError('OPENAI_BASE_URL 格式不正确，应以 http 或 https 开头');
  }

  if (config.maxTokens < 100 || config.maxTokens > 100000) {
    throw new ConfigValidationError('OPENAI_MAX_TOKENS 必须在 100-100000 之间');
  }

  if (config.temperature < 0 || config.temperature > 2) {
    throw new ConfigValidationError('OPENAI_TEMPERATURE 必须在 0-2 之间');
  }
}

/** 验证应用配置 */
function validateAppConfig(config: AppConfig): void {
  const validFormats = ['json', 'markdown', 'html'];
  if (!validFormats.includes(config.defaultFormat)) {
    throw new ConfigValidationError(`APP_DEFAULT_FORMAT 必须是 ${validFormats.join('|')} 之一`);
  }

  if (config.chunkSize < 1 || config.chunkSize > 1000) {
    throw new ConfigValidationError('APP_CHUNK_SIZE 必须在 1-1000 之间');
  }

  if (config.batchDelayMs < 0 || config.batchDelayMs > 60000) {
    throw new ConfigValidationError('APP_BATCH_DELAY_MS 必须在 0-60000 之间');
  }
}

/** 验证日志配置 */
function validateLogConfig(config: LogConfig): void {
  const validLevels = ['debug', 'info', 'warn', 'error'];
  if (!validLevels.includes(config.level)) {
    throw new ConfigValidationError(`LOG_LEVEL 必须是 ${validLevels.join('|')} 之一`);
  }
}

// ============== 配置加载 ==============

/**
 * 从环境变量加载配置
 */
function loadFromEnv(): Settings {
  // 加载 .env 文件
  dotenv.config();

  // API 配置
  const api: APIConfig = { ...DEFAULT_API_CONFIG };
  if (process.env.OPENAI_API_KEY) {
    api.apiKey = process.env.OPENAI_API_KEY;
  }
  if (process.env.OPENAI_BASE_URL) {
    api.baseURL = process.env.OPENAI_BASE_URL;
  }
  if (process.env.OPENAI_MODEL) {
    api.model = process.env.OPENAI_MODEL;
  }
  if (process.env.OPENAI_MAX_TOKENS) {
    api.maxTokens = parseInt(process.env.OPENAI_MAX_TOKENS, 10);
  }
  if (process.env.OPENAI_TEMPERATURE) {
    api.temperature = parseFloat(process.env.OPENAI_TEMPERATURE);
  }

  // 应用配置
  const app: AppConfig = { ...DEFAULT_APP_CONFIG };
  if (process.env.APP_OUTPUT_DIR) {
    app.outputDir = process.env.APP_OUTPUT_DIR;
  }
  if (process.env.APP_DEFAULT_FORMAT) {
    app.defaultFormat = process.env.APP_DEFAULT_FORMAT as 'json' | 'markdown' | 'html';
  }
  if (process.env.APP_CHECKPOINT_ENABLED) {
    app.checkpointEnabled = process.env.APP_CHECKPOINT_ENABLED === 'true';
  }
  if (process.env.APP_CHECKPOINT_TTL) {
    app.checkpointTTL = parseInt(process.env.APP_CHECKPOINT_TTL, 10);
  }
  if (process.env.APP_CHUNK_SIZE) {
    app.chunkSize = parseInt(process.env.APP_CHUNK_SIZE, 10);
  }
  if (process.env.APP_BATCH_DELAY_MS) {
    app.batchDelayMs = parseInt(process.env.APP_BATCH_DELAY_MS, 10);
  }
  if (process.env.APP_BATCH_SIZE) {
    app.batchSize = parseInt(process.env.APP_BATCH_SIZE, 10);
  }

  // 日志配置
  const log: LogConfig = { ...DEFAULT_LOG_CONFIG };
  if (process.env.LOG_LEVEL) {
    log.level = process.env.LOG_LEVEL as 'debug' | 'info' | 'warn' | 'error';
  }
  if (process.env.LOG_FILE_ENABLED) {
    log.fileEnabled = process.env.LOG_FILE_ENABLED === 'true';
  }
  if (process.env.LOG_FILE_PATH) {
    log.filePath = process.env.LOG_FILE_PATH;
  }
  if (process.env.LOG_MAX_FILE_SIZE) {
    log.maxFileSize = parseInt(process.env.LOG_MAX_FILE_SIZE, 10);
  }
  if (process.env.LOG_MAX_DAYS) {
    log.max保留Days = parseInt(process.env.LOG_MAX_DAYS, 10);
  }

  // 全局配置
  const mockMode = process.env.MOCK_MODE === 'true';
  const verbose = process.env.VERBOSE === 'true';

  return {
    api,
    app,
    log,
    mockMode,
    verbose,
  };
}

/**
 * 深度合并配置对象
 */
function deepMergeSettings(target: Settings, source: Partial<Settings>): Settings {
  const result = { ...target };

  if (source.api) {
    result.api = { ...target.api, ...source.api };
  }
  if (source.app) {
    result.app = { ...target.app, ...source.app };
  }
  if (source.log) {
    result.log = { ...target.log, ...source.log };
  }
  if (source.mockMode !== undefined) {
    result.mockMode = source.mockMode;
  }
  if (source.verbose !== undefined) {
    result.verbose = source.verbose;
  }

  return result;
}

// ============== 配置管理类 ==============

/**
 * 配置管理器
 */
export class SettingsManager {
  private settings: Settings;
  private configPath: string | null = null;

  constructor(configPath?: string) {
    this.configPath = configPath || null;
    this.settings = this.loadSettings();
  }

  /**
   * 加载配置
   */
  private loadSettings(): Settings {
    // 1. 加载默认值
    let settings = { ...DEFAULT_SETTINGS };

    // 2. 从环境变量加载
    const envConfig = loadFromEnv();
    settings = deepMergeSettings(settings, envConfig);

    // 3. 从配置文件加载（如果存在）
    if (this.configPath && fs.existsSync(this.configPath)) {
      try {
        const fileConfig = JSON.parse(fs.readFileSync(this.configPath, 'utf-8'));
        settings = deepMergeSettings(settings, fileConfig);
      } catch (error) {
        console.warn(`警告: 加载配置文件失败: ${this.configPath}`, error);
      }
    }

    return settings;
  }

  /**
   * 获取当前配置
   */
  getSettings(): Settings {
    return { ...this.settings };
  }

  /**
   * 获取 API 配置
   */
  getAPIConfig(): APIConfig {
    return { ...this.settings.api };
  }

  /**
   * 获取应用配置
   */
  getAppConfig(): AppConfig {
    return { ...this.settings.app };
  }

  /**
   * 获取日志配置
   */
  getLogConfig(): LogConfig {
    return { ...this.settings.log };
  }

  /**
   * 是否为 Mock 模式
   */
  isMockMode(): boolean {
    return this.settings.mockMode;
  }

  /**
   * 是否为详细输出模式
   */
  isVerbose(): boolean {
    return this.settings.verbose;
  }

  /**
   * 验证配置
   * @param required 是否验证必填项
   */
  validate(required: boolean = false): void {
    validateAPIConfig(this.settings.api, required);
    validateAppConfig(this.settings.app);
    validateLogConfig(this.settings.log);
  }

  /**
   * 重新加载配置
   */
  reload(): void {
    this.settings = this.loadSettings();
  }

  /**
   * 获取 LLM 配置（用于初始化 LLM 客户端）
   */
  getLLMConfig(): {
    apiKey?: string;
    baseURL?: string;
    model?: string;
    maxTokens?: number;
    temperature?: number;
    mockMode?: boolean;
  } {
    return {
      apiKey: this.settings.api.apiKey || undefined,
      baseURL: this.settings.api.baseURL || undefined,
      model: this.settings.api.model,
      maxTokens: this.settings.api.maxTokens,
      temperature: this.settings.api.temperature,
      mockMode: this.settings.mockMode,
    };
  }
}

// ============== 全局配置实例 ==============

let globalSettingsManager: SettingsManager | null = null;

/**
 * 获取全局配置管理器实例
 */
export function getSettingsManager(): SettingsManager {
  if (!globalSettingsManager) {
    globalSettingsManager = new SettingsManager();
  }
  return globalSettingsManager;
}

/**
 * 获取当前配置（快捷函数）
 */
export function getSettings(): Settings {
  return getSettingsManager().getSettings();
}

/**
 * 获取 API 配置（快捷函数）
 */
export function getAPIConfig(): APIConfig {
  return getSettingsManager().getAPIConfig();
}

/**
 * 获取应用配置（快捷函数）
 */
export function getAppConfig(): AppConfig {
  return getSettingsManager().getAppConfig();
}

/**
 * 获取日志配置（快捷函数）
 */
export function getLogConfig(): LogConfig {
  return getSettingsManager().getLogConfig();
}

/**
 * 验证配置（快捷函数）
 */
export function validateSettings(required: boolean = false): void {
  getSettingsManager().validate(required);
}

/**
 * 是否为 Mock 模式（快捷函数）
 */
export function isMockMode(): boolean {
  return getSettingsManager().isMockMode();
}

/**
 * 是否为详细输出模式（快捷函数）
 */
export function isVerbose(): boolean {
  return getSettingsManager().isVerbose();
}

// ============== 配置验证快捷函数 ==============

/**
 * 检查 API Key 是否已配置
 */
export function isAPIKeyConfigured(): boolean {
  const config = getAPIConfig();
  return !!config.apiKey && config.apiKey.startsWith('sk-');
}

/**
 * 获取配置状态摘要
 */
export function getConfigStatus(): {
  apiKeyConfigured: boolean;
  baseURL: string;
  model: string;
  mockMode: boolean;
  verbose: boolean;
  outputDir: string;
} {
  const api = getAPIConfig();
  const app = getAppConfig();
  return {
    apiKeyConfigured: isAPIKeyConfigured(),
    baseURL: api.baseURL || '(未配置)',
    model: api.model,
    mockMode: isMockMode(),
    verbose: isVerbose(),
    outputDir: app.outputDir,
  };
}
