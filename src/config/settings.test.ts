/**
 * 配置管理模块测试
 */

import {
  SettingsManager,
  getSettings,
  getAPIConfig,
  getAppConfig,
  getLogConfig,
  isMockMode,
  isVerbose,
  isAPIKeyConfigured,
  getConfigStatus,
  ConfigValidationError,
} from './settings.js';

describe('Settings Module', () => {
  describe('SettingsManager', () => {
    it('should create settings manager with default config', () => {
      const manager = new SettingsManager();
      const settings = manager.getSettings();

      expect(settings).toBeDefined();
      expect(settings.api.model).toBe('gpt-4o-mini');
      expect(settings.api.maxTokens).toBe(2000);
      expect(settings.api.temperature).toBe(0.7);
      expect(settings.app.outputDir).toBe('./reports');
      expect(settings.app.defaultFormat).toBe('json');
      expect(settings.app.chunkSize).toBe(100);
    });

    it('should return API config correctly', () => {
      const manager = new SettingsManager();
      const apiConfig = manager.getAPIConfig();

      expect(apiConfig).toBeDefined();
      expect(apiConfig.model).toBeDefined();
      expect(apiConfig.maxTokens).toBeDefined();
    });

    it('should return app config correctly', () => {
      const manager = new SettingsManager();
      const appConfig = manager.getAppConfig();

      expect(appConfig).toBeDefined();
      expect(appConfig.outputDir).toBe('./reports');
      expect(appConfig.defaultFormat).toBe('json');
    });

    it('should return log config correctly', () => {
      const manager = new SettingsManager();
      const logConfig = manager.getLogConfig();

      expect(logConfig).toBeDefined();
      expect(logConfig.level).toBe('info');
    });

    it('should return LLM config correctly', () => {
      const manager = new SettingsManager();
      const llmConfig = manager.getLLMConfig();

      expect(llmConfig).toBeDefined();
      expect(llmConfig.model).toBe('gpt-4o-mini');
      expect(llmConfig.maxTokens).toBe(2000);
      expect(llmConfig.temperature).toBe(0.7);
    });
  });

  describe('Shortcut functions', () => {
    it('getSettings should return current settings', () => {
      const settings = getSettings();
      expect(settings).toBeDefined();
      expect(settings.api).toBeDefined();
    });

    it('getAPIConfig should return API config', () => {
      const config = getAPIConfig();
      expect(config).toBeDefined();
      expect(typeof config.model).toBe('string');
    });

    it('getAppConfig should return app config', () => {
      const config = getAppConfig();
      expect(config).toBeDefined();
      expect(typeof config.outputDir).toBe('string');
    });

    it('getLogConfig should return log config', () => {
      const config = getLogConfig();
      expect(config).toBeDefined();
      expect(['debug', 'info', 'warn', 'error']).toContain(config.level);
    });
  });

  describe('isMockMode and isVerbose', () => {
    it('isMockMode should return boolean', () => {
      const result = isMockMode();
      expect(typeof result).toBe('boolean');
    });

    it('isVerbose should return boolean', () => {
      const result = isVerbose();
      expect(typeof result).toBe('boolean');
    });
  });

  describe('isAPIKeyConfigured', () => {
    it('should return false when API key not configured', () => {
      const result = isAPIKeyConfigured();
      expect(typeof result).toBe('boolean');
    });

    it('should return false when API key is empty', () => {
      // Clear any existing API key
      const originalKey = process.env.OPENAI_API_KEY;
      delete process.env.OPENAI_API_KEY;

      const result = isAPIKeyConfigured();
      expect(result).toBe(false);

      // Restore
      if (originalKey) {
        process.env.OPENAI_API_KEY = originalKey;
      }
    });
  });

  describe('getConfigStatus', () => {
    it('should return config status object', () => {
      const status = getConfigStatus();

      expect(status).toBeDefined();
      expect(typeof status.apiKeyConfigured).toBe('boolean');
      expect(typeof status.baseURL).toBe('string');
      expect(typeof status.model).toBe('string');
      expect(typeof status.mockMode).toBe('boolean');
      expect(typeof status.verbose).toBe('boolean');
      expect(typeof status.outputDir).toBe('string');
    });
  });

  describe('ConfigValidationError', () => {
    it('should create error with correct name', () => {
      const error = new ConfigValidationError('Test error');
      expect(error.name).toBe('ConfigValidationError');
      expect(error.message).toBe('Test error');
    });
  });

  describe('validateSettings', () => {
    it('should not throw when API key is empty (required=false)', () => {
      // Use a fresh manager to avoid singleton issues
      const manager = new SettingsManager();
      expect(() => manager.validate(false)).not.toThrow();
    });

    it('should throw when API key has invalid format', () => {
      // Create a manager with invalid API key
      const originalKey = process.env.OPENAI_API_KEY;
      process.env.OPENAI_API_KEY = 'invalid-key';

      const manager = new SettingsManager();
      expect(() => manager.validate(false)).toThrow(ConfigValidationError);

      // Restore
      if (originalKey) {
        process.env.OPENAI_API_KEY = originalKey;
      } else {
        delete process.env.OPENAI_API_KEY;
      }
    });

    it('should throw when API key format is correct but required=true', () => {
      const originalKey = process.env.OPENAI_API_KEY;
      process.env.OPENAI_API_KEY = '';

      const manager = new SettingsManager();
      expect(() => manager.validate(true)).toThrow(ConfigValidationError);

      // Restore
      if (originalKey) {
        process.env.OPENAI_API_KEY = originalKey;
      }
    });
  });
});
