/**
 * 双版本报告生成器
 *
 * 生成两种视角的报告：
 * 1. 医生视角报告：医嘱自白独白为主，温和提醒为辅
 * 2. 审方视角报告：客观冲突列表为主，专业建议为辅
 */

import {
  PatientConflictResult,
  ConflictAnalysisResult,
  ConflictSource,
  ConflictSeverity,
  getSourceIcon,
} from '../rules/rule-engine.js';
import {
  SelfReviewDialogueResult,
  SelfReviewDialogueGenerator,
} from '../llm/self-review-dialogue.js';

// ============== 类型定义 ==============

/** 报告视角类型 */
export type ReportPerspective = 'doctor' | 'reviewer';

/** 双版本报告 */
export interface DualReport {
  /** 报告生成时间 */
  generatedAt: string;
  /** 医生视角报告 */
  doctorReport: DoctorReport;
  /** 审方视角报告 */
  reviewerReport: ReviewerReport;
}

/** 医生视角报告 */
export interface DoctorReport {
  /** 报告标题 */
  title: string;
  /** 报告摘要 */
  summary: ReportSummary;
  /** 患者独白列表 */
  patientConfessions: PatientConfession[];
  /** 整体独白（可选） */
  overallConfession?: string;
  /** Markdown 格式完整报告 */
  markdown: string;
}

/** 审方视角报告 */
export interface ReviewerReport {
  /** 报告标题 */
  title: string;
  /** 报告摘要 */
  summary: ReportSummary;
  /** 患者冲突详情列表 */
  patientConflicts: PatientConflictDetail[];
  /** 统计分析 */
  statistics: ConflictStatisticsSection;
  /** Markdown 格式完整报告 */
  markdown: string;
}

/** 报告摘要 */
export interface ReportSummary {
  /** 患者总数 */
  totalPatients: number;
  /** 有冲突患者数 */
  patientsWithConflicts: number;
  /** 冲突总数 */
  totalConflicts: number;
  /** 高危数 */
  highSeverityCount: number;
  /** 中危数 */
  mediumSeverityCount: number;
  /** 低危数 */
  lowSeverityCount: number;
  /** 建议优先级 */
  priorityAdvice: string;
}

/** 患者独白（医生视角） */
export interface PatientConfession {
  /** 患者ID */
  patientId: string;
  /** 患者姓名 */
  patientName: string;
  /** 独白类型 */
  dialogueType: 'single' | 'multi' | 'comprehensive';
  /** 自审对话结果 */
  dialogue: SelfReviewDialogueResult;
  /** 涉及冲突数 */
  conflictCount: number;
}

/** 患者冲突详情（审方视角） */
export interface PatientConflictDetail {
  /** 患者ID */
  patientId: string;
  /** 患者姓名 */
  patientName: string;
  /** 冲突列表（按严重程度排序） */
  conflicts: ConflictItem[];
  /** 高危数 */
  highCount: number;
  /** 中危数 */
  mediumCount: number;
  /** 低危数 */
  lowCount: number;
  /** 总评分 */
  maxScore: number;
}

/** 冲突项目 */
export interface ConflictItem {
  /** 冲突ID */
  id: string;
  /** 来源 */
  source: ConflictSource;
  /** 类型 */
  type: string;
  /** 严重程度 */
  severity: ConflictSeverity;
  /** 描述 */
  description: string;
  /** 涉及药品 */
  drugs: string[];
  /** 涉及科室 */
  departments: string[];
  /** 评分 */
  score: number;
  /** 建议 */
  suggestion: string;
}

/** 冲突统计区块 */
export interface ConflictStatisticsSection {
  /** 按来源统计 */
  bySource: Record<ConflictSource, number>;
  /** 按类型统计 */
  byType: Record<string, number>;
  /** 按科室统计 */
  byDepartment: Record<string, number>;
}

/** 报告生成配置 */
export interface DualReportConfig {
  /** 是否包含整体独白 */
  includeOverallConfession?: boolean;
  /** 是否包含审方补充 */
  includeReviewAdvice?: boolean;
  /** 最大显示冲突数（每患者） */
  maxConflictsPerPatient?: number;
  /** 输出语言 */
  language?: 'zh-CN' | 'en-US';
}

// ============== 常量定义 ==============

const SOURCE_LABELS: Record<ConflictSource, string> = {
  '剂量': '剂量冲突',
  '配伍': '配伍禁忌',
  '跨科': '跨科冲突',
};

// ============== 辅助函数 ==============

/**
 * 生成报告头部
 */
function generateReportHeader(title: string, perspective: ReportPerspective): string {
  const perspectiveLabel = perspective === 'doctor' ? '👨‍⚕️ 医生视角' : '💊 审方视角';
  return `# ${title}

${perspectiveLabel} | 生成时间: ${new Date().toLocaleString('zh-CN')}

---
`;
}

/**
 * 生成摘要区块
 */
function generateSummarySection(summary: ReportSummary, perspective: ReportPerspective): string {
  const priorityText = summary.highSeverityCount > 0
    ? '🔴 **优先处理高危冲突**'
    : summary.mediumSeverityCount > 0
      ? '🟡 **建议关注中危冲突**'
      : '🟢 **整体用药情况良好**';

  if (perspective === 'doctor') {
    return `## 📋 概览

| 项目 | 数值 |
|------|------|
| 患者总数 | ${summary.totalPatients} |
| 有待确认患者 | ${summary.patientsWithConflicts} |
| 医嘱疑虑总数 | ${summary.totalConflicts} |
| 高危 | ${summary.highSeverityCount} |
| 中危 | ${summary.mediumSeverityCount} |
| 低危 | ${summary.lowSeverityCount} |

${priorityText}

`;
  } else {
    return `## 📊 统计分析

| 项目 | 数值 |
|------|------|
| 患者总数 | ${summary.totalPatients} |
| 有冲突患者 | ${summary.patientsWithConflicts} |
| 冲突总数 | ${summary.totalConflicts} |
| 高危 | ${summary.highSeverityCount} |
| 中危 | ${summary.mediumSeverityCount} |
| 低危 | ${summary.lowSeverityCount} |

### 按来源分布

- 💊 剂量冲突: ${summary.highSeverityCount + summary.mediumSeverityCount + summary.lowSeverityCount > 0 ? '详见下方' : '0'}
- ⚠️ 配伍禁忌: ${summary.totalConflicts - summary.highSeverityCount - summary.mediumSeverityCount - summary.lowSeverityCount || 0}
- 🏥 跨科冲突: 0

${priorityText}

`;
  }
}

/**
 * 生成患者独白区块（医生视角）
 */
function generateDoctorPatientSection(
  patientConfession: PatientConfession,
  index: number
): string {
  const { patientId, patientName, dialogue, conflictCount } = patientConfession;
  const severity = dialogue.severity;
  const severityIcon = severity === '高危' ? '🔴' : severity === '中危' ? '🟡' : '🟢';

  let section = `### ${index}. ${patientName} ${severityIcon}

**患者ID**: ${patientId} | **涉及疑虑**: ${conflictCount} 个

`;

  // 自审独白（主体）
  section += `#### 💭 医嘱自白

${dialogue.dialogue}

`;

  // 疑虑列表
  if (dialogue.concerns.length > 0) {
    section += `#### 📌 核心疑虑

`;
    for (const concern of dialogue.concerns) {
      section += `- ${concern}\n`;
    }
    section += '\n';
  }

  // 审方补充（温和提醒）
  if (dialogue.reviewAdvice) {
    section += `#### 💡 供参考

${dialogue.reviewAdvice}

`;
  }

  section += '---\n\n';
  return section;
}

/**
 * 生成患者冲突区块（审方视角）
 */
function generateReviewerPatientSection(
  patientDetail: PatientConflictDetail,
  index: number
): string {
  const { patientId, patientName, conflicts, highCount, mediumCount, lowCount, maxScore } = patientDetail;

  let section = `### ${index}. ${patientName}

**患者ID**: ${patientId} | **高危: ${highCount} | 中危: ${mediumCount} | 低危: ${lowCount}** | **最高评分: ${maxScore}**

`;

  // 高危冲突（优先显示）
  const highConflicts = conflicts.filter((c) => c.severity === '高危');
  if (highConflicts.length > 0) {
    section += `#### 🔴 高危冲突 (${highConflicts.length})

`;
    for (const conflict of highConflicts) {
      section += generateConflictItem(conflict);
    }
    section += '\n';
  }

  // 中危冲突
  const mediumConflicts = conflicts.filter((c) => c.severity === '中危');
  if (mediumConflicts.length > 0) {
    section += `#### 🟡 中危冲突 (${mediumConflicts.length})

`;
    for (const conflict of mediumConflicts) {
      section += generateConflictItem(conflict);
    }
    section += '\n';
  }

  // 低危冲突
  const lowConflicts = conflicts.filter((c) => c.severity === '低危');
  if (lowConflicts.length > 0) {
    section += `#### 🔵 低危冲突 (${lowConflicts.length})

`;
    for (const conflict of lowConflicts) {
      section += generateConflictItem(conflict);
    }
    section += '\n';
  }

  section += '---\n\n';
  return section;
}

/**
 * 生成单个冲突项
 */
function generateConflictItem(conflict: ConflictItem): string {
  const icon = getSourceIcon(conflict.source);
  return `**${icon} ${conflict.drugs.join('、')}** (${SOURCE_LABELS[conflict.source]})

- 类型: ${conflict.type}
- 程度: ${conflict.severity} (评分: ${conflict.score})
- 说明: ${conflict.description}
${conflict.departments.length > 0 ? `- 涉及科室: ${conflict.departments.join('、')}\n` : ''}- 建议: ${conflict.suggestion}

`;
}

/**
 * 生成整体统计区块（审方视角）
 */
function generateStatisticsSection(stats: ConflictStatisticsSection): string {
  let section = `## 📈 整体统计

### 按来源

| 来源 | 数量 |
|------|------|
| 💊 剂量冲突 | ${stats.bySource['剂量'] || 0} |
| ⚠️ 配伍禁忌 | ${stats.bySource['配伍'] || 0} |
| 🏥 跨科冲突 | ${stats.bySource['跨科'] || 0} |

`;

  // 按科室统计（如果有跨科冲突）
  const deptEntries = Object.entries(stats.byDepartment).filter(([, count]) => count > 0);
  if (deptEntries.length > 0) {
    section += `### 按涉及科室

`;
    for (const [dept, count] of deptEntries) {
      section += `- ${dept}: ${count} 个冲突\n`;
    }
    section += '\n';
  }

  return section;
}

/**
 * 生成页脚
 */
function generateFooter(): string {
  return `
---

*本报告由医嘱自白书生成器自动生成*
*医嘱自审对话，仅供参考，不作为最终医疗决策依据*
`;
}

// ============== 核心生成器类 ==============

/**
 * 双版本报告生成器
 */
export class DualReportGenerator {
  private config: DualReportConfig;
  private dialogueGenerator: SelfReviewDialogueGenerator;

  constructor(config?: DualReportConfig) {
    this.config = {
      includeOverallConfession: true,
      includeReviewAdvice: true,
      maxConflictsPerPatient: 10,
      language: 'zh-CN',
      ...config,
    };
    this.dialogueGenerator = new SelfReviewDialogueGenerator({
      includeReviewAdvice: this.config.includeReviewAdvice,
      tone: 'gentle',
    });
  }

  /**
   * 生成完整双版本报告
   */
  async generateDualReport(
    analysisResult: ConflictAnalysisResult,
    mockMode: boolean = false
  ): Promise<DualReport> {
    // 生成医生视角报告
    const doctorReport = await this.generateDoctorReport(analysisResult, mockMode);

    // 生成审方视角报告
    const reviewerReport = this.generateReviewerReport(analysisResult);

    return {
      generatedAt: new Date().toISOString(),
      doctorReport,
      reviewerReport,
    };
  }

  /**
   * 构建报告摘要
   */
  private buildSummary(analysisResult: ConflictAnalysisResult): ReportSummary {
    const { statistics } = analysisResult;
    return {
      totalPatients: statistics.totalPatients,
      patientsWithConflicts: statistics.patientsWithConflicts,
      totalConflicts: statistics.totalConflicts,
      highSeverityCount: statistics.bySeverity['高危'] || 0,
      mediumSeverityCount: statistics.bySeverity['中危'] || 0,
      lowSeverityCount: statistics.bySeverity['低危'] || 0,
      priorityAdvice: this.generatePriorityAdvice(statistics.bySeverity),
    };
  }

  /**
   * 生成优先级建议
   */
  private generatePriorityAdvice(bySeverity: Record<ConflictSeverity, number>): string {
    const high = bySeverity['高危'] || 0;
    const medium = bySeverity['中危'] || 0;

    if (high > 0) {
      return `发现 ${high} 个高危冲突，建议优先处理`;
    } else if (medium > 0) {
      return `发现 ${medium} 个中危冲突，建议关注`;
    } else {
      return '整体用药情况良好';
    }
  }

  /**
   * 生成医生视角报告
   */
  private async generateDoctorReport(
    analysisResult: ConflictAnalysisResult,
    mockMode: boolean
  ): Promise<DoctorReport> {
    const patientConfessions: PatientConfession[] = [];

    for (const patientResult of analysisResult.patientResults) {
      if (patientResult.totalConflicts === 0) continue;

      // 生成自审对话
      const dialogue = await this.dialogueGenerator.generateComprehensiveSelfReview(
        patientResult,
        mockMode
      );

      // 确定对话类型
      const dialogueType = patientResult.conflicts.length === 1
        ? 'single'
        : patientResult.conflicts.length <= 3
          ? 'multi'
          : 'comprehensive';

      patientConfessions.push({
        patientId: patientResult.patientId,
        patientName: patientResult.patientName,
        dialogueType,
        dialogue,
        conflictCount: patientResult.totalConflicts,
      });
    }

    // 构建 Markdown
    const summary = this.buildSummary(analysisResult);
    let markdown = generateReportHeader('医嘱自白书 - 医生视角', 'doctor');
    markdown += generateSummarySection(summary, 'doctor');

    if (patientConfessions.length > 0) {
      markdown += `## 💭 患者医嘱自白详情

`;
      patientConfessions.forEach((pc, index) => {
        markdown += generateDoctorPatientSection(pc, index + 1);
      });
    }

    markdown += generateFooter();

    return {
      title: '医嘱自白书 - 医生视角',
      summary,
      patientConfessions,
      markdown,
    };
  }

  /**
   * 生成审方视角报告
   */
  private generateReviewerReport(analysisResult: ConflictAnalysisResult): ReviewerReport {
    const patientConflicts: PatientConflictDetail[] = [];

    for (const patientResult of analysisResult.patientResults) {
      if (patientResult.totalConflicts === 0) continue;

      const conflicts: ConflictItem[] = patientResult.conflicts
        .slice(0, this.config.maxConflictsPerPatient)
        .map((c) => ({
          id: c.id,
          source: c.source,
          type: c.type,
          severity: c.severity,
          description: c.description,
          drugs: c.drugs,
          departments: c.departments,
          score: c.score,
          suggestion: c.suggestion,
        }));

      patientConflicts.push({
        patientId: patientResult.patientId,
        patientName: patientResult.patientName,
        conflicts,
        highCount: patientResult.highSeverityCount,
        mediumCount: patientResult.mediumSeverityCount,
        lowCount: patientResult.lowSeverityCount,
        maxScore: patientResult.maxScore,
      });
    }

    // 构建统计区块
    const statisticsSection: ConflictStatisticsSection = {
      bySource: analysisResult.statistics.bySource,
      byType: analysisResult.statistics.byType as Record<string, number>,
      byDepartment: analysisResult.statistics.byDepartment,
    };

    // 构建 Markdown
    const summary = this.buildSummary(analysisResult);
    let markdown = generateReportHeader('医嘱自白书 - 审方视角', 'reviewer');
    markdown += generateSummarySection(summary, 'reviewer');
    markdown += generateStatisticsSection(statisticsSection);

    if (patientConflicts.length > 0) {
      markdown += `## 📋 患者冲突详情

`;
      patientConflicts.forEach((pc, index) => {
        markdown += generateReviewerPatientSection(pc, index + 1);
      });
    }

    markdown += generateFooter();

    return {
      title: '医嘱自白书 - 审方视角',
      summary,
      patientConflicts,
      statistics: statisticsSection,
      markdown,
    };
  }

  /**
   * 生成单患者双版本报告
   */
  async generateSinglePatientDualReport(
    patientResult: PatientConflictResult,
    mockMode: boolean = false
  ): Promise<{ doctor: string; reviewer: string }> {
    const analysisResult: ConflictAnalysisResult = {
      patientResults: [patientResult],
      statistics: this.calculateSinglePatientStatistics(patientResult),
      highRiskPatients: patientResult.highSeverityCount > 0 ? [patientResult] : [],
      analysisTime: 0,
    };

    const dualReport = await this.generateDualReport(analysisResult, mockMode);
    return {
      doctor: dualReport.doctorReport.markdown,
      reviewer: dualReport.reviewerReport.markdown,
    };
  }

  /**
   * 计算单患者统计
   */
  private calculateSinglePatientStatistics(
    patientResult: PatientConflictResult
  ): ConflictAnalysisResult['statistics'] {
    const bySource: Record<ConflictSource, number> = {
      '剂量': 0,
      '配伍': 0,
      '跨科': 0,
    };

    const byType: Record<string, number> = {};
    const byDepartment: Record<string, number> = {};

    for (const conflict of patientResult.conflicts) {
      bySource[conflict.source]++;
      byType[conflict.type] = (byType[conflict.type] || 0) + 1;
      for (const dept of conflict.departments) {
        byDepartment[dept] = (byDepartment[dept] || 0) + 1;
      }
    }

    return {
      totalPatients: 1,
      patientsWithConflicts: patientResult.totalConflicts > 0 ? 1 : 0,
      totalConflicts: patientResult.totalConflicts,
      bySource,
      byType,
      bySeverity: {
        '高危': patientResult.highSeverityCount,
        '中危': patientResult.mediumSeverityCount,
        '低危': patientResult.lowSeverityCount,
      },
      byDepartment,
      highRiskPatients: patientResult.highSeverityCount > 0 ? 1 : 0,
    };
  }
}

// ============== 导出快捷函数 ==============

/**
 * 生成双版本报告
 */
export async function generateDualReport(
  analysisResult: ConflictAnalysisResult,
  config?: DualReportConfig,
  mockMode: boolean = false
): Promise<DualReport> {
  const generator = new DualReportGenerator(config);
  return generator.generateDualReport(analysisResult, mockMode);
}

/**
 * 生成单患者双版本报告
 */
export async function generateSinglePatientDualReport(
  patientResult: PatientConflictResult,
  config?: DualReportConfig,
  mockMode: boolean = false
): Promise<{ doctor: string; reviewer: string }> {
  const generator = new DualReportGenerator(config);
  return generator.generateSinglePatientDualReport(patientResult, mockMode);
}

// ============== 单元测试验证 ==============

/**
 * 验证双版本差异
 */
export function verifyReportDifferences(doctorReport: string, reviewerReport: string): {
  hasDifferences: boolean;
  differences: string[];
} {
  const differences: string[] = [];

  // 检查医生视角特征
  const doctorFeatures = ['医嘱自白', '💭', '自审', '疑虑', '请核实'];
  const reviewerFeatures = ['冲突', '建议', '高危', '中危', '低危', '评分'];

  for (const feature of doctorFeatures) {
    if (!doctorReport.includes(feature)) {
      differences.push(`医生报告缺少特征: ${feature}`);
    }
  }

  for (const feature of reviewerFeatures) {
    if (!reviewerReport.includes(feature)) {
      differences.push(`审方报告缺少特征: ${feature}`);
    }
  }

  // 检查审方报告中的客观性标记
  const objectiveMarkers = ['【审方补充】', '【审方视角】', '【参考意见】'];
  const hasObjectiveMarker = objectiveMarkers.some((marker) => reviewerReport.includes(marker));
  if (!hasObjectiveMarker) {
    differences.push('审方报告缺少客观性标记');
  }

  return {
    hasDifferences: differences.length === 0,
    differences,
  };
}
