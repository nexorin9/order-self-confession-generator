/**
 * 配伍禁忌检测规则引擎
 *
 * 实现三大检测：
 * 1. 药物相互作用检测（基于已知配伍禁忌库）
 * 2. 输液体外配伍禁忌检测（如多组液体混合）
 * 3. 中药注射剂配伍检测
 */

import { Order, OrderItem } from '../types/order.js';
import { compatibilityDatabase, CompatibilityDatabase } from '../data/compatibility-database.js';

// 配伍冲突类型
export type CompatibilityConflictType =
  | '药物相互作用'
  | '输液体外配伍'
  | '中药注射剂配伍'
  | '同类药物协同增强';

// 冲突严重程度
export type ConflictSeverity = '高危' | '中危' | '低危';

// 配伍冲突详情
export interface CompatibilityConflict {
  /** 冲突类型 */
  type: CompatibilityConflictType;
  /** 严重程度 */
  severity: ConflictSeverity;
  /** 冲突描述 */
  description: string;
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

// ACEI类药物列表
const ACEI_DRUGS = ['贝那普利片', '培哚普利片', '卡托普利片', '依那普利片', '赖诺普利片', '福辛普利片'];

// ARB类药物列表
const ARB_DRUGS = ['坎地沙坦片', '缬沙坦胶囊', '厄贝沙坦片', '氯沙坦钾片', '替米沙坦片', '奥美沙坦酯片'];

// 保钾利尿剂列表
const POTASSIUM_SPARING_DIURETICS = ['螺内酯片', '氨苯蝶啶片', '阿米洛利片'];

// 排钾利尿剂列表
const POTASSIUM_WASTING_DIURETICS = ['呋塞米片', '氢氯噻嗪片', '吲达帕胺缓释片', '托拉塞米片', '布美他尼片'];

// 加载配伍禁忌数据
let compatDb: CompatibilityDatabase | null = null;

export function loadCompatibilityDatabaseSync(): CompatibilityDatabase {
  if (compatDb) {
    return compatDb;
  }
  compatDb = compatibilityDatabase;
  return compatDb;
}

/**
 * 从医嘱列表中获取药品名称列表
 */
function getDrugNames(order: Order): string[] {
  return order.orders.map((item) => item.drugName);
}

/**
 * 检测ACEI/ARB与保钾利尿剂的相互作用
 */
function detectACEI_ARB_PotassiumSparingInteraction(
  order: Order,
  db: CompatibilityDatabase
): CompatibilityConflict | null {
  const drugNames = getDrugNames(order);
  const hasACEI = drugNames.some((name) => ACEI_DRUGS.includes(name));
  const hasARB = drugNames.some((name) => ARB_DRUGS.includes(name));
  const hasPotassiumSparing = drugNames.some((name) => POTASSIUM_SPARING_DIURETICS.includes(name));

  const involvedACEI = drugNames.filter((name) => ACEI_DRUGS.includes(name));
  const involvedARB = drugNames.filter((name) => ARB_DRUGS.includes(name));
  const involvedPS = drugNames.filter((name) => POTASSIUM_SPARING_DIURETICS.includes(name));

  // ACEI + 保钾利尿剂
  if (hasACEI && hasPotassiumSparing) {
    const conflict = db.药物相互作用['ACEI类_保钾利尿剂'];
    return {
      type: '药物相互作用',
      severity: '中危',
      description: conflict.description,
      drugs: [...involvedACEI, ...involvedPS],
      orderItems: order.orders.filter((item) => involvedACEI.includes(item.drugName) || involvedPS.includes(item.drugName)),
      mechanism: conflict.mechanism,
      suggestion: conflict.suggestion,
      score: 60,
    };
  }

  // ARB + 保钾利尿剂
  if (hasARB && hasPotassiumSparing) {
    const conflict = db.药物相互作用['ARB类_保钾利尿剂'];
    return {
      type: '药物相互作用',
      severity: '中危',
      description: conflict.description,
      drugs: [...involvedARB, ...involvedPS],
      orderItems: order.orders.filter((item) => involvedARB.includes(item.drugName) || involvedPS.includes(item.drugName)),
      mechanism: conflict.mechanism,
      suggestion: conflict.suggestion,
      score: 60,
    };
  }

  return null;
}

/**
 * 检测ACEI与ARB的联合使用
 */
function detectACEI_ARB_Combination(
  order: Order,
  db: CompatibilityDatabase
): CompatibilityConflict | null {
  const drugNames = getDrugNames(order);
  const hasACEI = drugNames.some((name) => ACEI_DRUGS.includes(name));
  const hasARB = drugNames.some((name) => ARB_DRUGS.includes(name));

  const involvedACEI = drugNames.filter((name) => ACEI_DRUGS.includes(name));
  const involvedARB = drugNames.filter((name) => ARB_DRUGS.includes(name));

  if (hasACEI && hasARB) {
    const conflict = db.药物相互作用['ACEI类_ARB类'];
    return {
      type: '药物相互作用',
      severity: '中危',
      description: conflict.description,
      drugs: [...involvedACEI, ...involvedARB],
      orderItems: order.orders.filter((item) => involvedACEI.includes(item.drugName) || involvedARB.includes(item.drugName)),
      mechanism: conflict.mechanism,
      suggestion: conflict.suggestion,
      score: 55,
    };
  }

  return null;
}

/**
 * 检测地高辛与排钾利尿剂的相互作用
 */
function detectDigoxin_PotassiumWastingDiureticInteraction(
  order: Order,
  db: CompatibilityDatabase
): CompatibilityConflict | null {
  const drugNames = getDrugNames(order);
  const hasDigoxin = drugNames.includes('地高辛片');
  const hasPotassiumWasting = drugNames.some((name) => POTASSIUM_WASTING_DIURETICS.includes(name));

  const involvedPWD = drugNames.filter((name) => POTASSIUM_WASTING_DIURETICS.includes(name));

  if (hasDigoxin && hasPotassiumWasting) {
    // 选择具体的冲突记录
    const conflictKey = involvedPWD.some((d) => d.includes('呋塞米'))
      ? '地高辛片_呋塞米片'
      : '地高辛片_氢氯噻嗪片';
    const conflict = db.药物相互作用[conflictKey];

    return {
      type: '药物相互作用',
      severity: '高危',
      description: conflict.description,
      drugs: ['地高辛片', ...involvedPWD],
      orderItems: order.orders.filter(
        (item) => item.drugName === '地高辛片' || involvedPWD.includes(item.drugName)
      ),
      mechanism: conflict.mechanism,
      suggestion: conflict.suggestion,
      score: 85,
    };
  }

  return null;
}

/**
 * 检测药物相互作用（基于已知配伍禁忌库）
 */
function detectDrugInteractions(
  order: Order,
  db: CompatibilityDatabase
): CompatibilityConflict[] {
  const conflicts: CompatibilityConflict[] = [];
  const drugNames = getDrugNames(order);

  // 遍历所有已知的药物相互作用
  for (const [interactionKey, conflict] of Object.entries(db.药物相互作用)) {
    // 跳过需要模式匹配的规则（已在单独的函数中处理）
    if (conflict.drugsPattern) {
      continue;
    }

    // 直接药物名称匹配（如 华法林钠片_阿司匹林肠溶片）
    if (interactionKey.includes('_')) {
      const [drug1, drug2] = interactionKey.split('_');

      if (drugNames.includes(drug1) && drugNames.includes(drug2)) {
        const involvedDrugs = [drug1, drug2];
        const severityScore = conflict.severity === '高危' ? 80 : conflict.severity === '中危' ? 60 : 40;

        conflicts.push({
          type: '药物相互作用',
          severity: conflict.severity,
          description: conflict.description,
          drugs: involvedDrugs,
          orderItems: order.orders.filter((item) => involvedDrugs.includes(item.drugName)),
          mechanism: conflict.mechanism,
          suggestion: conflict.suggestion,
          score: severityScore,
        });
      }
    }
  }

  // 检测特殊模式：ACEI/ARB与保钾利尿剂
  const aceiArbConflict = detectACEI_ARB_PotassiumSparingInteraction(order, db);
  if (aceiArbConflict) {
    conflicts.push(aceiArbConflict);
  }

  // 检测ACEI与ARB联用
  const aceiArbComboConflict = detectACEI_ARB_Combination(order, db);
  if (aceiArbComboConflict) {
    conflicts.push(aceiArbComboConflict);
  }

  // 检测地高辛与排钾利尿剂
  const digoxinConflict = detectDigoxin_PotassiumWastingDiureticInteraction(order, db);
  if (digoxinConflict) {
    conflicts.push(digoxinConflict);
  }

  return conflicts;
}

/**
 * 检测β受体阻滞剂与其他药物的相互作用
 */
function detectBetaBlockerInteractions(
  order: Order,
  db: CompatibilityDatabase
): CompatibilityConflict[] {
  const conflicts: CompatibilityConflict[] = [];
  const drugNames = getDrugNames(order);
  const hasBetaBlocker = drugNames.some(
    (name) =>
      name === '美托洛尔片' ||
      name === '比索洛尔片' ||
      name === '阿替洛尔片' ||
      name === '普萘洛尔片' ||
      name === '卡维地洛片'
  );

  if (!hasBetaBlocker) {
    return conflicts;
  }

  // 美托洛尔 + 维拉帕米
  if (drugNames.includes('美托洛尔片') && drugNames.includes('维拉帕米片')) {
    const conflict = db.药物相互作用['美托洛尔片_维拉帕米片'];
    conflicts.push({
      type: '药物相互作用',
      severity: '高危',
      description: conflict.description,
      drugs: ['美托洛尔片', '维拉帕米片'],
      orderItems: order.orders.filter((item) => item.drugName === '美托洛尔片' || item.drugName === '维拉帕米片'),
      mechanism: conflict.mechanism,
      suggestion: conflict.suggestion,
      score: 85,
    });
  }

  // 美托洛尔 + 胺碘酮
  if (drugNames.includes('美托洛尔片') && drugNames.includes('胺碘酮片')) {
    const conflict = db.药物相互作用['美托洛尔片_胺碘酮片'];
    conflicts.push({
      type: '药物相互作用',
      severity: '高危',
      description: conflict.description,
      drugs: ['美托洛尔片', '胺碘酮片'],
      orderItems: order.orders.filter((item) => item.drugName === '美托洛尔片' || item.drugName === '胺碘酮片'),
      mechanism: conflict.mechanism,
      suggestion: conflict.suggestion,
      score: 85,
    });
  }

  return conflicts;
}

/**
 * 检测他汀类与其他药物的相互作用
 */
function detectStatinInteractions(
  order: Order,
  db: CompatibilityDatabase
): CompatibilityConflict[] {
  const conflicts: CompatibilityConflict[] = [];
  const drugNames = getDrugNames(order);

  const hasStatin = drugNames.some(
    (name) =>
      name === '阿托伐他汀钙片' ||
      name === '瑞舒伐他汀钙片' ||
      name === '辛伐他汀片' ||
      name === '匹伐他汀钙片' ||
      name === '洛伐他汀片' ||
      name === '普伐他汀钠片'
  );

  if (!hasStatin) {
    return conflicts;
  }

  // 阿托伐他汀 + 克拉霉素
  if (drugNames.includes('阿托伐他汀钙片') && drugNames.includes('克拉霉素片')) {
    const conflict = db.药物相互作用['阿托伐他汀钙片_克拉霉素片'];
    conflicts.push({
      type: '药物相互作用',
      severity: '高危',
      description: conflict.description,
      drugs: ['阿托伐他汀钙片', '克拉霉素片'],
      orderItems: order.orders.filter((item) => item.drugName === '阿托伐他汀钙片' || item.drugName === '克拉霉素片'),
      mechanism: conflict.mechanism,
      suggestion: conflict.suggestion,
      score: 90,
    });
  }

  // 阿托伐他汀 + 伊曲康唑
  if (drugNames.includes('阿托伐他汀钙片') && drugNames.includes('伊曲康唑胶囊')) {
    const conflict = db.药物相互作用['阿托伐他汀钙片_伊曲康唑胶囊'];
    conflicts.push({
      type: '药物相互作用',
      severity: '高危',
      description: conflict.description,
      drugs: ['阿托伐他汀钙片', '伊曲康唑胶囊'],
      orderItems: order.orders.filter((item) => item.drugName === '阿托伐他汀钙片' || item.drugName === '伊曲康唑胶囊'),
      mechanism: conflict.mechanism,
      suggestion: conflict.suggestion,
      score: 90,
    });
  }

  // 辛伐他汀 + 胺碘酮
  if (drugNames.includes('辛伐他汀片') && drugNames.includes('胺碘酮片')) {
    const conflict = db.药物相互作用['辛伐他汀片_胺碘酮片'];
    conflicts.push({
      type: '药物相互作用',
      severity: '高危',
      description: conflict.description,
      drugs: ['辛伐他汀片', '胺碘酮片'],
      orderItems: order.orders.filter((item) => item.drugName === '辛伐他汀片' || item.drugName === '胺碘酮片'),
      mechanism: conflict.mechanism,
      suggestion: conflict.suggestion,
      score: 80,
    });
  }

  return conflicts;
}

/**
 * 检测氟喹诺酮类与茶碱的相互作用
 */
function detectFluoroquinolone_TheophyllineInteraction(
  order: Order,
  db: CompatibilityDatabase
): CompatibilityConflict[] {
  const conflicts: CompatibilityConflict[] = [];
  const drugNames = getDrugNames(order);

  const hasFluoroquinolone = drugNames.some(
    (name) => name === '左氧氟沙星片' || name === '莫西沙星片' || name === '氧氟沙星片' || name === '环丙沙星片'
  );

  if (hasFluoroquinolone && drugNames.includes('茶碱片')) {
    const conflictKey = drugNames.includes('左氧氟沙星片')
      ? '左氧氟沙星片_茶碱片'
      : '莫西沙星片_茶碱片';
    const conflict = db.药物相互作用[conflictKey];

    conflicts.push({
      type: '药物相互作用',
      severity: '高危',
      description: conflict.description,
      drugs: [conflictKey.split('_')[0], '茶碱片'],
      orderItems: order.orders.filter((item) => item.drugName === conflictKey.split('_')[0] || item.drugName === '茶碱片'),
      mechanism: conflict.mechanism,
      suggestion: conflict.suggestion,
      score: 85,
    });
  }

  return conflicts;
}

/**
 * 检测口服降糖药的相互作用
 */
function detectAntidiabeticInteractions(
  order: Order,
  db: CompatibilityDatabase
): CompatibilityConflict[] {
  const conflicts: CompatibilityConflict[] = [];
  const drugNames = getDrugNames(order);

  // 西格列汀 + 磺脲类
  const hasSGLT2 = drugNames.some(
    (name) => name === '恩格列净片' || name === '达格列净片' || name === '卡格列净片'
  );

  const hasSulfonylurea = drugNames.some(
    (name) =>
      name === '格列齐特片' ||
      name === '格列美脲片' ||
      name === '格列吡嗪控释片' ||
      name === '格列喹酮片' ||
      name === '格列本脲片'
  );

  const hasDPP4 = drugNames.includes('西格列汀片');

  // DPP4 + 磺脲类
  if (hasDPP4 && hasSulfonylurea) {
    const conflict = db.药物相互作用['西格列汀片_磺脲类'];
    const dpp4Items = order.orders.filter((item) => item.drugName === '西格列汀片');
    const suItems = order.orders.filter((item) =>
      ['格列齐特片', '格列美脲片', '格列吡嗪控释片', '格列喹酮片', '格列本脲片'].includes(item.drugName)
    );

    conflicts.push({
      type: '药物相互作用',
      severity: '中危',
      description: conflict.description,
      drugs: ['西格列汀片', ...suItems.map((i) => i.drugName)],
      orderItems: [...dpp4Items, ...suItems],
      mechanism: conflict.mechanism,
      suggestion: conflict.suggestion,
      score: 55,
    });
  }

  // SGLT2 + 胰岛素
  if (hasSGLT2 && drugNames.includes('胰岛素注射液')) {
    const conflict = db.药物相互作用['格列净类_胰岛素'];
    const sglt2Items = order.orders.filter(
      (item) => item.drugName === '恩格列净片' || item.drugName === '达格列净片' || item.drugName === '卡格列净片'
    );
    const insulinItems = order.orders.filter((item) => item.drugName === '胰岛素注射液');

    conflicts.push({
      type: '药物相互作用',
      severity: '中危',
      description: conflict.description,
      drugs: [...sglt2Items.map((i) => i.drugName), '胰岛素注射液'],
      orderItems: [...sglt2Items, ...insulinItems],
      mechanism: conflict.mechanism,
      suggestion: conflict.suggestion,
      score: 55,
    });
  }

  return conflicts;
}

/**
 * 检测中药注射剂的配伍禁忌
 */
function detectChineseInjectionCompatibility(
  order: Order,
  db: CompatibilityDatabase
): CompatibilityConflict[] {
  const conflicts: CompatibilityConflict[] = [];
  const drugNames = getDrugNames(order);

  // 找出所有使用的中药注射剂
  const usedChineseInjections: string[] = [];
  for (const injectionName of Object.keys(db.中药注射剂特殊配伍)) {
    if (drugNames.includes(injectionName)) {
      usedChineseInjections.push(injectionName);
    }
  }

  // 检查每个使用的中药注射剂是否有配伍禁忌
  for (const injection of usedChineseInjections) {
    const injectionRule = db.中药注射剂特殊配伍[injection];

    for (const forbiddenDrug of injectionRule.forbiddenMix) {
      // 检查是否使用了禁忌药物
      const hasForbiddenDrug = drugNames.some((name) => {
        // 支持模糊匹配（如 氨基糖苷类 匹配 庆大霉素注射液）
        if (forbiddenDrug === '氨基糖苷类') {
          return (
            name === '庆大霉素注射液' ||
            name === '阿米卡星注射液' ||
            name === '奈替米星注射液' ||
            name === '依替米星注射液'
          );
        }
        if (forbiddenDrug === '头孢菌素类') {
          return (
            name === '头孢呋辛酯片' ||
            name === '头孢克肟胶囊' ||
            name === '头孢地尼胶囊' ||
            name === '头孢克洛缓释片' ||
            name === '头孢氨苄胶囊'
          );
        }
        return name === forbiddenDrug;
      });

      if (hasForbiddenDrug) {
        const forbiddenDrugs = drugNames.filter((name) => {
          if (forbiddenDrug === '氨基糖苷类') {
            return (
              name === '庆大霉素注射液' ||
              name === '阿米卡星注射液' ||
              name === '奈替米星注射液' ||
              name === '依替米星注射液'
            );
          }
          if (forbiddenDrug === '头孢菌素类') {
            return (
              name === '头孢呋辛酯片' ||
              name === '头孢克肟胶囊' ||
              name === '头孢地尼胶囊' ||
              name === '头孢克洛缓释片' ||
              name === '头孢氨苄胶囊'
            );
          }
          return name === forbiddenDrug;
        });

        conflicts.push({
          type: '中药注射剂配伍',
          severity: '高危',
          description: `${injection}与${forbiddenDrug}存在配伍禁忌：${injectionRule.reason}`,
          drugs: [injection, ...forbiddenDrugs],
          orderItems: order.orders.filter((item) => item.drugName === injection || forbiddenDrugs.includes(item.drugName)),
          mechanism: injectionRule.reason,
          suggestion: `${injection}应单独使用，不宜与${forbiddenDrug}混合使用。如需使用应分开输注，间隔一段时间。`,
          score: 85,
        });
      }
    }
  }

  return conflicts;
}

/**
 * 检测输液体外配伍问题
 */
function detectIVFluidCompatibility(
  order: Order,
  _db: CompatibilityDatabase
): CompatibilityConflict[] {
  const conflicts: CompatibilityConflict[] = [];
  const drugNames = getDrugNames(order);

  // 检测碳酸氢钠与含钙溶液的配伍
  if (drugNames.includes('碳酸氢钠注射液')) {
    const hasCalciumSolution = drugNames.some(
      (name) =>
        name === '葡萄糖酸钙注射液' ||
        name === '氯化钙注射液' ||
        name === '乳酸钠林格注射液'
    );

    if (hasCalciumSolution) {
      conflicts.push({
        type: '输液体外配伍',
        severity: '高危',
        description: '碳酸氢钠注射液与含钙溶液混合可产生沉淀',
        drugs: ['碳酸氢钠注射液', '含钙溶液'],
        orderItems: order.orders.filter(
          (item) =>
            item.drugName === '碳酸氢钠注射液' ||
            item.drugName === '葡萄糖酸钙注射液' ||
            item.drugName === '氯化钙注射液' ||
            item.drugName === '乳酸钠林格注射液'
        ),
        mechanism: '碳酸氢钠与钙离子结合形成碳酸钙沉淀',
        suggestion: '碳酸氢钠注射液不应与含钙溶液在同一输液瓶中混合，如需联用应分开输注。',
        score: 80,
      });
    }
  }

  // 检测甘露醇与地塞米松的配伍
  if (drugNames.includes('甘露醇注射液') && drugNames.includes('地塞米松磷酸钠注射液')) {
    conflicts.push({
      type: '输液体外配伍',
      severity: '中危',
      description: '甘露醇注射液与地塞米松磷酸钠注射液混合可能析出结晶',
      drugs: ['甘露醇注射液', '地塞米松磷酸钠注射液'],
      orderItems: order.orders.filter(
        (item) => item.drugName === '甘露醇注射液' || item.drugName === '地塞米松磷酸钠注射液'
      ),
      mechanism: '地塞米松在甘露醇溶液中溶解度降低，可能析出结晶',
      suggestion: '如需联用应分开输注，或在输注甘露醇前后冲洗输液管路。',
      score: 60,
    });
  }

  return conflicts;
}

/**
 * 检测阿司匹林与布洛芬的相互作用
 */
function detectAspirin_IbuprofenInteraction(
  order: Order,
  db: CompatibilityDatabase
): CompatibilityConflict | null {
  const drugNames = getDrugNames(order);

  if (drugNames.includes('阿司匹林肠溶片') && drugNames.includes('布洛芬缓释胶囊')) {
    const conflict = db.药物相互作用['阿司匹林肠溶片_布洛芬缓释胶囊'];
    return {
      type: '药物相互作用',
      severity: '中危',
      description: conflict.description,
      drugs: ['阿司匹林肠溶片', '布洛芬缓释胶囊'],
      orderItems: order.orders.filter(
        (item) => item.drugName === '阿司匹林肠溶片' || item.drugName === '布洛芬缓释胶囊'
      ),
      mechanism: conflict.mechanism,
      suggestion: conflict.suggestion,
      score: 55,
    };
  }

  return null;
}

/**
 * 检测糖皮质激素与NSAIDs的相互作用
 */
function detectCorticosteroid_NSAIDsInteraction(
  order: Order,
  db: CompatibilityDatabase
): CompatibilityConflict | null {
  const drugNames = getDrugNames(order);

  const hasCorticosteroid = drugNames.some(
    (name) =>
      name === '地塞米松片' ||
      name === '泼尼松片' ||
      name === '甲泼尼龙片' ||
      name === '氢化可的松片'
  );

  const hasNSAIDs = drugNames.some(
    (name) =>
      name === '布洛芬缓释胶囊' ||
      name === '洛索洛芬钠片' ||
      name === '塞来昔布胶囊' ||
      name === '双氯芬酸钠缓释胶囊' ||
      name === '吲哚美辛肠溶片'
  );

  if (hasCorticosteroid && hasNSAIDs) {
    const conflict = db.药物相互作用['糖皮质激素_NSAIDs'];
    const corticosteroidItems = order.orders.filter(
      (item) =>
        item.drugName === '地塞米松片' ||
        item.drugName === '泼尼松片' ||
        item.drugName === '甲泼尼龙片' ||
        item.drugName === '氢化可的松片'
    );
    const nsaidItems = order.orders.filter(
      (item) =>
        item.drugName === '布洛芬缓释胶囊' ||
        item.drugName === '洛索洛芬钠片' ||
        item.drugName === '塞来昔布胶囊' ||
        item.drugName === '双氯芬酸钠缓释胶囊' ||
        item.drugName === '吲哚美辛肠溶片'
    );

    return {
      type: '药物相互作用',
      severity: '高危',
      description: conflict.description,
      drugs: [...corticosteroidItems.map((i) => i.drugName), ...nsaidItems.map((i) => i.drugName)],
      orderItems: [...corticosteroidItems, ...nsaidItems],
      mechanism: conflict.mechanism,
      suggestion: conflict.suggestion,
      score: 75,
    };
  }

  return null;
}

/**
 * 对患者医嘱进行配伍禁忌检测
 */
export function checkOrderCompatibilityRules(
  order: Order,
  db?: CompatibilityDatabase
): CompatibilityConflict[] {
  const allConflicts: CompatibilityConflict[] = [];
  const effectiveDb = db || loadCompatibilityDatabaseSync();

  // 1. 检测药物相互作用
  const drugInteractionConflicts = detectDrugInteractions(order, effectiveDb);
  allConflicts.push(...drugInteractionConflicts);

  // 2. 检测β受体阻滞剂相互作用
  const betaBlockerConflicts = detectBetaBlockerInteractions(order, effectiveDb);
  allConflicts.push(...betaBlockerConflicts);

  // 3. 检测他汀类相互作用
  const statinConflicts = detectStatinInteractions(order, effectiveDb);
  allConflicts.push(...statinConflicts);

  // 4. 检测氟喹诺酮与茶碱
  const fluoroquinoloneConflicts = detectFluoroquinolone_TheophyllineInteraction(order, effectiveDb);
  allConflicts.push(...fluoroquinoloneConflicts);

  // 5. 检测口服降糖药相互作用
  const antidiabeticConflicts = detectAntidiabeticInteractions(order, effectiveDb);
  allConflicts.push(...antidiabeticConflicts);

  // 6. 检测阿司匹林与布洛芬
  const aspirinIbuprofenConflict = detectAspirin_IbuprofenInteraction(order, effectiveDb);
  if (aspirinIbuprofenConflict) {
    allConflicts.push(aspirinIbuprofenConflict);
  }

  // 7. 检测糖皮质激素与NSAIDs
  const corticosteroidNSAIDsConflict = detectCorticosteroid_NSAIDsInteraction(order, effectiveDb);
  if (corticosteroidNSAIDsConflict) {
    allConflicts.push(corticosteroidNSAIDsConflict);
  }

  // 8. 检测中药注射剂配伍
  const chineseInjectionConflicts = detectChineseInjectionCompatibility(order, effectiveDb);
  allConflicts.push(...chineseInjectionConflicts);

  // 9. 检测输液体外配伍
  const ivFluidConflicts = detectIVFluidCompatibility(order, effectiveDb);
  allConflicts.push(...ivFluidConflicts);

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
 * 对多个患者医嘱进行配伍禁忌检测
 */
export function checkAllOrdersCompatibilityRules(
  orders: Order[],
  db?: CompatibilityDatabase
): Map<string, CompatibilityConflict[]> {
  const results = new Map<string, CompatibilityConflict[]>();

  for (const order of orders) {
    const conflicts = checkOrderCompatibilityRules(order, db);
    if (conflicts.length > 0) {
      results.set(order.patientId, conflicts);
    }
  }

  return results;
}

/**
 * 获取配伍冲突统计信息
 */
export function getCompatibilityConflictStatistics(
  conflictsMap: Map<string, CompatibilityConflict[]>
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
