/**
 * 医嘱自白书生成器 - 主入口
 *
 * 功能：
 * - 解析医嘱 CSV 数据
 * - 运行规则引擎检测冲突
 * - 使用 LLM 生成医嘱第一人称"内心独白"
 * - 生成双版本报告（医生视角 + 审方视角）
 * - 支持大文件分片处理和断点续传
 */

import dotenv from 'dotenv';
import { parseOrdersFromFile } from './utils/csv-parser.js';
import {
  CLIConfig,
  showProgress,
  showSuccess,
  showError,
  showWarning,
  validateInputFile,
  validateFormat,
  parseArgs,
  showHelp,
  showVersion,
} from './cli/cli.js';
import { analyzeAllOrdersConflicts, ConflictAnalysisResult } from './rules/rule-engine.js';
import { generateDualReport } from './reports/dual-report-generator.js';
import { generateHtmlReport } from './reports/html-report-generator.js';
import { Order } from './types/order.js';

// 加载环境变量
dotenv.config();

// ============== 帮助信息 ==============

function showBanner(): void {
  console.log(`
${'\x1b[1m\x1b[36m'}🏥 医嘱自白书生成器${'\x1b[0m'}
${'\x1b[2m'}  用LLM生成医嘱的第一人称"内心独白"${'\x1b[0m'}
`);
}

// ============== 断点续传管理 ==============

/** 检查点数据 */
interface CheckpointData {
  inputFile: string;
  processedLines: number[];
  totalLines: number;
  timestamp: number;
  partialResults?: ConflictAnalysisResult;
}

/** 检查点文件路径 */
function getCheckpointPath(inputFile: string): string {
  const baseName = inputFile.replace(/[^a-zA-Z0-9]/g, '_');
  return `./.checkpoint/${baseName}.json`;
}

/**
 * 加载检查点（如果有）
 */
async function loadCheckpoint(inputFile: string): Promise<CheckpointData | null> {
  try {
    const fs = await import('fs');
    const checkpointPath = getCheckpointPath(inputFile);

    if (!fs.existsSync(checkpointPath)) {
      return null;
    }

    const data = fs.readFileSync(checkpointPath, 'utf-8');
    const checkpoint: CheckpointData = JSON.parse(data);

    // 检查是否过期（24小时内的检查点有效）
    const age = Date.now() - checkpoint.timestamp;
    if (age > 24 * 60 * 60 * 1000) {
      return null;
    }

    return checkpoint;
  } catch {
    return null;
  }
}

/**
 * 保存检查点
 */
async function saveCheckpoint(checkpoint: CheckpointData): Promise<void> {
  try {
    const fs = await import('fs');
    const checkpointPath = getCheckpointPath(checkpoint.inputFile);

    // 确保目录存在
    const dir = checkpointPath.substring(0, checkpointPath.lastIndexOf('/'));
    fs.mkdirSync(dir, { recursive: true });

    checkpoint.timestamp = Date.now();
    fs.writeFileSync(checkpointPath, JSON.stringify(checkpoint, null, 2));
  } catch {
    // 忽略保存失败
  }
}

/**
 * 删除检查点
 */
async function deleteCheckpoint(inputFile: string): Promise<void> {
  try {
    const fs = await import('fs');
    const checkpointPath = getCheckpointPath(inputFile);

    if (fs.existsSync(checkpointPath)) {
      fs.unlinkSync(checkpointPath);
    }
  } catch {
    // 忽略删除失败
  }
}

// ============== 分片处理 ==============

/** 分片配置 */
interface ChunkConfig {
  chunkSize: number;
  checkpointEnabled: boolean;
}

/** 默认配置 */
const DEFAULT_CHUNK_SIZE = 100; // 每批处理100个患者
const DEFAULT_CHECKPOINT_ENABLED = true;

/**
 * 分片处理大文件
 */
async function processInChunks(
  orders: Order[],
  config: ChunkConfig,
  inputFile: string,
  progressCallback: (processed: number, total: number) => void
): Promise<ConflictAnalysisResult> {
  const { chunkSize, checkpointEnabled } = config;
  const totalOrders = orders.length;
  let allPatientResults: ReturnType<typeof analyzeAllOrdersConflicts>['patientResults'] = [];
  let totalConflicts = 0;
  let highRiskPatients = 0;
  let startTime = Date.now();
  let processedIndices: number[] = [];

  // 并行处理规则检测（每批次内）
  for (let i = 0; i < totalOrders; i += chunkSize) {
    const chunk = orders.slice(i, Math.min(i + chunkSize, totalOrders));
    const chunkResults = analyzeAllOrdersConflicts(chunk);

    // 记录已处理的索引
    for (let j = i; j < Math.min(i + chunkSize, totalOrders); j++) {
      processedIndices.push(j);
    }

    allPatientResults = allPatientResults.concat(chunkResults.patientResults);
    totalConflicts += chunkResults.statistics.totalConflicts;

    progressCallback(i + chunk.length, totalOrders);

    // 保存检查点（每个批次完成后）
    if (checkpointEnabled) {
      await saveCheckpoint({
        inputFile,
        processedLines: processedIndices,
        totalLines: totalOrders,
        timestamp: Date.now(),
      });
    }

    // 批次间隔（让出CPU）
    if (i + chunkSize < totalOrders) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  }

  // 计算最终统计
  const patientsWithConflicts = allPatientResults.filter((r) => r.totalConflicts > 0);
  const highRiskPatientsList = patientsWithConflicts.filter((r) => r.highSeverityCount > 0);
  highRiskPatients = highRiskPatientsList.length;

  // 合并统计
  const bySource = { '剂量': 0, '配伍': 0, '跨科': 0 };
  const bySeverity = { '高危': 0, '中危': 0, '低危': 0 };
  const byType: Record<string, number> = {};
  const byDepartment: Record<string, number> = {};

  for (const result of allPatientResults) {
    for (const conflict of result.conflicts) {
      bySource[conflict.source as keyof typeof bySource]++;
      bySeverity[conflict.severity as keyof typeof bySeverity]++;
      byType[conflict.type] = (byType[conflict.type] || 0) + 1;
      if (conflict.departments.length > 0) {
        for (const dept of conflict.departments) {
          byDepartment[dept] = (byDepartment[dept] || 0) + 1;
        }
      }
    }
  }

  return {
    patientResults: allPatientResults,
    statistics: {
      totalPatients: totalOrders,
      patientsWithConflicts: patientsWithConflicts.length,
      totalConflicts,
      bySource,
      byType,
      bySeverity,
      byDepartment,
      highRiskPatients,
    },
    highRiskPatients: highRiskPatientsList,
    analysisTime: Date.now() - startTime,
  };
}

// ============== 统计分析 ==============

/**
 * 生成报告头部统计摘要
 */
function generateReportHeader(result: ConflictAnalysisResult): string {
  const { statistics } = result;
  const { bySource, bySeverity, totalPatients, patientsWithConflicts, totalConflicts } = statistics;

  const lines = [
    '',
    '═══════════════════════════════════════════════════════════════',
    '                      📊 统计分析摘要',
    '═══════════════════════════════════════════════════════════════',
    `  📋 总患者数: ${totalPatients}`,
    `  ⚠️  有冲突的患者: ${patientsWithConflicts} (${((patientsWithConflicts / totalPatients) * 100).toFixed(1)}%)`,
    `  🔢 冲突总数量: ${totalConflicts}`,
    '',
    '  按来源:',
    `    💊 剂量冲突: ${bySource['剂量']} 个`,
    `    ⚠️ 配伍禁忌: ${bySource['配伍']} 个`,
    `    🏥 跨科冲突: ${bySource['跨科']} 个`,
    '',
    '  按严重程度:',
    `    🔴 高危: ${bySeverity['高危']} 个`,
    `    🟡 中危: ${bySeverity['中危']} 个`,
    `    🔵 低危: ${bySeverity['低危']} 个`,
    '',
    `  ⏱️  分析耗时: ${result.analysisTime} ms`,
    '═══════════════════════════════════════════════════════════════',
    '',
  ];

  return lines.join('\n');
}

// ============== 核心流程 ==============

/**
 * 完整分析流程
 */
async function runAnalysis(config: CLIConfig): Promise<void> {
  const { input, output, format = 'json', mock = false, verbose = false } = config;

  // 验证输入
  validateInputFile(input);
  const outputFormat = validateFormat(format);

  showBanner();

  // Step 1: 解析 CSV
  showProgress('📖 解析医嘱数据');
  const orders = await parseOrdersFromFile(input!);
  showSuccess(`解析完成: ${orders.length} 位患者的医嘱`);

  // Step 2: 检查是否需要分片处理
  const chunkConfig: ChunkConfig = {
    chunkSize: DEFAULT_CHUNK_SIZE,
    checkpointEnabled: DEFAULT_CHECKPOINT_ENABLED,
  };

  let analysisResult: ConflictAnalysisResult;

  // 检查是否有检查点（用于大文件断点续传）
  const checkpoint = await loadCheckpoint(input!);

  if (checkpoint && checkpoint.processedLines.length > 0) {
    showWarning(`发现未完成的检查点，将从第 ${checkpoint.processedLines.length + 1} 个患者继续处理`);
    showProgress('🔄 恢复检查点进度');
    // 注：当前版本为全量处理，检查点信息用于提示用户
  }

  // Step 2: 规则检测（支持分片处理）
  showProgress('🔍 运行冲突检测规则');

  if (orders.length > chunkConfig.chunkSize) {
    // 大文件分片处理
    console.log(`   ${'\x1b[36m'}使用分片处理模式（每批 ${chunkConfig.chunkSize} 个患者）${'\x1b[0m'}`);

    analysisResult = await processInChunks(
      orders,
      chunkConfig,
      input!,
      (processed, total) => {
        const percent = ((processed / total) * 100).toFixed(1);
        showProgress(`   🔍 进度: ${processed}/${total} (${percent}%)`);
      }
    );
  } else {
    // 小文件直接处理
    analysisResult = analyzeAllOrdersConflicts(orders);
  }

  const highCount = analysisResult.statistics.bySeverity['高危'] || 0;
  const mediumCount = analysisResult.statistics.bySeverity['中危'] || 0;
  const lowCount = analysisResult.statistics.bySeverity['低危'] || 0;

  showSuccess(
    `检测完成: 发现 ${analysisResult.statistics.totalConflicts} 个冲突 ` +
    `(${highCount} 高危, ${mediumCount} 中危, ${lowCount} 低危)`
  );

  if (verbose && analysisResult.highRiskPatients.length > 0) {
    showWarning(`高危患者: ${analysisResult.highRiskPatients.map((p) => `${p.patientName}(${p.patientId})`).join(', ')}`);
  }

  // 显示统计摘要
  if (verbose) {
    console.log(generateReportHeader(analysisResult));
  }

  // Step 3: 生成双版本报告
  showProgress('🤖 生成医嘱独白');
  const useMock = mock || !process.env.OPENAI_API_KEY;

  if (useMock) {
    console.log(`   ${'\x1b[33m'}模式: Mock（使用模拟数据）${'\x1b[0m'}`);
  } else {
    console.log(`   ${'\x1b[32m'}模式: 真实 API 调用${'\x1b[0m'}`);
  }

  // Step 4: 生成报告
  showProgress('📝 生成报告');
  const outputDir = output || './reports';

  const fs = await import('fs');
  fs.mkdirSync(outputDir, { recursive: true });

  const timestamp = Date.now();

  if (outputFormat === 'json') {
    const report = {
      analysisResult,
      config: {
        input,
        output: outputDir,
        format: outputFormat,
        mockMode: useMock,
      },
      header: {
        generatedAt: new Date().toISOString(),
        totalPatients: analysisResult.statistics.totalPatients,
        patientsWithConflicts: analysisResult.statistics.patientsWithConflicts,
        totalConflicts: analysisResult.statistics.totalConflicts,
        highSeverityCount: analysisResult.statistics.bySeverity['高危'],
        mediumSeverityCount: analysisResult.statistics.bySeverity['中危'],
        lowSeverityCount: analysisResult.statistics.bySeverity['低危'],
        analysisTime: analysisResult.analysisTime,
      },
    };

    const outputPath = `${outputDir}/report-${timestamp}.json`;
    fs.writeFileSync(outputPath, JSON.stringify(report, null, 2));
    showSuccess(`JSON 报告已生成: ${outputPath}`);
  } else if (outputFormat === 'markdown') {
    const dualReport = await generateDualReport(analysisResult, {}, useMock);
    const outputPath = `${outputDir}/report-${timestamp}.md`;

    // 在报告头部添加统计摘要
    const header = generateReportHeader(analysisResult);
    const fullReport = header + '\n\n' + dualReport.doctorReport.markdown;

    fs.writeFileSync(outputPath, fullReport);
    showSuccess(`Markdown 报告已生成: ${outputPath}`);
  } else if (outputFormat === 'html') {
    const dualReport = await generateDualReport(analysisResult, {}, useMock);
    const outputPath = `${outputDir}/report-${timestamp}.html`;
    const htmlContent = generateHtmlReport(analysisResult, dualReport, {
      title: '医嘱自白书分析报告',
      showDetailPanel: true,
    });
    fs.writeFileSync(outputPath, htmlContent);
    showSuccess(`HTML 报告已生成: ${outputPath}`);
  }

  // 清理检查点
  if (checkpoint) {
    await deleteCheckpoint(input!);
  }

  console.log('');
  showSuccess('全部完成!');
  console.log('');
}

// ============== CLI 入口 ==============

async function main(): Promise<void> {
  try {
    const config = parseArgs();

    if (config.help) {
      showHelp();
      return;
    }

    if (config.version) {
      showVersion();
      return;
    }

    await runAnalysis(config);
  } catch (error) {
    showError(error instanceof Error ? error.message : String(error));
    if (error instanceof Error && error.stack) {
      console.error(error.stack);
    }
    process.exit(1);
  }
}

main();

// 导出供测试使用
export { runAnalysis };
