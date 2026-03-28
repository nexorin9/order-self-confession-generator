/**
 * 跨科冲突规则数据
 */

import crossDeptRulesData from './cross-dept-rules.json' with { type: 'json' };

export interface CrossDeptRules {
  跨科开药冲突: Record<string, {
    description: string;
    drugs: string[];
    mechanism: string;
    suggestion: string;
  }>;
  跨科重复用药: {
    同类药物_不同科室: {
      description: string;
      categories: Record<string, string[]>;
      rule: string;
      suggestion: string;
    };
  };
  跨科疗程冲突: Record<string, {
    description: string;
    drugs?: string[];
    maxDaysWithOverlap?: number;
    rule: string;
    suggestion: string;
  }>;
  科室分类: Record<string, {
    主要药物类型: string[];
    关注风险: string[];
  }>;
}

export const crossDeptRules: CrossDeptRules = crossDeptRulesData as CrossDeptRules;
