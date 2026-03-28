/**
 * CLI 模块测试
 */

import {
  parseArgs,
  validateFormat,
} from './cli.js';

describe('CLI 模块', () => {
  describe('parseArgs', () => {
    test('解析 --help 参数', () => {
      const config = parseArgs(['--help']);
      expect(config.help).toBe(true);
    });

    test('解析 -h 短参数', () => {
      const config = parseArgs(['-h']);
      expect(config.help).toBe(true);
    });

    test('解析 --version 参数', () => {
      const config = parseArgs(['--version']);
      expect(config.version).toBe(true);
    });

    test('解析 --input 参数', () => {
      const config = parseArgs(['--input', 'data/test.csv']);
      expect(config.input).toBe('data/test.csv');
    });

    test('解析 -i 短参数', () => {
      const config = parseArgs(['-i', 'data/test.csv']);
      expect(config.input).toBe('data/test.csv');
    });

    test('解析 --output 参数', () => {
      const config = parseArgs(['--output', './reports']);
      expect(config.output).toBe('./reports');
    });

    test('解析 --format 参数', () => {
      const config = parseArgs(['--format', 'json']);
      expect(config.format).toBe('json');
    });

    test('解析 --mock 参数', () => {
      const config = parseArgs(['--mock']);
      expect(config.mock).toBe(true);
    });

    test('解析 --verbose 参数', () => {
      const config = parseArgs(['--verbose']);
      expect(config.verbose).toBe(true);
    });

    test('解析多个参数', () => {
      const config = parseArgs([
        '--input',
        'data/test.csv',
        '--output',
        './reports',
        '--format',
        'markdown',
        '--mock',
        '--verbose',
      ]);

      expect(config.input).toBe('data/test.csv');
      expect(config.output).toBe('./reports');
      expect(config.format).toBe('markdown');
      expect(config.mock).toBe(true);
      expect(config.verbose).toBe(true);
    });

    test('解析位置参数作为输入文件', () => {
      const config = parseArgs(['data/test.csv']);
      expect(config.input).toBe('data/test.csv');
    });

    test('未知选项抛出错误', () => {
      expect(() => parseArgs(['--unknown', 'value'])).toThrow('未知选项');
    });

    test('--input 缺少值时抛出错误', () => {
      expect(() => parseArgs(['--input'])).toThrow('--input 选项需要指定文件路径');
    });

    test('--output 缺少值时抛出错误', () => {
      expect(() => parseArgs(['--output'])).toThrow('--output 选项需要指定目录路径');
    });

    test('--format 缺少值时抛出错误', () => {
      expect(() => parseArgs(['--format'])).toThrow('--format 选项需要指定格式');
    });

    test('未知选项抛出错误', () => {
      expect(() => parseArgs(['--invalid'])).toThrow('未知选项');
    });
  });

  describe('validateFormat', () => {
    test('返回默认格式 json', () => {
      expect(validateFormat(undefined)).toBe('json');
    });

    test('接受小写格式', () => {
      expect(validateFormat('json')).toBe('json');
      expect(validateFormat('markdown')).toBe('markdown');
      expect(validateFormat('html')).toBe('html');
    });

    test('接受大写格式', () => {
      expect(validateFormat('JSON')).toBe('json');
      expect(validateFormat('MARKDOWN')).toBe('markdown');
      expect(validateFormat('HTML')).toBe('html');
    });

    test('无效格式抛出错误', () => {
      expect(() => validateFormat('pdf')).toThrow('无效的输出格式');
    });
  });
});
