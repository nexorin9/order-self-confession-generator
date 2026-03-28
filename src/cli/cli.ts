/**
 * CLI 命令行工具模块
 *
 * 功能：
 * - 命令行参数解析
 * - 帮助信息显示
 * - 版本信息显示
 * - 进度显示
 * - 错误提示
 */

import fs from 'fs';
import path from 'path';

// ============== 类型定义 ==============

/** CLI 配置 */
export interface CLIConfig {
  input?: string;
  output?: string;
  format?: 'json' | 'markdown' | 'html';
  mock?: boolean;
  verbose?: boolean;
  help?: boolean;
  version?: boolean;
}

/** CLI 错误类型 */
export class CLIError extends Error {
  constructor(message: string, public exitCode: number = 1) {
    super(message);
    this.name = 'CLIError';
  }
}

// ============== 常量 ==============

const VERSION = '1.0.0';
const PROGRAM_NAME = '医嘱自白书生成器';

// ============== ANSI 颜色代码 ==============

const colors = {
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m',
  white: '\x1b[37m',
  gray: '\x1b[90m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  reset: '\x1b[0m',
};

function red(text: string): string {
  return `${colors.red}${text}${colors.reset}`;
}

function green(text: string): string {
  return `${colors.green}${text}${colors.reset}`;
}

function yellow(text: string): string {
  return `${colors.yellow}${text}${colors.reset}`;
}

function blue(text: string): string {
  return `${colors.blue}${text}${colors.reset}`;
}

function cyan(text: string): string {
  return `${colors.cyan}${text}${colors.reset}`;
}

function bold(text: string): string {
  return `${colors.bold}${text}${colors.reset}`;
}

function dim(text: string): string {
  return `${colors.dim}${text}${colors.reset}`;
}

// ============== 进度显示 ==============

let progressInterval: ReturnType<typeof setInterval> | null = null;
let progressDots = 0;

export function showProgress(message: string): void {
  if (progressInterval) {
    clearInterval(progressInterval);
  }
  progressDots = 0;

  process.stdout.write(cyan('⚙ ') + message);
  progressInterval = setInterval(() => {
    process.stdout.write('.');
    progressDots++;
    if (progressDots >= 50) {
      process.stdout.write(' ');
      for (let i = 0; i < 50; i++) {
        process.stdout.write('\b');
      }
      process.stdout.write(' '.repeat(50));
      for (let i = 0; i < 50; i++) {
        process.stdout.write('\b');
      }
      progressDots = 0;
    }
  }, 100);
}

export function updateProgress(message: string): void {
  if (progressInterval) {
    clearInterval(progressInterval);
  }
  process.stdout.write('\r' + ' '.repeat(80));
  process.stdout.write('\r');
  showProgress(message);
}

export function hideProgress(): void {
  if (progressInterval) {
    clearInterval(progressInterval);
    progressInterval = null;
  }
  process.stdout.write('\r' + ' '.repeat(80));
  process.stdout.write('\r');
}

export function showSuccess(message: string): void {
  hideProgress();
  console.log(green('✓ ') + message);
}

export function showError(message: string, details?: string): void {
  hideProgress();
  console.error(red('✗ 错误: ') + message);
  if (details && details.length > 0) {
    console.error(dim(details));
  }
}

export function showWarning(message: string): void {
  hideProgress();
  console.log(yellow('⚠ 警告: ') + message);
}

export function showInfo(message: string): void {
  hideProgress();
  console.log(blue('ℹ ') + message);
}

// ============== 帮助信息 ==============

export function showHelp(): void {
  console.log(`
${bold(cyan('🏥 医嘱自白书生成器'))} ${dim(`v${VERSION}`)}

${bold('用法:')}
  node dist/index.js ${yellow('[选项]')}

${bold('选项:')}
  ${yellow('--input')} <文件>     输入 CSV 文件路径（必需）
  ${yellow('--output')} <目录>    输出目录路径（默认: ./reports）
  ${yellow('--format')} <格式>   输出格式: ${green('json')}|${green('markdown')}|${green('html')}（默认: json）
  ${yellow('--mock')}            使用 Mock 模式（无需 API Key）
  ${yellow('--verbose')}         显示详细输出
  ${yellow('--help')}            显示帮助信息
  ${yellow('--version')}         显示版本信息

${bold('示例:')}
  ${dim('node dist/index.js')} ${yellow('--input data/sample-orders.csv')} ${yellow('--output reports')} ${yellow('--mock')}
  ${dim('node dist/index.js')} ${yellow('--input data/sample-orders.csv')} ${yellow('--format markdown')}
  ${dim('node dist/index.js')} ${yellow('--input data/sample-orders.csv')} ${yellow('--format html')} ${yellow('--verbose')}
`);
}

export function showVersion(): void {
  console.log(`${PROGRAM_NAME} v${VERSION}`);
}

// ============== 文件验证 ==============

export function validateInputFile(filePath: string | undefined): void {
  if (!filePath) {
    throw new CLIError('请指定输入文件 (--input <文件>)');
  }

  if (!fs.existsSync(filePath)) {
    throw new CLIError(`输入文件不存在: ${filePath}`, 2);
  }

  const ext = path.extname(filePath).toLowerCase();
  if (ext !== '.csv') {
    throw new CLIError(`输入文件必须是 CSV 格式: ${filePath}`, 2);
  }
}

export function validateOutputDir(dirPath: string | undefined): void {
  if (!dirPath) {
    return; // 使用默认值
  }

  const parentDir = path.dirname(dirPath);
  if (!fs.existsSync(parentDir)) {
    throw new CLIError(`输出目录的父目录不存在: ${parentDir}`, 2);
  }
}

export function validateFormat(format: string | undefined): 'json' | 'markdown' | 'html' {
  if (!format) {
    return 'json';
  }

  const validFormats = ['json', 'markdown', 'html'];
  if (!validFormats.includes(format.toLowerCase())) {
    throw new CLIError(
      `无效的输出格式: ${format}，支持的格式: ${validFormats.join(', ')}`,
      2
    );
  }

  return format.toLowerCase() as 'json' | 'markdown' | 'html';
}

// ============== 参数解析 ==============

export function parseArgs(args: string[] = process.argv.slice(2)): CLIConfig {
  const config: CLIConfig = {};
  let i = 0;

  while (i < args.length) {
    const arg = args[i];

    switch (arg) {
      case '--input':
      case '-i':
        if (i + 1 >= args.length) {
          throw new CLIError(`--input 选项需要指定文件路径`, 2);
        }
        config.input = args[++i];
        break;

      case '--output':
      case '-o':
        if (i + 1 >= args.length) {
          throw new CLIError(`--output 选项需要指定目录路径`, 2);
        }
        config.output = args[++i];
        break;

      case '--format':
      case '-f':
        if (i + 1 >= args.length) {
          throw new CLIError(`--format 选项需要指定格式 (json|markdown|html)`, 2);
        }
        config.format = args[++i] as 'json' | 'markdown' | 'html';
        break;

      case '--mock':
      case '-m':
        config.mock = true;
        break;

      case '--verbose':
      case '-v':
        config.verbose = true;
        break;

      case '--help':
      case '-h':
        config.help = true;
        break;

      case '--version':
      case '-V':
        config.version = true;
        break;

      default:
        if (arg.startsWith('-')) {
          throw new CLIError(`未知选项: ${arg}，请使用 --help 查看帮助`, 2);
        }
        // 如果不是选项，假设它是输入文件
        if (!config.input) {
          config.input = arg;
        }
        break;
    }

    i++;
  }

  return config;
}

// ============== CLI 主函数 ==============

export function runCLI(args?: string[]): void {
  try {
    const config = parseArgs(args);

    if (config.version) {
      showVersion();
      return;
    }

    if (config.help) {
      showHelp();
      return;
    }

    // 验证必填参数
    validateInputFile(config.input);
    config.format = validateFormat(config.format);
    validateOutputDir(config.output);

    // 返回配置供主程序使用
    return;
  } catch (error) {
    if (error instanceof CLIError) {
      showError(error.message);
      process.exit(error.exitCode);
    }
    showError('未知错误', error instanceof Error ? error.stack : String(error));
    process.exit(1);
  }
}

// ============== 导出 ==============

export { VERSION, PROGRAM_NAME };
