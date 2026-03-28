/**
 * 剂量冲突检测规则引擎
 *
 * 实现三大检测：
 * 1. 单药品剂量超限检测（基于药品说明书最大剂量）
 * 2. 同类药品累积剂量检测（如多种降压药联用）
 * 3. 剂量单位混淆检测（如 mg vs g 输入错误）
 */

import { Order, OrderItem } from '../types/order.js';
import { DosageThresholds, dosageThresholds as thresholdsData } from '../data/dosage-thresholds.js';

// 剂量冲突类型
export type DosageConflictType =
  | '单药品超限'
  | '同类药品累积'
  | '单位混淆'
  | '单位不一致';

// 冲突严重程度
export type ConflictSeverity = '高危' | '中危' | '低危';

// 剂量冲突详情
export interface DosageConflict {
  /** 冲突类型 */
  type: DosageConflictType;
  /** 严重程度 */
  severity: ConflictSeverity;
  /** 冲突描述 */
  description: string;
  /** 涉及药品 */
  drugs: string[];
  /** 涉及医嘱项 */
  orderItems: OrderItem[];
  /** 建议 */
  suggestion: string;
  /** 冲突评分 (0-100) */
  score: number;
}

// 频次转换为每日次数
const FREQUENCY_TO_DAILY_TIMES: Record<string, number> = {
  qd: 1, // 每日一次
  qn: 1, // 每晚一次
  bid: 2, // 每日两次
  tid: 3, // 每日三次
  qid: 4, // 每日四次
  q12h: 2, // 每12小时一次
  q8h: 3, // 每8小时一次
  q6h: 4, // 每6小时一次
  q4h: 6, // 每4小时一次
  prn: 1, // 按需（按一次计算）
  q72h: 1 / 3, // 每72小时一次
};

// 加载剂量阈值数据
let dosageThresholds: DosageThresholds | null = null;

// 同步版本（用于测试）
export function loadDosageThresholdsSync(): DosageThresholds {
  if (dosageThresholds) {
    return dosageThresholds;
  }
  dosageThresholds = thresholdsData;
  return dosageThresholds;
}

/**
 * 计算每日总剂量
 * @param item 医嘱项
 * @returns 每日剂量
 */
export function calculateDailyDose(item: OrderItem): number {
  const timesPerDay = FREQUENCY_TO_DAILY_TIMES[item.frequency.toLowerCase()] || 1;
  return item.dosage * timesPerDay;
}

/**
 * 统一剂量单位到标准单位
 * @param dosage 剂量值
 * @param unit 单位
 * @returns 统一后的剂量（mg）
 */
export function normalizeToMg(dosage: number, unit: string): number {
  const normalizedUnit = unit.toLowerCase().trim();

  // mg 直接返回
  if (normalizedUnit === 'mg') {
    return dosage;
  }

  // g 转换为 mg
  if (normalizedUnit === 'g') {
    return dosage * 1000;
  }

  // μg/ug 转换为 mg
  if (normalizedUnit === 'μg' || normalizedUnit === 'ug') {
    return dosage * 0.001; // μg转mg
  }

  // L 转换为 ml
  if (normalizedUnit === 'l') {
    return dosage * 1000; // L转ml
  }

  // ml 直接返回（不进行单位转换，用于ml与ml的比较）
  if (normalizedUnit === 'ml') {
    return dosage;
  }

  // 其他单位不做转换
  return dosage;
}

/**
 * 检测剂量单位混淆
 * 常见错误：同一药品使用完全不同的单位
 */
function detectUnitConfusion(
  item: OrderItem,
  thresholds: DosageThresholds
): DosageConflict | null {
  const drugName = item.drugName;
  const dosage = item.dosage;
  const unit = item.unit.toLowerCase().trim();

  // 检查该药品是否有已知阈值
  const drugThreshold = thresholds.单药品剂量上限[drugName];
  if (!drugThreshold) {
    return null;
  }

  const expectedUnit = drugThreshold.unit.toLowerCase();

  // 单位完全匹配
  if (unit === expectedUnit) {
    return null;
  }

  // 检查是否是合理的大小单位差异（如 mg vs g）

  // 可能的单位混淆情况
  // 例如：输入了 g 但应该是 mg，或者 vice versa
  if (unit === 'g' && expectedUnit === 'mg') {
    // 如果剂量小于某个阈值，可能是把 mg 当作 g 输入了
    if (dosage < 10) {
      return {
        type: '单位混淆',
        severity: '高危',
        description: `药品「${drugName}」剂量单位可能混淆：输入为 ${dosage}g（${drugThreshold.maxDailyDose}mg/日上限），是否应为 ${dosage * 1000}mg？`,
        drugs: [drugName],
        orderItems: [item],
        suggestion: `请确认剂量单位。该药常规剂量为${drugThreshold.maxDailyDose}mg/日，您输入的${dosage}g可能超过安全剂量。`,
        score: 85,
      };
    }
  }

  if (unit === 'mg' && expectedUnit === 'g') {
    // 如果剂量很大，可能是把 g 当作 mg 输入了
    if (dosage > 100) {
      return {
        type: '单位混淆',
        severity: '高危',
        description: `药品「${drugName}」剂量单位可能混淆：输入为 ${dosage}mg，但该药通常以 g 为单位（最大${drugThreshold.maxDailyDose}g/日）`,
        drugs: [drugName],
        orderItems: [item],
        suggestion: `请确认剂量单位。`,
        score: 75,
      };
    }
  }

  return null;
}

/**
 * 检测单药品剂量超限
 */
function detectSingleDrugOverdose(
  item: OrderItem,
  thresholds: DosageThresholds
): DosageConflict | null {
  const drugName = item.drugName;

  // 查找该药品的剂量阈值
  const drugThreshold = thresholds.单药品剂量上限[drugName];
  if (!drugThreshold) {
    return null;
  }

  // 计算每日剂量
  const dailyDose = calculateDailyDose(item);

  // 统一单位进行比较
  const dailyDoseMg = normalizeToMg(dailyDose, item.unit);
  const maxDoseMg = normalizeToMg(drugThreshold.maxDailyDose, drugThreshold.unit);

  if (dailyDoseMg > maxDoseMg) {
    const severity: ConflictSeverity = dailyDoseMg > maxDoseMg * 2 ? '高危' : '中危';
    const score = Math.min(100, Math.round((dailyDoseMg / maxDoseMg) * 50 + 30));

    return {
      type: '单药品超限',
      severity,
      description: `药品「${drugName}」日剂量${dailyDoseMg.toFixed(2)}mg超过最大剂量${maxDoseMg.toFixed(2)}mg（${drugThreshold.frequency}）`,
      drugs: [drugName],
      orderItems: [item],
      suggestion: `请调整剂量。日剂量不宜超过${maxDoseMg.toFixed(2)}mg。如需联合用药，请评估用药必要性。`,
      score,
    };
  }

  return null;
}

/**
 * 检测同类药品累积
 */
function detectCumulativeDrugConflicts(
  order: Order,
  thresholds: DosageThresholds
): DosageConflict[] {
  const conflicts: DosageConflict[] = [];

  // 按同类药品分组
  for (const [categoryName, categoryRule] of Object.entries(thresholds.同类药品累积)) {
    const drugsInCategory = order.orders.filter((item) =>
      categoryRule.drugs.includes(item.drugName)
    );

    if (drugsInCategory.length > categoryRule.maxCumulativeDose) {
      const severity: ConflictSeverity =
        drugsInCategory.length > categoryRule.maxCumulativeDose + 1 ? '高危' : '中危';
      const score = Math.min(
        100,
        30 + drugsInCategory.length * 15
      );

      conflicts.push({
        type: '同类药品累积',
        severity,
        description: `同类药品「${categoryName}」使用超过${categoryRule.maxCumulativeDose}种：${drugsInCategory.map((d) => d.drugName).join('、')}`,
        drugs: drugsInCategory.map((d) => d.drugName),
        orderItems: drugsInCategory,
        suggestion: categoryRule.rule,
        score,
      });
    }
  }

  return conflicts;
}

/**
 * 检测剂量单位不一致（同一药品不同医嘱单位不同）
 */
function detectUnitInconsistency(order: Order): DosageConflict[] {
  const conflicts: DosageConflict[] = [];

  // 按药品名分组
  const drugGroups = new Map<string, OrderItem[]>();
  for (const item of order.orders) {
    if (!drugGroups.has(item.drugName)) {
      drugGroups.set(item.drugName, []);
    }
    drugGroups.get(item.drugName)!.push(item);
  }

  for (const [drugName, items] of drugGroups) {
    // 只有一种单位的情况不检查
    if (items.length < 2) continue;

    // 检查是否使用了不同的单位
    const units = new Set(items.map((i) => i.unit.toLowerCase().trim()));
    if (units.size > 1) {
      const severity: ConflictSeverity = '中危';
      const score = 55;

      conflicts.push({
        type: '单位不一致',
        severity,
        description: `药品「${drugName}」使用了不同单位：${Array.from(units).join('、')}`,
        drugs: [drugName],
        orderItems: items,
        suggestion: `同一药品应使用相同的剂量单位。请核实各医嘱的单位是否正确。`,
        score,
      });
    }
  }

  return conflicts;
}

/**
 * 对单条医嘱进行剂量规则检测
 */
export function checkSingleOrderDosageRules(
  item: OrderItem,
  thresholds: DosageThresholds
): DosageConflict[] {
  const conflicts: DosageConflict[] = [];

  // 1. 检测单位混淆
  const unitConfusion = detectUnitConfusion(item, thresholds);
  if (unitConfusion) {
    conflicts.push(unitConfusion);
    return conflicts; // 单位混淆是最高优先级，直接返回
  }

  // 2. 检测单药品超限
  const overdose = detectSingleDrugOverdose(item, thresholds);
  if (overdose) {
    conflicts.push(overdose);
  }

  return conflicts;
}

/**
 * 对患者医嘱进行剂量规则检测
 */
export function checkOrderDosageRules(
  order: Order,
  thresholds?: DosageThresholds
): DosageConflict[] {
  const allConflicts: DosageConflict[] = [];
  const effectiveThresholds = thresholds || loadDosageThresholdsSync();

  // 1. 对每条医嘱进行单药检测
  for (const item of order.orders) {
    const conflicts = checkSingleOrderDosageRules(item, effectiveThresholds);
    allConflicts.push(...conflicts);
  }

  // 2. 检测同类药品累积
  const cumulativeConflicts = detectCumulativeDrugConflicts(order, effectiveThresholds);
  allConflicts.push(...cumulativeConflicts);

  // 3. 检测单位不一致
  const unitInconsistencyConflicts = detectUnitInconsistency(order);
  allConflicts.push(...unitInconsistencyConflicts);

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
 * 对多个患者医嘱进行剂量规则检测
 */
export function checkAllOrdersDosageRules(
  orders: Order[],
  thresholds?: DosageThresholds
): Map<string, DosageConflict[]> {
  const results = new Map<string, DosageConflict[]>();

  for (const order of orders) {
    const conflicts = checkOrderDosageRules(order, thresholds);
    if (conflicts.length > 0) {
      results.set(order.patientId, conflicts);
    }
  }

  return results;
}

/**
 * 获取冲突统计信息
 */
export function getConflictStatistics(
  conflictsMap: Map<string, DosageConflict[]>
): {
  totalPatients: number;
  totalConflicts: number;
  byType: Record<string, number>;
  bySeverity: Record<string, number>;
} {
  let totalConflicts = 0;
  const byType: Record<string, number> = {};
  const bySeverity: Record<string, number> = { '高危': 0, '中危': 0, '低危': 0 };

  for (const conflicts of conflictsMap.values()) {
    totalConflicts += conflicts.length;
    for (const conflict of conflicts) {
      byType[conflict.type] = (byType[conflict.type] || 0) + 1;
      bySeverity[conflict.severity]++;
    }
  }

  return {
    totalPatients: conflictsMap.size,
    totalConflicts,
    byType,
    bySeverity,
  };
}
