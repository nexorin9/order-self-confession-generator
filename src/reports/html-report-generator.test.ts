/**
 * HTML可视化报告生成器 - 单元测试
 */

import type { ConflictAnalysisResult } from '../rules/rule-engine.js';
import type { DualReport } from './dual-report-generator.js';
import { generateHtmlVisualReport } from './html-report-generator.js';

describe('HtmlReportGenerator', () => {
  /** 创建模拟分析结果 */
  function createMockAnalysisResult(): ConflictAnalysisResult {
    return {
      patientResults: [
        {
          patientId: 'P001',
          patientName: '张三',
          conflicts: [
            {
              id: 'C001',
              source: '配伍',
              type: '药物相互作用',
              severity: '高危',
              description: '华法林与阿司匹林联用增加出血风险',
              drugs: ['华法林', '阿司匹林'],
              departments: [],
              orderItems: [],
              originalConflict: {} as any,
              score: 85,
              suggestion: '建议重新评估用药方案',
            },
            {
              id: 'C002',
              source: '剂量',
              type: '单药品超限',
              severity: '中危',
              description: '美托洛尔日剂量超过最大推荐剂量',
              drugs: ['美托洛尔'],
              departments: [],
              orderItems: [],
              originalConflict: {} as any,
              score: 65,
              suggestion: '建议降低剂量或更换药品',
            },
          ],
          highSeverityCount: 1,
          mediumSeverityCount: 1,
          lowSeverityCount: 0,
          totalConflicts: 2,
          averageScore: 75,
          maxScore: 85,
        },
        {
          patientId: 'P002',
          patientName: '李四',
          conflicts: [
            {
              id: 'C003',
              source: '跨科',
              type: '跨科开药冲突',
              severity: '高危',
              description: '心内科和肾内科同时开具影响肾功能的药物',
              drugs: ['福辛普利', '布洛芬'],
              departments: ['心内科', '肾内科'],
              orderItems: [],
              originalConflict: {} as any,
              score: 90,
              suggestion: '建议协调两科用药',
            },
          ],
          highSeverityCount: 1,
          mediumSeverityCount: 0,
          lowSeverityCount: 0,
          totalConflicts: 1,
          averageScore: 90,
          maxScore: 90,
        },
      ],
      statistics: {
        totalPatients: 2,
        patientsWithConflicts: 2,
        totalConflicts: 3,
        bySource: {
          '剂量': 1,
          '配伍': 1,
          '跨科': 1,
        },
        byType: {
          '药物相互作用': 1,
          '单药品超限': 1,
          '跨科开药冲突': 1,
        } as Record<string, number>,
        bySeverity: {
          '高危': 2,
          '中危': 1,
          '低危': 0,
        },
        byDepartment: {
          '心内科': 1,
          '肾内科': 1,
        },
        highRiskPatients: 1,
      },
      highRiskPatients: [
        {
          patientId: 'P001',
          patientName: '张三',
          conflicts: [],
          highSeverityCount: 1,
          mediumSeverityCount: 1,
          lowSeverityCount: 0,
          totalConflicts: 2,
          averageScore: 75,
          maxScore: 85,
        },
      ],
      analysisTime: 100,
    };
  }

  /** 创建模拟双版本报告 */
  function createMockDualReport(): DualReport {
    return {
      generatedAt: new Date().toISOString(),
      doctorReport: {
        title: '医嘱自白书 - 医生视角',
        summary: {
          totalPatients: 2,
          patientsWithConflicts: 2,
          totalConflicts: 3,
          highSeverityCount: 2,
          mediumSeverityCount: 1,
          lowSeverityCount: 0,
          priorityAdvice: '发现2个高危冲突，建议优先处理',
        },
        patientConfessions: [
          {
            patientId: 'P001',
            patientName: '张三',
            dialogueType: 'multi',
            dialogue: {
              title: '医嘱自审对话',
              dialogue: '我（华法林和阿司匹林）联合使用会增加出血风险，我很担心...\n\n我（美托洛尔）的剂量似乎有点高，我需要确认这是否安全...',
              concerns: [
                '华法林与阿司匹林联用可能增加出血风险',
                '美托洛尔剂量是否超过最大推荐剂量',
              ],
              reviewAdvice: '建议重新评估联合用药方案，监测凝血功能',
              drugs: ['华法林', '阿司匹林', '美托洛尔'],
              severity: '高危',
              isMock: true,
            },
            conflictCount: 2,
          },
          {
            patientId: 'P002',
            patientName: '李四',
            dialogueType: 'single',
            dialogue: {
              title: '医嘱自审对话',
              dialogue: '我（福辛普利）和（布洛芬）同时使用可能对肾功能造成影响，我需要确认这是否安全...',
              concerns: [
                '心内科和肾内科同时开具影响肾功能的药物',
              ],
              reviewAdvice: '建议协调两科用药，监测肾功能指标',
              drugs: ['福辛普利', '布洛芬'],
              severity: '高危',
              isMock: true,
            },
            conflictCount: 1,
          },
        ],
        markdown: '',
      },
      reviewerReport: {
        title: '医嘱自白书 - 审方视角',
        summary: {
          totalPatients: 2,
          patientsWithConflicts: 2,
          totalConflicts: 3,
          highSeverityCount: 2,
          mediumSeverityCount: 1,
          lowSeverityCount: 0,
          priorityAdvice: '发现2个高危冲突，建议优先处理',
        },
        patientConflicts: [],
        statistics: {
          bySource: { '剂量': 1, '配伍': 1, '跨科': 1 },
          byType: {},
          byDepartment: { '心内科': 1, '肾内科': 1 },
        },
        markdown: '',
      },
    };
  }

  describe('generateHtmlVisualReport', () => {
    test('应生成包含HTML标签的完整报告', () => {
      const analysisResult = createMockAnalysisResult();
      const dualReport = createMockDualReport();

      const html = generateHtmlVisualReport(analysisResult, dualReport);

      expect(html).toBeTruthy();
      expect(typeof html).toBe('string');
      expect(html.length).toBeGreaterThan(1000);
    });

    test('应包含DOCTYPE和html标签', () => {
      const analysisResult = createMockAnalysisResult();
      const dualReport = createMockDualReport();

      const html = generateHtmlVisualReport(analysisResult, dualReport);

      expect(html).toContain('<!DOCTYPE html>');
      expect(html).toContain('<html');
      expect(html).toContain('</html>');
    });

    test('应包含ECharts CDN引用', () => {
      const analysisResult = createMockAnalysisResult();
      const dualReport = createMockDualReport();

      const html = generateHtmlVisualReport(analysisResult, dualReport);

      expect(html).toContain('echarts');
      expect(html).toContain('cdn.jsdelivr.net');
    });

    test('应包含冲突来源分布图表', () => {
      const analysisResult = createMockAnalysisResult();
      const dualReport = createMockDualReport();

      const html = generateHtmlVisualReport(analysisResult, dualReport);

      expect(html).toContain('冲突来源分布');
      expect(html).toContain('剂量冲突');
      expect(html).toContain('配伍禁忌');
      expect(html).toContain('跨科冲突');
    });

    test('应包含严重程度分布图表', () => {
      const analysisResult = createMockAnalysisResult();
      const dualReport = createMockDualReport();

      const html = generateHtmlVisualReport(analysisResult, dualReport);

      expect(html).toContain('严重程度分布');
      expect(html).toContain('高危');
      expect(html).toContain('中危');
      expect(html).toContain('低危');
    });

    test('应包含科室分布信息', () => {
      const analysisResult = createMockAnalysisResult();
      const dualReport = createMockDualReport();

      const html = generateHtmlVisualReport(analysisResult, dualReport);

      expect(html).toContain('涉及科室分布');
      expect(html).toContain('心内科');
      expect(html).toContain('肾内科');
    });

    test('应包含患者详情', () => {
      const analysisResult = createMockAnalysisResult();
      const dualReport = createMockDualReport();

      const html = generateHtmlVisualReport(analysisResult, dualReport);

      expect(html).toContain('患者详情');
      expect(html).toContain('张三');
      expect(html).toContain('李四');
    });

    test('应包含医嘱独白内容', () => {
      const analysisResult = createMockAnalysisResult();
      const dualReport = createMockDualReport();

      const html = generateHtmlVisualReport(analysisResult, dualReport);

      expect(html).toContain('医嘱自白');
      expect(html).toContain('💭');
    });

    test('应包含可点击展开的交互设计', () => {
      const analysisResult = createMockAnalysisResult();
      const dualReport = createMockDualReport();

      const html = generateHtmlVisualReport(analysisResult, dualReport);

      expect(html).toContain('togglePatientDetails');
      expect(html).toContain('expanded');
    });

    test('应包含统计概览', () => {
      const analysisResult = createMockAnalysisResult();
      const dualReport = createMockDualReport();

      const html = generateHtmlVisualReport(analysisResult, dualReport);

      expect(html).toContain('患者总数');
      expect(html).toContain('2'); // totalPatients
      expect(html).toContain('有冲突患者');
      expect(html).toContain('冲突总数');
      expect(html).toContain('3'); // totalConflicts
    });

    test('应使用配置中的标题', () => {
      const analysisResult = createMockAnalysisResult();
      const dualReport = createMockDualReport();
      const customTitle = '自定义报告标题';

      const html = generateHtmlVisualReport(analysisResult, dualReport, {
        title: customTitle,
      });

      expect(html).toContain(customTitle);
    });

    test('空冲突患者应不显示在详情中', () => {
      const analysisResult = createMockAnalysisResult();
      // 添加一个没有冲突的患者
      analysisResult.patientResults.push({
        patientId: 'P003',
        patientName: '王五',
        conflicts: [],
        highSeverityCount: 0,
        mediumSeverityCount: 0,
        lowSeverityCount: 0,
        totalConflicts: 0,
        averageScore: 0,
        maxScore: 0,
      });

      const dualReport = createMockDualReport();

      const html = generateHtmlVisualReport(analysisResult, dualReport);

      // 王五不应该在患者详情中出现
      expect(html).not.toContain('王五');
    });
  });
});
