/**
 * 跨科冲突检测规则引擎
 *
 * 实现三大检测：
 * 1. 跨科开药冲突检测（如心内科和肾内科同时开影响肾功能的药）
 * 2. 跨科重复用药检测（不同科室开了同类药）
 * 3. 跨科用药疗程冲突检测（药品在多科使用导致过量）
 */

import { Order, OrderItem } from '../types/order.js';
import { CrossDeptRules, crossDeptRules } from '../data/cross-dept-rules.js';

// 跨科冲突类型
export type CrossDeptConflictType =
  | '跨科开药冲突'
  | '跨科重复用药'
  | '跨科疗程冲突'
  | '科室用药重叠';

// 冲突严重程度
export type ConflictSeverity = '高危' | '中危' | '低危';

// 跨科冲突详情
export interface CrossDeptConflict {
  /** 冲突类型 */
  type: CrossDeptConflictType;
  /** 严重程度 */
  severity: ConflictSeverity;
  /** 冲突描述 */
  description: string;
  /** 涉及科室 */
  departments: string[];
  /** 涉及药品 */
  drugs: string[];
  /** 涉及医嘱项 */
  orderItems: OrderItem[];
  /** 作用机制 */
  mechanism?: string;
  /** 建议 */
  suggestion: string;
  /** 冲突评分 (0-100) */
  score: number;
}

// 加载跨科冲突规则数据
let crossDeptRulesData: CrossDeptRules | null = null;

export function loadCrossDeptRulesSync(): CrossDeptRules {
  if (crossDeptRulesData) {
    return crossDeptRulesData;
  }
  crossDeptRulesData = crossDeptRules;
  return crossDeptRulesData;
}

/**
 * 获取医嘱项的科室信息
 */
function getOrderDepartments(order: Order): Map<string, OrderItem[]> {
  const deptMap = new Map<string, OrderItem[]>();
  for (const item of order.orders) {
    if (!deptMap.has(item.department)) {
      deptMap.set(item.department, []);
    }
    deptMap.get(item.department)!.push(item);
  }
  return deptMap;
}

/**
 * 检测同一药品在不同科室的使用
 */
function getDrugDepartments(order: Order): Map<string, { department: string; items: OrderItem[] }[]> {
  const drugDeptMap = new Map<string, { department: string; items: OrderItem[] }[]>();

  for (const item of order.orders) {
    if (!drugDeptMap.has(item.drugName)) {
      drugDeptMap.set(item.drugName, []);
    }
    const existing = drugDeptMap.get(item.drugName)!;
    const existingDept = existing.find((d) => d.department === item.department);
    if (existingDept) {
      existingDept.items.push(item);
    } else {
      existing.push({ department: item.department, items: [item] });
    }
  }

  return drugDeptMap;
}

/**
 * 计算两个日期的重叠天数
 */
function calculateOverlapDays(
  start1: string,
  end1: string | undefined,
  start2: string,
  end2: string | undefined
): number {
  const startDate1 = new Date(start1);
  const endDate1 = end1 ? new Date(end1) : new Date('2099-12-31');
  const startDate2 = new Date(start2);
  const endDate2 = end2 ? new Date(end2) : new Date('2099-12-31');

  // 计算重叠区间
  const overlapStart = Math.max(startDate1.getTime(), startDate2.getTime());
  const overlapEnd = Math.min(endDate1.getTime(), endDate2.getTime());

  if (overlapStart > overlapEnd) {
    return 0;
  }

  const overlapMs = overlapEnd - overlapStart;
  return Math.ceil(overlapMs / (1000 * 60 * 60 * 24)) + 1;
}

/**
 * 检测跨科开药冲突
 * 如：心内科和肾内科同时开影响肾功能的药
 */
function detectCrossDeptMedicationConflict(
  order: Order,
  rules: CrossDeptRules
): CrossDeptConflict[] {
  const conflicts: CrossDeptConflict[] = [];
  const deptMap = getOrderDepartments(order);
  const departments = Array.from(deptMap.keys());

  // 心内科+肾内科的特殊冲突
  if (departments.includes('心内科') && departments.includes('肾内科')) {
    const cardioItems = deptMap.get('心内科') || [];
    const cardioDrugs = cardioItems.map((i) => i.drugName);

    // 检查心内科药品中是否有影响肾功能的
    const nephrotoxicInCardio = cardioDrugs.some((drug) => {
      return drug.includes('地高辛') || drug.includes('利尿剂') || drug.includes('ACEI') || drug.includes('ARB');
    });

    if (nephrotoxicInCardio) {
      const conflict = rules.跨科开药冲突.心内科_肾内科_影响肾功能的药;
      const involvedItems = cardioItems.filter((item) =>
        item.drugName.includes('地高辛') || item.drugName.includes('利尿剂')
      );

      if (involvedItems.length > 0) {
        conflicts.push({
          type: '跨科开药冲突',
          severity: '中危',
          description: `心内科与肾内科同时开具可能影响肾功能的药物`,
          departments: ['心内科', '肾内科'],
          drugs: involvedItems.map((i) => i.drugName),
          orderItems: involvedItems,
          mechanism: conflict.mechanism,
          suggestion: conflict.suggestion,
          score: 60,
        });
      }
    }
  }

  // 心内科+消化内科的抗凝药冲突
  if (departments.includes('心内科') && departments.includes('消化内科')) {
    const cardioItems = deptMap.get('心内科') || [];
    const giItems = deptMap.get('消化内科') || [];
    const cardioDrugs = cardioItems.map((i) => i.drugName);
    const giDrugs = giItems.map((i) => i.drugName);

    // 检查是否有抗凝/抗血小板药重叠
    const hasAnticoagulantInCardio = cardioDrugs.some(
      (drug) =>
        drug.includes('阿司匹林') ||
        drug.includes('氯吡格雷') ||
        drug.includes('华法林')
    );
    const hasAnticoagulantInGI = giDrugs.some(
      (drug) =>
        drug.includes('阿司匹林') ||
        drug.includes('氯吡格雷') ||
        drug.includes('华法林')
    );

    if (hasAnticoagulantInCardio && hasAnticoagulantInGI) {
      const involvedItems = [
        ...cardioItems.filter((item) =>
          item.drugName.includes('阿司匹林') ||
          item.drugName.includes('氯吡格雷') ||
          item.drugName.includes('华法林')
        ),
        ...giItems.filter((item) =>
          item.drugName.includes('阿司匹林') ||
          item.drugName.includes('氯吡格雷') ||
          item.drugName.includes('华法林')
        ),
      ];

      if (involvedItems.length > 1) {
        conflicts.push({
          type: '跨科开药冲突',
          severity: '高危',
          description: `心内科与消化内科同时开具抗凝/抗血小板药物，出血风险增加`,
          departments: ['心内科', '消化内科'],
          drugs: involvedItems.map((i) => i.drugName),
          orderItems: involvedItems,
          mechanism: '多科同时开具抗凝/抗血小板药物增加消化道出血风险',
          suggestion: '请确认各科用药必要性，必要时进行多科会诊决定用药方案',
          score: 80,
        });
      }
    }
  }

  // 内分泌科+心内科的降糖药与降压药相互作用
  if (departments.includes('内分泌科') && departments.includes('心内科')) {
    const endoItems = deptMap.get('内分泌科') || [];
    const cardioItems = deptMap.get('心内科') || [];
    const endoDrugs = endoItems.map((i) => i.drugName);
    const cardioDrugs = cardioItems.map((i) => i.drugName);

    const hasMetformin = endoDrugs.some((d) => d.includes('二甲双胍'));
    const hasBetaBlocker = cardioDrugs.some((d) => d.includes('美托洛尔') || d.includes('β受体'));

    if (hasMetformin && hasBetaBlocker) {
      const conflictItems = [
        ...endoItems.filter((i) => i.drugName.includes('二甲双胍')),
        ...cardioItems.filter((i) => i.drugName.includes('美托洛尔') || i.drugName.includes('β受体')),
      ];

      conflicts.push({
        type: '跨科开药冲突',
        severity: '低危',
        description: `内分泌科开具二甲双胍与心内科开具β受体阻滞剂，可能掩盖低血糖症状`,
        departments: ['内分泌科', '心内科'],
        drugs: conflictItems.map((i) => i.drugName),
        orderItems: conflictItems,
        mechanism: 'β受体阻滞剂可掩盖心悸、颤抖等低血糖先兆症状',
        suggestion: '请关注患者血糖监测，糖尿病患者使用β受体阻滞剂需谨慎',
        score: 35,
      });
    }
  }

  // ICU与其他科室的静脉药物冲突
  if (departments.includes('ICU')) {
    const icuItems = deptMap.get('ICU') || [];
    const icuDrugs = icuItems.map((i) => i.drugName);

    for (const [dept, items] of deptMap.entries()) {
      if (dept === 'ICU') continue;

      // 检查ICU的血管活性药是否与其他科室的药物有冲突
      const hasVasopressors = icuDrugs.some(
        (d) => d.includes('去甲肾上腺素') || d.includes('多巴胺') || d.includes('肾上腺素')
      );

      if (hasVasopressors) {
        const deptDrugs = items.map((i) => i.drugName);

        // 检查是否有糖皮质激素（可能影响血压）
        const hasSteroid = deptDrugs.some(
          (d) => d.includes('地塞米松') || d.includes('甲泼尼龙') || d.includes('氢化可的松')
        );

        if (hasSteroid) {
          const conflictItems = [
            ...icuItems.filter((i) =>
              i.drugName.includes('去甲肾上腺素') ||
              i.drugName.includes('多巴胺') ||
              i.drugName.includes('肾上腺素')
            ),
            ...items.filter((i) =>
              i.drugName.includes('地塞米松') ||
              i.drugName.includes('甲泼尼龙') ||
              i.drugName.includes('氢化可的松')
            ),
          ];

          conflicts.push({
            type: '跨科开药冲突',
            severity: '高危',
            description: `ICU使用血管活性药与其他科室使用糖皮质激素可能存在血压管理冲突`,
            departments: ['ICU', dept],
            drugs: conflictItems.map((i) => i.drugName),
            orderItems: conflictItems,
            mechanism: '糖皮质激素可能影响血压调控，与血管活性药作用相互影响',
            suggestion: '请ICU与相关科室协调血压管理方案',
            score: 75,
          });
        }
      }
    }
  }

  return conflicts;
}

/**
 * 检测跨科重复用药
 * 不同科室开了同类药
 */
function detectCrossDeptDuplicateMedication(
  order: Order,
  rules: CrossDeptRules
): CrossDeptConflict[] {
  const conflicts: CrossDeptConflict[] = [];
  const drugDeptMap = getDrugDepartments(order);

  const categoryRules = rules.跨科重复用药.同类药物_不同科室;

  // 检查每个药品类别
  for (const [_categoryName, categoryDrugs] of Object.entries(categoryRules.categories)) {
    // 找出使用该类别药物的记录
    const drugsInCategory: { drugName: string; departments: string[]; items: OrderItem[] }[] = [];

    for (const drug of categoryDrugs) {
      const deptInfo = drugDeptMap.get(drug);
      if (deptInfo && deptInfo.length > 1) {
        // 同一药品被多个科室使用
        const departments = deptInfo.map((d) => d.department);
        const items = deptInfo.flatMap((d) => d.items);
        drugsInCategory.push({ drugName: drug, departments, items });
      }
    }

    // 检查是否有同类药被不同科室使用
    if (drugsInCategory.length > 0) {
      for (const drugInfo of drugsInCategory) {
        if (drugInfo.departments.length > 1) {
          // 同一药品被多个科室使用
          conflicts.push({
            type: '跨科重复用药',
            severity: '中危',
            description: `「${drugInfo.drugName}」被${drugInfo.departments.join('、')}等科室同时开具，可能存在重复用药`,
            departments: drugInfo.departments,
            drugs: [drugInfo.drugName],
            orderItems: drugInfo.items,
            mechanism: categoryRules.rule,
            suggestion: categoryRules.suggestion,
            score: 55,
          });
        }
      }
    }
  }

  // 检查不同药品属于同类药物被不同科室使用
  const usedCategories = new Map<string, { drug: string; department: string; items: OrderItem[] }[]>();

  for (const [categoryName, categoryDrugs] of Object.entries(categoryRules.categories)) {
    for (const drug of categoryDrugs) {
      const deptInfo = drugDeptMap.get(drug);
      if (deptInfo) {
        for (const info of deptInfo) {
          if (!usedCategories.has(categoryName)) {
            usedCategories.set(categoryName, []);
          }
          usedCategories.get(categoryName)!.push({
            drug,
            department: info.department,
            items: info.items,
          });
        }
      }
    }
  }

  // 检查同类药被不同科室使用
  for (const [categoryName, drugInfos] of usedCategories.entries()) {
    const deptCount = new Set(drugInfos.map((d) => d.department)).size;
    if (deptCount > 1 && drugInfos.length > 1) {
      const departments = [...new Set(drugInfos.map((d) => d.department))];
      const items = drugInfos.flatMap((d) => d.items);

      // 检查是否有明显的重复用药
      const highRiskCategories = ['降压药_ACEI', '降压药_ARB', '他汀类', '口服降糖药'];

      conflicts.push({
        type: '跨科重复用药',
        severity: highRiskCategories.includes(categoryName) ? '高危' : '中危',
        description: `同类药物「${categoryName}」被${departments.join('、')}等科室开具：${drugInfos.map((d) => d.drug).join('、')}`,
        departments,
        drugs: drugInfos.map((d) => d.drug),
        orderItems: items,
        mechanism: categoryRules.rule,
        suggestion: categoryRules.suggestion,
        score: highRiskCategories.includes(categoryName) ? 70 : 50,
      });
    }
  }

  return conflicts;
}

/**
 * 检测跨科用药疗程冲突
 * 同一药品被多个科室开具且疗程重叠
 */
function detectCrossDeptDurationConflict(
  order: Order,
  rules: CrossDeptRules
): CrossDeptConflict[] {
  const conflicts: CrossDeptConflict[] = [];
  const drugDeptMap = getDrugDepartments(order);

  // 检查同一药品被多科室使用的情况
  for (const [drugName, deptInfos] of drugDeptMap.entries()) {
    if (deptInfos.length < 2) continue;

    // 计算疗程重叠
    for (let i = 0; i < deptInfos.length; i++) {
      for (let j = i + 1; j < deptInfos.length; j++) {
        const info1 = deptInfos[i];
        const info2 = deptInfos[j];

        // 计算重叠天数
        for (const item1 of info1.items) {
          for (const item2 of info2.items) {
            const overlapDays = calculateOverlapDays(
              item1.startTime,
              item1.endTime,
              item2.startTime,
              item2.endTime
            );

            if (overlapDays > 0) {
              const rule = rules.跨科疗程冲突.同药多科使用;

              conflicts.push({
                type: '跨科疗程冲突',
                severity: '中危',
                description: `「${drugName}」被${info1.department}和${info2.department}同时开具，疗程重叠${overlapDays}天`,
                departments: [info1.department, info2.department],
                drugs: [drugName],
                orderItems: [item1, item2],
                mechanism: rule.rule,
                suggestion: rule.suggestion,
                score: 50,
              });
            }
          }
        }
      }
    }
  }

  // NSAIDs多科使用风险
  const nsaidRule = rules.跨科疗程冲突.NSAIDs多科使用;
  if (nsaidRule && nsaidRule.drugs) {
    for (const nsaid of nsaidRule.drugs) {
      const deptInfos = drugDeptMap.get(nsaid);
      if (deptInfos && deptInfos.length > 1) {
        const departments = deptInfos.map((d) => d.department);
        const allItems = deptInfos.flatMap((d) => d.items);

        // 计算最大重叠天数
        let maxOverlap = 0;
        for (let i = 0; i < deptInfos.length; i++) {
          for (let j = i + 1; j < deptInfos.length; j++) {
            for (const item1 of deptInfos[i].items) {
              for (const item2 of deptInfos[j].items) {
                const overlap = calculateOverlapDays(
                  item1.startTime,
                  item1.endTime,
                  item2.startTime,
                  item2.endTime
                );
                maxOverlap = Math.max(maxOverlap, overlap);
              }
            }
          }
        }

        if (maxOverlap > (nsaidRule.maxDaysWithOverlap || 0)) {
          conflicts.push({
            type: '跨科疗程冲突',
            severity: '高危',
            description: `NSAIDs「${nsaid}」被${departments.join('、')}等科室开具，重叠使用${maxOverlap}天`,
            departments,
            drugs: [nsaid],
            orderItems: allItems,
            mechanism: nsaidRule.description,
            suggestion: nsaidRule.suggestion,
            score: 75,
          });
        }
      }
    }
  }

  // 阿片类多科使用风险
  const opioidRule = rules.跨科疗程冲突.阿片类多科使用;
  if (opioidRule && opioidRule.drugs) {
    for (const opioid of opioidRule.drugs) {
      const deptInfos = drugDeptMap.get(opioid);
      if (deptInfos && deptInfos.length > 1) {
        const departments = deptInfos.map((d) => d.department);
        const allItems = deptInfos.flatMap((d) => d.items);

        conflicts.push({
          type: '跨科疗程冲突',
          severity: '高危',
          description: `阿片类药物「${opioid}」被${departments.join('、')}等多科室开具，存在安全风险`,
          departments,
          drugs: [opioid],
          orderItems: allItems,
          mechanism: opioidRule.description,
          suggestion: opioidRule.suggestion,
          score: 90,
        });
      }
    }
  }

  return conflicts;
}

/**
 * 对患者医嘱进行跨科冲突检测
 */
export function checkOrderCrossDeptRules(
  order: Order,
  rules?: CrossDeptRules
): CrossDeptConflict[] {
  const allConflicts: CrossDeptConflict[] = [];
  const effectiveRules = rules || loadCrossDeptRulesSync();

  // 检测跨科开药冲突
  const medicationConflicts = detectCrossDeptMedicationConflict(order, effectiveRules);
  allConflicts.push(...medicationConflicts);

  // 检测跨科重复用药
  const duplicateConflicts = detectCrossDeptDuplicateMedication(order, effectiveRules);
  allConflicts.push(...duplicateConflicts);

  // 检测跨科疗程冲突
  const durationConflicts = detectCrossDeptDurationConflict(order, effectiveRules);
  allConflicts.push(...durationConflicts);

  // 按严重程度和评分排序
  const severityOrder: Record<ConflictSeverity, number> = { '高危': 0, '中危': 1, '低危': 2 };
  allConflicts.sort((a, b) => {
    if (severityOrder[a.severity] !== severityOrder[b.severity]) {
      return severityOrder[a.severity] - severityOrder[b.severity];
    }
    return b.score - a.score;
  });

  return allConflicts;
}

/**
 * 对多个患者医嘱进行跨科冲突检测
 */
export function checkAllOrdersCrossDeptRules(
  orders: Order[],
  rules?: CrossDeptRules
): Map<string, CrossDeptConflict[]> {
  const results = new Map<string, CrossDeptConflict[]>();

  for (const order of orders) {
    const conflicts = checkOrderCrossDeptRules(order, rules);
    if (conflicts.length > 0) {
      results.set(order.patientId, conflicts);
    }
  }

  return results;
}

/**
 * 获取跨科冲突统计信息
 */
export function getCrossDeptConflictStatistics(
  conflictsMap: Map<string, CrossDeptConflict[]>
): {
  totalPatients: number;
  totalConflicts: number;
  byType: Record<string, number>;
  bySeverity: Record<string, number>;
  byDepartment: Record<string, number>;
} {
  let totalConflicts = 0;
  const byType: Record<string, number> = {};
  const bySeverity: Record<string, number> = { '高危': 0, '中危': 0, '低危': 0 };
  const byDepartment: Record<string, number> = {};

  for (const conflicts of conflictsMap.values()) {
    totalConflicts += conflicts.length;
    for (const conflict of conflicts) {
      byType[conflict.type] = (byType[conflict.type] || 0) + 1;
      bySeverity[conflict.severity]++;
      for (const dept of conflict.departments) {
        byDepartment[dept] = (byDepartment[dept] || 0) + 1;
      }
    }
  }

  return {
    totalPatients: conflictsMap.size,
    totalConflicts,
    byType,
    bySeverity,
    byDepartment,
  };
}
