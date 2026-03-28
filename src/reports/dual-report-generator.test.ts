/**
 * 双版本报告生成器单元测试
 */

import {
  DualReportGenerator,
  generateSinglePatientDualReport,
  verifyReportDifferences,
} from './dual-report-generator.js';
import type {
  ConflictAnalysisResult,
  PatientConflictResult,
  UnifiedConflictDetail,
  ConflictSource,
  UnifiedConflictType,
} from '../rules/rule-engine.js';

// ============== 测试数据构建辅助 ==============

function createMockConflict(
  overrides: Partial<UnifiedConflictDetail> = {}
): UnifiedConflictDetail {
  return {
    id: `conflict_${Math.random().toString(36).substring(2, 9)}`,
    source: '剂量',
    type: '单药品超限',
    severity: '中危',
    description: '阿司匹林剂量偏高',
    drugs: ['阿司匹林'],
    departments: [],
    orderItems: [],
    originalConflict: {} as any,
    score: 65,
    suggestion: '建议降低剂量或更换药品',
    ...overrides,
  };
}

function createMockPatientResult(
  conflicts: UnifiedConflictDetail[] = []
): PatientConflictResult {
  const highCount = conflicts.filter((c) => c.severity === '高危').length;
  const mediumCount = conflicts.filter((c) => c.severity === '中危').length;
  const lowCount = conflicts.filter((c) => c.severity === '低危').length;

  return {
    patientId: 'P001',
    patientName: '张三',
    conflicts,
    highSeverityCount: highCount,
    mediumSeverityCount: mediumCount,
    lowSeverityCount: lowCount,
    totalConflicts: conflicts.length,
    averageScore:
      conflicts.length > 0
        ? Math.round(conflicts.reduce((sum, c) => sum + c.score, 0) / conflicts.length)
        : 0,
    maxScore: conflicts.length > 0 ? Math.max(...conflicts.map((c) => c.score)) : 0,
  };
}

function createMockAnalysisResult(patientResults: PatientConflictResult[]): ConflictAnalysisResult {
  const allConflicts = patientResults.flatMap((p) => p.conflicts);
  const totalConflicts = patientResults.reduce((sum, p) => sum + p.totalConflicts, 0);
  const highSeverityCount = patientResults.reduce((sum, p) => sum + p.highSeverityCount, 0);
  const mediumSeverityCount = patientResults.reduce((sum, p) => sum + p.mediumSeverityCount, 0);
  const lowSeverityCount = patientResults.reduce((sum, p) => sum + p.lowSeverityCount, 0);

  const patientsWithConflicts = patientResults.filter((p) => p.totalConflicts > 0).length;

  const bySource: Record<ConflictSource, number> = {
    '剂量': 0,
    '配伍': 0,
    '跨科': 0,
  };

  const byType: Record<UnifiedConflictType, number> = {} as Record<UnifiedConflictType, number>;

  for (const conflict of allConflicts) {
    bySource[conflict.source]++;
    byType[conflict.type] = (byType[conflict.type] || 0) + 1;
  }

  return {
    patientResults,
    statistics: {
      totalPatients: patientResults.length,
      patientsWithConflicts,
      totalConflicts,
      bySource,
      byType,
      bySeverity: {
        '高危': highSeverityCount,
        '中危': mediumSeverityCount,
        '低危': lowSeverityCount,
      },
      byDepartment: {},
      highRiskPatients: highSeverityCount > 0 ? patientsWithConflicts : 0,
    },
    highRiskPatients: patientResults.filter((p) => p.highSeverityCount > 0),
    analysisTime: 0,
  };
}

// ============== 测试用例 ==============

describe('DualReportGenerator', () => {
  let generator: DualReportGenerator;

  beforeEach(() => {
    generator = new DualReportGenerator({
      includeOverallConfession: true,
      includeReviewAdvice: true,
      maxConflictsPerPatient: 10,
    });
  });

  describe('generateDualReport', () => {
    it('应生成包含医生视角和审方视角的完整报告', async () => {
      const conflict = createMockConflict();
      const patientResult = createMockPatientResult([conflict]);
      const analysisResult = createMockAnalysisResult([patientResult]);

      const dualReport = await generator.generateDualReport(analysisResult, true);

      expect(dualReport).toBeDefined();
      expect(dualReport.doctorReport).toBeDefined();
      expect(dualReport.reviewerReport).toBeDefined();
      expect(dualReport.generatedAt).toBeDefined();
    });

    it('医生视角报告应包含自审对话', async () => {
      const conflict = createMockConflict({
        severity: '中危',
        description: '剂量偏高的测试冲突',
      });
      const patientResult = createMockPatientResult([conflict]);
      const analysisResult = createMockAnalysisResult([patientResult]);

      const dualReport = await generator.generateDualReport(analysisResult, true);

      // 验证医生报告包含自审对话特征
      expect(dualReport.doctorReport.markdown).toContain('💭');
      expect(dualReport.doctorReport.patientConfessions).toHaveLength(1);
      expect(dualReport.doctorReport.patientConfessions[0].dialogue.dialogue).toBeDefined();
    });

    it('审方视角报告应包含客观冲突列表', async () => {
      const conflict = createMockConflict({
        severity: '高危',
        source: '剂量',
        description: '严重超量',
      });
      const patientResult = createMockPatientResult([conflict]);
      const analysisResult = createMockAnalysisResult([patientResult]);

      const dualReport = await generator.generateDualReport(analysisResult, true);

      // 验证审方报告包含冲突详情
      expect(dualReport.reviewerReport.markdown).toContain('高危');
      expect(dualReport.reviewerReport.patientConflicts).toHaveLength(1);
      expect(dualReport.reviewerReport.patientConflicts[0].conflicts).toHaveLength(1);
    });

    it('应正确计算摘要统计', async () => {
      const conflicts = [
        createMockConflict({ severity: '高危', source: '剂量' }),
        createMockConflict({ severity: '中危', source: '配伍' }),
        createMockConflict({ severity: '低危', source: '跨科' }),
      ];
      const patientResult = createMockPatientResult(conflicts);
      const analysisResult = createMockAnalysisResult([patientResult]);

      const dualReport = await generator.generateDualReport(analysisResult, true);

      const summary = dualReport.doctorReport.summary;
      expect(summary.totalConflicts).toBe(3);
      expect(summary.highSeverityCount).toBe(1);
      expect(summary.mediumSeverityCount).toBe(1);
      expect(summary.lowSeverityCount).toBe(1);
    });

    it('应正确处理无冲突的患者', async () => {
      const patientResult = createMockPatientResult([]);
      const analysisResult = createMockAnalysisResult([patientResult]);

      const dualReport = await generator.generateDualReport(analysisResult, true);

      // 无冲突患者不应出现在报告中
      expect(dualReport.doctorReport.patientConfessions).toHaveLength(0);
      expect(dualReport.reviewerReport.patientConflicts).toHaveLength(0);
    });

    it('应正确处理多患者场景', async () => {
      const patients = [
        createMockPatientResult([createMockConflict({ severity: '高危' })]),
        createMockPatientResult([createMockConflict({ severity: '低危' })]),
      ];
      const analysisResult = createMockAnalysisResult(patients);

      const dualReport = await generator.generateDualReport(analysisResult, true);

      expect(dualReport.doctorReport.patientConfessions).toHaveLength(2);
      expect(dualReport.reviewerReport.patientConflicts).toHaveLength(2);
      expect(dualReport.doctorReport.summary.totalPatients).toBe(2);
    });
  });

  describe('generateSinglePatientDualReport', () => {
    it('应生成单患者的双版本报告', async () => {
      const conflict = createMockConflict();
      const patientResult = createMockPatientResult([conflict]);

      const { doctor, reviewer } = await generateSinglePatientDualReport(
        patientResult,
        undefined,
        true
      );

      expect(doctor).toBeDefined();
      expect(reviewer).toBeDefined();
      expect(doctor).toContain('张三');
      expect(reviewer).toContain('张三');
    });
  });
});

describe('verifyReportDifferences', () => {
  it('应正确识别两个版本的差异特征', () => {
    const doctorReport = `
# 医嘱自白书 - 医生视角

## 💭 医嘱自白详情

### 1. 张三

#### 💭 医嘱自白

我担心自己的剂量是不是有点大，请核实...

经过自审，我们发现了一些需要关注的问题...

#### 📌 核心疑虑
- [中危] 阿司匹林剂量偏高
`;

    const reviewerReport = `
# 医嘱自白书 - 审方视角

## 📊 统计分析

- 高危: 1
- 中危: 1
- 低危: 0

### 1. 张三

#### 🟡 中危冲突

**阿司匹林** (剂量冲突)

- 类型: 单药品超限
- 程度: 中危 (评分: 65)
- 说明: 阿司匹林剂量偏高
- 建议: 建议降低剂量或更换药品

【审方补充】作为审方药师...
`;

    const result = verifyReportDifferences(doctorReport, reviewerReport);

    // hasDifferences 为 true 表示两个版本确实不同
    // differences 为空表示两个版本都包含了各自应有的特征
    expect(result.hasDifferences).toBe(true);
    expect(result.differences).toEqual([]);
  });

  it('应检测缺失的特征', () => {
    const doctorReport = `
# 医嘱自白书 - 医生视角

## 💭 医嘱自白

一些内容...
`;

    const reviewerReport = `
# 医嘱自白书 - 审方视角

## 📊 统计分析

一些内容...
`;

    const result = verifyReportDifferences(doctorReport, reviewerReport);

    // 有缺失的特征时，hasDifferences 为 false
    expect(result.hasDifferences).toBe(false);
    expect(result.differences.length).toBeGreaterThan(0);
  });
});

describe('报告格式验证', () => {
  let reportGenerator: DualReportGenerator;

  beforeEach(() => {
    reportGenerator = new DualReportGenerator({
      includeOverallConfession: true,
      includeReviewAdvice: true,
      maxConflictsPerPatient: 10,
    });
  });

  it('医生报告应使用温和语气', async () => {
    const conflict = createMockConflict({ severity: '高危' });
    const patientResult = createMockPatientResult([conflict]);
    const analysisResult = createMockAnalysisResult([patientResult]);

    const dualReport = await reportGenerator.generateDualReport(analysisResult, true);

    // 医生视角不应包含指责性词汇
    const doctorContent = dualReport.doctorReport.markdown;
    expect(doctorContent).not.toContain('错误');
    expect(doctorContent).not.toContain('危险');
    expect(doctorContent).not.toContain('违规');
  });

  it('审方报告应提供专业建议', async () => {
    const conflict = createMockConflict({
      severity: '高危',
      suggestion: '建议立即停药并更换方案',
    });
    const patientResult = createMockPatientResult([conflict]);
    const analysisResult = createMockAnalysisResult([patientResult]);

    const dualReport = await reportGenerator.generateDualReport(analysisResult, true);

    // 审方视角应包含建议
    expect(dualReport.reviewerReport.markdown).toContain('建议');
    expect(dualReport.reviewerReport.markdown).toContain('立即停药并更换方案');
  });

  it('报告应包含必要的结构化标记', async () => {
    const conflict = createMockConflict();
    const patientResult = createMockPatientResult([conflict]);
    const analysisResult = createMockAnalysisResult([patientResult]);

    const dualReport = await reportGenerator.generateDualReport(analysisResult, true);

    // 医生报告结构
    expect(dualReport.doctorReport.markdown).toContain('# 医嘱自白书');
    expect(dualReport.doctorReport.markdown).toContain('👨‍⚕️ 医生视角');
    expect(dualReport.doctorReport.markdown).toContain('## 📋 概览');

    // 审方报告结构
    expect(dualReport.reviewerReport.markdown).toContain('💊 审方视角');
    expect(dualReport.reviewerReport.markdown).toContain('## 📊 统计分析');
  });
});
