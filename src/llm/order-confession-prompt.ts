/**
 * 医嘱独白 Prompt 模板
 *
 * 定义各种场景下的 Prompt 模板，用于生成医嘱第一人称内心独白
 */

import { UnifiedConflictDetail, PatientConflictResult } from '../rules/rule-engine.js';

// ============== Prompt 模板类型 ==============

/** Prompt 模板类型 */
export type PromptTemplateType =
  | 'single_confession' // 单条冲突独白
  | 'multi_confession' // 多条冲突综合独白
  | 'comprehensive_confession' // 患者综合独白
  | 'review_perspective'; // 审方视角

// ============== 模板定义 ==============

/**
 * 单条冲突独白模板
 */
export function buildSingleConfessionTemplate(
  conflict: UnifiedConflictDetail,
  patientName?: string
): string {
  const patientContext = patientName ? `患者姓名：${patientName}\n` : '';
  const severityEmoji = conflict.severity === '高危' ? '⚠️' : conflict.severity === '中危' ? '⚡' : 'ℹ️';

  return `${severityEmoji} 医嘱自白书 - 剂量/配伍/跨科冲突独白

【基本信息】
${patientContext}涉及药物：${conflict.drugs.join('、')}
冲突来源：${conflict.source}
冲突类型：${conflict.type}
严重程度：${conflict.severity}（评分：${conflict.score}）

【问题描述】
${conflict.description}

${conflict.suggestion ? `【初步建议】\n${conflict.suggestion}` : ''}

---

请以第一人称"我"的视角，为上述药物撰写一段 200-300 字的内心独白，表达：
1. 对这个${conflict.source}问题的担忧和疑虑
2. 希望医生关注的具体问题点
3. 温和而专业的表达方式

语气要求：
- 使用"我担心..."、"我想确认..."、"我建议..."等柔和表达
- 不要过于严厉或指责性的表述
- 以协助医生完善用药方案为出发点
- 符合中国医院药房/医保从业者的沟通习惯

【输出格式】
直接输出独白文本，不需要额外标注。`;
}

/**
 * 多条冲突综合独白模板
 */
export function buildMultiConflictTemplate(
  conflicts: UnifiedConflictDetail[],
  patientName?: string
): string {
  const patientContext = patientName ? `患者姓名：${patientName}\n` : '';
  const conflictCount = conflicts.length;
  const highCount = conflicts.filter((c) => c.severity === '高危').length;
  const mediumCount = conflicts.filter((c) => c.severity === '中危').length;
  const lowCount = conflicts.filter((c) => c.severity === '低危').length;

  let conflictsDetail = '';
  for (let i = 0; i < conflicts.length; i++) {
    const conflict = conflicts[i];
    const severityTag =
      conflict.severity === '高危' ? '[高危]' : conflict.severity === '中危' ? '[中危]' : '[低危]';
    conflictsDetail += `\n${i + 1}. ${severityTag} ${conflict.drugs.join('、')}（${conflict.source}）
   类型：${conflict.type}
   描述：${conflict.description}`;
    if (conflict.suggestion) {
      conflictsDetail += `\n   建议：${conflict.suggestion}`;
    }
  }

  return `📋 医嘱自白书 - 多冲突综合独白

【基本信息】
${patientContext}冲突总数：${conflictCount} 个
- 高危冲突：${highCount} 个
- 中危冲突：${mediumCount} 个
- 低危冲突：${lowCount} 个

【冲突详情】
${conflictsDetail}

---

请以第一人称"我"的视角，为这些药物撰写一段 300-400 字的综合内心独白：
1. 整合多个问题，表达综合性的担忧
2. 突出高危和中危问题的重要性
3. 提出整体性的用药安全建议
4. 区分主次，有条理地表达

语气要求：
- 使用"我担心..."、"我想确认..."、"我建议..."等柔和表达
- 避免过于严厉或指责性的表述
- 以协助医生完善用药方案为出发点
- 符合中国医院药房/医保从业者的沟通习惯
- 体现"协办"而非"裁判"的姿态

【输出格式】
直接输出独白文本，不需要额外标注。`;
}

/**
 * 患者综合独白模板
 */
export function buildComprehensiveTemplate(patientResult: PatientConflictResult): string {
  const patient = `${patientResult.patientName}（ID: ${patientResult.patientId}）`;
  const totalConflicts = patientResult.totalConflicts;

  let conflictsBySource = {
    '剂量': patientResult.conflicts.filter((c) => c.source === '剂量'),
    '配伍': patientResult.conflicts.filter((c) => c.source === '配伍'),
    '跨科': patientResult.conflicts.filter((c) => c.source === '跨科'),
  };

  let sourceDetail = '';
  for (const [source, conflicts] of Object.entries(conflictsBySource)) {
    if (conflicts.length > 0) {
      sourceDetail += `\n【${source}冲突】${conflicts.length} 个`;
      for (const conflict of conflicts.slice(0, 3)) {
        sourceDetail += `\n  - ${conflict.drugs.join('、')}：${conflict.description}`;
      }
      if (conflicts.length > 3) {
        sourceDetail += `\n  ... 还有 ${conflicts.length - 3} 个`;
      }
    }
  }

  return `🏥 医嘱自白书 - 患者用药方案综合审析

【患者信息】
${patient}

【冲突统计】
- 用药冲突总数：${totalConflicts} 个
- 高危冲突：${patientResult.highSeverityCount} 个
- 中危冲突：${patientResult.mediumSeverityCount} 个
- 低危冲突：${patientResult.lowSeverityCount} 个
- 综合评分：${patientResult.averageScore}（最高：${patientResult.maxScore}）

【冲突分布】${sourceDetail}

---

请以第一人称"我"的视角，为这位患者的整体用药方案撰写一段 400-500 字的全方位审析独白：
1. 对整体用药方案的综合性评估
2. 重点关注高危和中危冲突的相互影响
3. 从剂量、配伍、跨科三个维度分析整体风险
4. 提出建设性的审方建议
5. 体现药师/审方药师的"协办"角色

语气要求：
- 温和而专业，理性分析
- 使用"我关注到..."、"我建议..."、"请医生参考..."等表达
- 避免"你错了"、"这是危险的"等指责性表述
- 符合中国医院药房/医保审核的沟通习惯
- 体现"协助完善"而非"秋后算账"的姿态

【输出格式】
直接输出独白文本，不需要额外标注。`;
}

/**
 * 审方视角模板
 */
export function buildReviewPerspectiveTemplate(
  conflicts: UnifiedConflictDetail[],
  patientName?: string
): string {
  const patientContext = patientName ? `患者：${patientName}\n` : '';
  const conflictGroups = new Map<string, UnifiedConflictDetail[]>();

  for (const conflict of conflicts) {
    const key = conflict.source;
    if (!conflictGroups.has(key)) {
      conflictGroups.set(key, []);
    }
    conflictGroups.get(key)!.push(conflict);
  }

  let groupDetail = '';
  for (const [source, group] of conflictGroups) {
    groupDetail += `\n【${source}冲突】共 ${group.length} 个`;
    for (const conflict of group) {
      groupDetail += `\n  • ${conflict.drugs.join('、')}：${conflict.type}（${conflict.severity}）`;
      if (conflict.suggestion) {
        groupDetail += `\n    建议：${conflict.suggestion}`;
      }
    }
  }

  return `🔍 审方视角 - 医嘱审核意见

${patientContext}【审核结果】
共发现 ${conflicts.length} 个用药问题，分布如下：${groupDetail}

【审方建议】

请以审方药师的视角，撰写一段专业的审方意见：
1. 客观列出发现的问题
2. 说明问题的严重程度和潜在风险
3. 提供具体可操作的建议
4. 用专业但温和的语气表达

语气要求：
- 专业、客观、有据可查
- 使用"建议..."、"请参考..."、"请确认..."等表达
- 符合中国医院审方药师的沟通习惯
- 重点突出可操作性和临床实用性

【输出格式】
请按以下格式输出：
## 审方意见
（正文）

## 优先级处理
- 高优先级：...
- 中优先级：...
- 低优先级：...`;
}

// ============== 模板管理器 ==============

/**
 * Prompt 模板管理器
 */
export class PromptTemplateManager {
  /**
   * 获取指定类型的模板
   */
  static getTemplate(_type: PromptTemplateType): string {
    // 这些是通用模板的占位符，实际使用时通过函数调用生成
    return '';
  }

  /**
   * 自定义模板变量替换
   */
  static interpolate(
    template: string,
    variables: Record<string, string | number>
  ): string {
    let result = template;
    for (const [key, value] of Object.entries(variables)) {
      result = result.replace(new RegExp(`\\{\\{${key}\\}\\}`, 'g'), String(value));
    }
    return result;
  }
}

// ============== 导出快捷函数 ==============

export {
  buildSingleConfessionTemplate as singleConfession,
  buildMultiConflictTemplate as multiConflict,
  buildComprehensiveTemplate as comprehensive,
  buildReviewPerspectiveTemplate as reviewPerspective,
};
