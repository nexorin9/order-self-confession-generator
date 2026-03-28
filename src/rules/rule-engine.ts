/**
 * 规则引擎统一入口
 *
 * 集成三大规则引擎：
 * 1. 剂量冲突检测 (dosage-rules)
 * 2. 配伍禁忌检测 (compatibility-rules)
 * 3. 跨科冲突检测 (cross-dept-rules)
 */

import { Order } from '../types/order.js';
import {
  DosageConflict,
  checkOrderDosageRules,
  getConflictStatistics as getDosageStats,
} from './dosage-rules.js';
import {
  CompatibilityConflict,
  checkOrderCompatibilityRules,
  getCompatibilityConflictStatistics,
} from './compatibility-rules.js';
import {
  CrossDeptConflict,
  checkOrderCrossDeptRules,
  getCrossDeptConflictStatistics,
} from './cross-dept-rules.js';

// ============== 统一类型定义 ==============

/** 冲突来源 */
export type ConflictSource = '剂量' | '配伍' | '跨科';

/** 冲突严重程度 */
export type ConflictSeverity = '高危' | '中危' | '低危';

/** 冲突类型（统一） */
export type UnifiedConflictType =
  | '单药品超限'
  | '同类药品累积'
  | '单位混淆'
  | '单位不一致'
  | '药物相互作用'
  | '输液体外配伍'
  | '中药注射剂配伍'
  | '同类药物协同增强'
  | '跨科开药冲突'
  | '跨科重复用药'
  | '跨科疗程冲突'
  | '科室用药重叠';

/** 统一冲突详情 */
export interface UnifiedConflictDetail {
  /** 冲突ID */
  id: string;
  /** 冲突来源 */
  source: ConflictSource;
  /** 冲突类型 */
  type: UnifiedConflictType;
  /** 严重程度 */
  severity: ConflictSeverity;
  /** 冲突描述 */
  description: string;
  /** 涉及药品 */
  drugs: string[];
  /** 涉及科室（跨科冲突有值） */
  departments: string[];
  /** 涉及医嘱项 */
  orderItems: Order[];
  /** 原始冲突对象 */
  originalConflict: DosageConflict | CompatibilityConflict | CrossDeptConflict;
  /** 冲突评分 (0-100) */
  score: number;
  /** 建议 */
  suggestion: string;
}

/** 单个患者的冲突结果 */
export interface PatientConflictResult {
  /** 患者ID */
  patientId: string;
  /** 患者姓名 */
  patientName: string;
  /** 所有冲突列表 */
  conflicts: UnifiedConflictDetail[];
  /** 高危冲突数量 */
  highSeverityCount: number;
  /** 中危冲突数量 */
  mediumSeverityCount: number;
  /** 低危冲突数量 */
  lowSeverityCount: number;
  /** 冲突总数 */
  totalConflicts: number;
  /** 平均冲突评分 */
  averageScore: number;
  /** 最高评分 */
  maxScore: number;
}

/** 整体冲突统计 */
export interface ConflictStatistics {
  /** 总患者数 */
  totalPatients: number;
  /** 有冲突的患者数 */
  patientsWithConflicts: number;
  /** 总冲突数 */
  totalConflicts: number;
  /** 按来源统计 */
  bySource: Record<ConflictSource, number>;
  /** 按类型统计 */
  byType: Record<UnifiedConflictType, number>;
  /** 按严重程度统计 */
  bySeverity: Record<ConflictSeverity, number>;
  /** 按科室统计（跨科冲突） */
  byDepartment: Record<string, number>;
  /** 高危患者数 */
  highRiskPatients: number;
}

/** 完整分析结果 */
export interface ConflictAnalysisResult {
  /** 每位患者的冲突结果 */
  patientResults: PatientConflictResult[];
  /** 整体统计 */
  statistics: ConflictStatistics;
  /** 高危患者列表 */
  highRiskPatients: PatientConflictResult[];
  /** 分析时间 */
  analysisTime: number;
}

// ============== 辅助函数 ==============

const severityOrder: Record<ConflictSeverity, number> = { '高危': 0, '中危': 1, '低危': 2 };

/**
 * 生成唯一冲突ID
 */
function generateConflictId(): string {
  return `conflict_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
}

/**
 * 将剂量冲突转换为统一格式
 */
function convertDosageConflict(
  conflict: DosageConflict,
  patientOrder: Order
): UnifiedConflictDetail {
  return {
    id: generateConflictId(),
    source: '剂量',
    type: conflict.type as UnifiedConflictType,
    severity: conflict.severity,
    description: conflict.description,
    drugs: conflict.drugs,
    departments: [],
    orderItems: [patientOrder],
    originalConflict: conflict,
    score: conflict.score,
    suggestion: conflict.suggestion,
  };
}

/**
 * 将配伍冲突转换为统一格式
 */
function convertCompatibilityConflict(
  conflict: CompatibilityConflict,
  patientOrder: Order
): UnifiedConflictDetail {
  return {
    id: generateConflictId(),
    source: '配伍',
    type: conflict.type as UnifiedConflictType,
    severity: conflict.severity,
    description: conflict.description,
    drugs: conflict.drugs,
    departments: [],
    orderItems: [patientOrder],
    originalConflict: conflict,
    score: conflict.score,
    suggestion: conflict.suggestion,
  };
}

/**
 * 将跨科冲突转换为统一格式
 */
function convertCrossDeptConflict(
  conflict: CrossDeptConflict,
  patientOrder: Order
): UnifiedConflictDetail {
  return {
    id: generateConflictId(),
    source: '跨科',
    type: conflict.type as UnifiedConflictType,
    severity: conflict.severity,
    description: conflict.description,
    drugs: conflict.drugs,
    departments: conflict.departments,
    orderItems: [patientOrder],
    originalConflict: conflict,
    score: conflict.score,
    suggestion: conflict.suggestion,
  };
}

/**
 * 统一冲突排序：先按严重程度，再按评分
 */
function sortConflicts(conflicts: UnifiedConflictDetail[]): UnifiedConflictDetail[] {
  return conflicts.sort((a, b) => {
    // 先按严重程度
    if (severityOrder[a.severity] !== severityOrder[b.severity]) {
      return severityOrder[a.severity] - severityOrder[b.severity];
    }
    // 再按评分
    return b.score - a.score;
  });
}

/**
 * 计算影响范围评分
 * 基于涉及药品数量和科室数量
 */
function calculateImpactScore(conflict: UnifiedConflictDetail): number {
  const drugWeight = conflict.drugs.length * 5;
  const deptWeight = conflict.departments.length * 10;
  const severityWeight = severityOrder[conflict.severity] === 0 ? 20 : severityOrder[conflict.severity] === 1 ? 10 : 0;
  return drugWeight + deptWeight + severityWeight;
}

/**
 * 综合评分：原始评分 + 影响范围评分
 */
function calculateFinalScore(conflict: UnifiedConflictDetail): number {
  const impactBonus = calculateImpactScore(conflict);
  return Math.min(100, conflict.score + impactBonus);
}

// ============== 核心分析函数 ==============

/**
 * 分析单个患者的医嘱冲突
 */
export function analyzePatientConflicts(order: Order): PatientConflictResult {
  // 并行运行三大规则引擎
  const [dosageConflicts, compatibilityConflicts, crossDeptConflicts] = [
    checkOrderDosageRules(order),
    checkOrderCompatibilityRules(order),
    checkOrderCrossDeptRules(order),
  ];

  // 转换为统一格式
  const unifiedConflicts: UnifiedConflictDetail[] = [
    ...dosageConflicts.map((c) => convertDosageConflict(c, order)),
    ...compatibilityConflicts.map((c) => convertCompatibilityConflict(c, order)),
    ...crossDeptConflicts.map((c) => convertCrossDeptConflict(c, order)),
  ];

  // 先计算最终评分
  for (const conflict of unifiedConflicts) {
    conflict.score = calculateFinalScore(conflict);
  }

  // 排序
  const sortedConflicts = sortConflicts(unifiedConflicts);

  // 统计各严重程度数量
  const highSeverityCount = sortedConflicts.filter((c) => c.severity === '高危').length;
  const mediumSeverityCount = sortedConflicts.filter((c) => c.severity === '中危').length;
  const lowSeverityCount = sortedConflicts.filter((c) => c.severity === '低危').length;

  // 计算平均评分和最高评分
  const totalScore =
    sortedConflicts.length > 0
      ? sortedConflicts.reduce((sum, c) => sum + c.score, 0) / sortedConflicts.length
      : 0;
  const maxScore =
    sortedConflicts.length > 0 ? Math.max(...sortedConflicts.map((c) => c.score)) : 0;

  return {
    patientId: order.patientId,
    patientName: order.patientName,
    conflicts: sortedConflicts,
    highSeverityCount,
    mediumSeverityCount,
    lowSeverityCount,
    totalConflicts: sortedConflicts.length,
    averageScore: Math.round(totalScore),
    maxScore,
  };
}

/**
 * 分析多个患者的医嘱冲突
 */
export function analyzeAllOrdersConflicts(orders: Order[]): ConflictAnalysisResult {
  const startTime = Date.now();

  // 分析每个患者
  const patientResults = orders.map((order) => analyzePatientConflicts(order));

  // 过滤有冲突的患者
  const patientsWithConflicts = patientResults.filter((r) => r.totalConflicts > 0);

  // 整体统计
  const statistics = calculateStatistics(patientResults);

  // 高危患者（有任何高危冲突）
  const highRiskPatients = patientsWithConflicts.filter((r) => r.highSeverityCount > 0);

  const analysisTime = Date.now() - startTime;

  return {
    patientResults,
    statistics,
    highRiskPatients,
    analysisTime,
  };
}

/**
 * 计算整体统计信息
 */
function calculateStatistics(patientResults: PatientConflictResult[]): ConflictStatistics {
  const patientsWithConflicts = patientResults.filter((r) => r.totalConflicts > 0);

  // 按来源统计
  const bySource: Record<ConflictSource, number> = {
    '剂量': 0,
    '配伍': 0,
    '跨科': 0,
  };

  // 按类型统计
  const byType: Record<UnifiedConflictType, number> = {} as Record<UnifiedConflictType, number>;

  // 按严重程度统计
  const bySeverity: Record<ConflictSeverity, number> = {
    '高危': 0,
    '中危': 0,
    '低危': 0,
  };

  // 按科室统计
  const byDepartment: Record<string, number> = {};

  let totalConflicts = 0;
  let highRiskPatients = 0;

  for (const result of patientResults) {
    if (result.totalConflicts > 0) {
      highRiskPatients++;
    }

    for (const conflict of result.conflicts) {
      totalConflicts++;
      bySource[conflict.source]++;
      byType[conflict.type] = (byType[conflict.type] || 0) + 1;
      bySeverity[conflict.severity]++;

      // 跨科冲突按科室统计
      if (conflict.departments.length > 0) {
        for (const dept of conflict.departments) {
          byDepartment[dept] = (byDepartment[dept] || 0) + 1;
        }
      }
    }
  }

  return {
    totalPatients: patientResults.length,
    patientsWithConflicts: patientsWithConflicts.length,
    totalConflicts,
    bySource,
    byType,
    bySeverity,
    byDepartment,
    highRiskPatients,
  };
}

/**
 * 获取冲突类型描述
 */
export function getConflictTypeDescription(type: UnifiedConflictType): string {
  const descriptions: Record<UnifiedConflictType, string> = {
    '单药品超限': '单次或累计剂量超过药品说明书最大剂量',
    '同类药品累积': '同类药品使用种类超过推荐数量',
    '单位混淆': '剂量单位使用错误（如mg/g混淆）',
    '单位不一致': '同一药品使用不同剂量单位',
    '药物相互作用': '两药或多药之间存在已知的药理学相互作用',
    '输液体外配伍': '静脉输注药物之间存在体外配伍禁忌',
    '中药注射剂配伍': '中药注射剂与某些药物存在配伍禁忌',
    '同类药物协同增强': '同类药物联用导致作用增强',
    '跨科开药冲突': '不同科室开具的药物存在治疗冲突',
    '跨科重复用药': '不同科室开具了同类药物',
    '跨科疗程冲突': '同一药品多科使用导致疗程重叠',
    '科室用药重叠': '多科室使用了作用相似的药物',
  };
  return descriptions[type] || '未知冲突类型';
}

/**
 * 获取严重程度颜色（用于报告）
 */
export function getSeverityColor(severity: ConflictSeverity): string {
  const colors: Record<ConflictSeverity, string> = {
    '高危': '#dc2626',
    '中危': '#f59e0b',
    '低危': '#3b82f6',
  };
  return colors[severity];
}

/**
 * 获取来源图标
 */
export function getSourceIcon(source: ConflictSource): string {
  const icons: Record<ConflictSource, string> = {
    '剂量': '💊',
    '配伍': '⚠️',
    '跨科': '🏥',
  };
  return icons[source];
}

// ============== 导出各规则引擎的统计函数 ==============

export {
  getDosageStats,
  getCompatibilityConflictStatistics,
  getCrossDeptConflictStatistics,
};