/**
 * 配伍禁忌数据库
 * 从 compatibility-database.json 转换而来
 */

export interface DrugInteraction {
  description: string;
  severity: '高危' | '中危' | '低危';
  mechanism: string;
  suggestion: string;
  drugsPattern?: string;
}

export interface IVFluidMixForbidden {
  description: string;
  commonCombinations?: {
    禁止混合: string[];
  };
}

export interface ChineseInjectionRule {
  description: string;
  forbiddenMix: string[];
  reason: string;
}

export interface CompatibilityDatabase {
  药物相互作用: Record<string, DrugInteraction>;
  输液体外配伍: {
    多组液体混合: IVFluidMixForbidden;
    中药注射剂配伍: {
      description: string;
      commonRules: string[];
    };
    维生素类配伍: {
      description: string;
      commonRules: string[];
    };
  };
  中药注射剂特殊配伍: Record<string, ChineseInjectionRule>;
}

export const compatibilityDatabase: CompatibilityDatabase = {
  药物相互作用: {
    '华法林钠片_阿司匹林肠溶片': {
      description: '华法林与阿司匹林联用增加出血风险',
      severity: '高危',
      mechanism: '阿司匹林抑制血小板聚集，与华法林抗凝作用叠加',
      suggestion: '如需联用，应降低华法林剂量，并密切监测INR和出血倾向',
    },
    '华法林钠片_布洛芬缓释胶囊': {
      description: '华法林与NSAIDs联用增加消化道出血风险',
      severity: '高危',
      mechanism: 'NSAIDs抑制血小板聚集，损伤胃黏膜，与华法林协同增加出血风险',
      suggestion: '尽量避免联用，如需使用应加用胃黏膜保护剂，密切监测凝血功能',
    },
    '地高辛片_呋塞米片': {
      description: '排钾利尿剂增加地高辛中毒风险',
      severity: '高危',
      mechanism: '呋塞米导致低钾血症，低钾增强地高辛对心脏的毒性',
      suggestion: '联用时应监测血钾水平，必要时补充钾离子',
    },
    '地高辛片_氢氯噻嗪片': {
      description: '排钾利尿剂增加地高辛中毒风险',
      severity: '高危',
      mechanism: '氢氯噻嗪导致低钾血症，低钾增强地高辛对心脏的毒性',
      suggestion: '联用时应监测血钾水平，必要时补充钾离子',
    },
    '美托洛尔片_维拉帕米片': {
      description: 'β受体阻滞剂与非二氢吡啶类CCB联用可能引起严重心动过缓',
      severity: '高危',
      mechanism: '两者均有负性肌力和负性频率作用，联用可能导致心脏传导阻滞',
      suggestion: '尽量避免联用，如需使用应密切监测心率和血压',
    },
    '美托洛尔片_胺碘酮片': {
      description: 'β受体阻滞剂与胺碘酮联用可能引起严重心动过缓',
      severity: '高危',
      mechanism: '胺碘酮可增强β受体阻滞剂的负性频率作用',
      suggestion: '联用时应密切监测心电图，心率低于50次/分时应减量或停药',
    },
    'ACEI类_保钾利尿剂': {
      description: 'ACEI与保钾利尿剂联用可能引起高钾血症',
      severity: '中危',
      mechanism: 'ACEI减少醛固酮分泌，保钾利尿剂减少钾排泄，联用易致高钾',
      suggestion: '联用时应监测血钾水平，高钾血症患者禁用',
      drugsPattern: 'ACEI与螺内酯片或氨苯蝶啶片联用',
    },
    'ARB类_保钾利尿剂': {
      description: 'ARB与保钾利尿剂联用可能引起高钾血症',
      severity: '中危',
      mechanism: 'ARB减少醛固酮分泌，保钾利尿剂减少钾排泄，联用易致高钾',
      suggestion: '联用时应监测血钾水平，高钾血症患者禁用',
    },
    'ACEI类_ARB类': {
      description: 'ACEI与ARB联用增加心血管事件和肾功能损害风险',
      severity: '中危',
      mechanism: '双重阻断RAS系统，可能导致血压过低、肾功能损害加重',
      suggestion: '不推荐常规联用，如需使用应密切监测血压和肾功能',
    },
    '左氧氟沙星片_茶碱片': {
      description: '氟喹诺酮类增加茶碱血药浓度',
      severity: '高危',
      mechanism: '左氧氟沙星抑制茶碱代谢，导致茶碱蓄积中毒',
      suggestion: '避免联用，如需使用应监测茶碱血药浓度，调整茶碱剂量',
    },
    '莫西沙星片_茶碱片': {
      description: '氟喹诺酮类增加茶碱血药浓度',
      severity: '高危',
      mechanism: '莫西沙星抑制茶碱代谢，导致茶碱蓄积中毒',
      suggestion: '避免联用，如需使用应监测茶碱血药浓度，调整茶碱剂量',
    },
    '阿托伐他汀钙片_克拉霉素片': {
      description: '大环内酯类抑制他汀代谢，增加肌病风险',
      severity: '高危',
      mechanism: '克拉霉素抑制CYP3A4酶，显著升高阿托伐他汀血药浓度',
      suggestion: '避免联用，可用阿奇霉素替代，或将他汀换为不经CYP3A4代谢的品种',
    },
    '阿托伐他汀钙片_伊曲康唑胶囊': {
      description: '抗真菌药抑制他汀代谢，增加肌病和肝损伤风险',
      severity: '高危',
      mechanism: '伊曲康唑强效抑制CYP3A4酶，显著升高阿托伐他汀血药浓度',
      suggestion: '避免联用，必要时暂停他汀类药物',
    },
    '辛伐他汀片_胺碘酮片': {
      description: '胺碘酮增加他汀肌病风险',
      severity: '高危',
      mechanism: '胺碘酮抑制CYP3A4酶，增加辛伐他汀血药浓度',
      suggestion: '辛伐他汀日剂量不超过20mg，密切监测肌酸激酶',
    },
    '西格列汀片_磺脲类': {
      description: 'DPP-4抑制剂与磺脲类联用增加低血糖风险',
      severity: '中危',
      mechanism: '西格列汀增强磺脲类促胰岛素分泌作用',
      suggestion: '联用时应减少磺脲类剂量，密切监测血糖',
    },
    '格列净类_胰岛素': {
      description: 'SGLT-2抑制剂与胰岛素联用增加低血糖和酮症酸中毒风险',
      severity: '中危',
      mechanism: 'SGLT-2抑制剂和胰岛素均可引起血糖下降和酮体生成',
      suggestion: '联用时应调整胰岛素剂量，监测血糖和酮体',
    },
    '阿司匹林肠溶片_布洛芬缓释胶囊': {
      description: '布洛芬竞争性抑制阿司匹林抗血小板作用',
      severity: '中危',
      mechanism: '布洛芬可阻断阿司匹林对COX-1的抑制作用，降低其心脏保护效果',
      suggestion: '避免在阿司匹林后30分钟内服用布洛芬，必要时选用其他NSAIDs',
    },
    '糖皮质激素_NSAIDs': {
      description: '糖皮质激素与NSAIDs联用增加消化道溃疡风险',
      severity: '高危',
      mechanism: '两者均损伤胃黏膜，联用后溃疡风险大幅增加',
      suggestion: '联用时应加用质子泵抑制剂保护胃黏膜',
      drugsPattern: '地塞米松片或泼尼松片与布洛芬或洛索洛芬联用',
    },
    '帕洛诺司琼注射液_昂丹司琼注射液': {
      description: '5-HT3受体拮抗剂重复使用',
      severity: '低危',
      mechanism: '两类药物作用机制相同，重复使用疗效不增加，不良反应可能叠加',
      suggestion: '不建议重复使用同类型止吐药',
    },
    '多巴胺注射液_阿拉明注射液': {
      description: 'α受体激动剂与多巴胺配伍禁忌',
      severity: '高危',
      mechanism: '阿拉明（去氧肾上腺素）与多巴胺在生理盐水中混合可产生沉淀',
      suggestion: '如需联用应分开输注，用不同输液通路',
    },
  },
  输液体外配伍: {
    多组液体混合: {
      description: '多种晶体液或胶体液混合可能产生配伍禁忌',
      commonCombinations: {
        禁止混合: [
          '碳酸氢钠注射液与含钙溶液混合可产生沉淀',
          '甘露醇注射液与地塞米松磷酸钠注射液混合可能析出结晶',
          '脂肪乳注射液与其他药物混合可能影响稳定性',
        ],
      },
    },
    中药注射剂配伍: {
      description: '中药注射剂应单独使用，不宜与其他药物混合',
      commonRules: [
        '舒血宁注射液：不宜与其他药物混合静脉滴注',
        '丹参酮IIA磺酸钠注射液：不宜与其他药物混合',
        '痰热清注射液：应单独使用，不与其他药物混合',
        '喜炎平注射液：应单独使用，配伍研究不充分',
        '血塞通注射液：不宜与其他药物混合静脉滴注',
      ],
    },
    维生素类配伍: {
      description: '维生素类注射剂与某些药物存在配伍禁忌',
      commonRules: [
        '维生素C注射液与维生素B12注射液混合可发生氧化还原反应',
        '维生素B6注射液与维生素C注射液混合可能产生沉淀',
        '多种维生素注射液应单独输注',
      ],
    },
  },
  中药注射剂特殊配伍: {
    清开灵注射液: {
      description: '清开灵应单独使用',
      forbiddenMix: ['氨基糖苷类', '喹诺酮类', '维生素C'],
      reason: '清开灵与上述药物混合可产生沉淀或变色',
    },
    双黄连注射液: {
      description: '双黄连应单独使用',
      forbiddenMix: ['氨基糖苷类', '头孢菌素类', '右旋糖酐'],
      reason: '与氨基糖苷类和头孢菌素类混合可产生沉淀',
    },
    参麦注射液: {
      description: '参麦注射液应单独使用',
      forbiddenMix: ['甘露醇', '林格氏液'],
      reason: '与甘露醇混合可能产生沉淀，与林格氏液混合可能引起盐析',
    },
    黄芪注射液: {
      description: '黄芪注射液宜单独使用',
      forbiddenMix: ['氨基酸类'],
      reason: '混合可能影响药物稳定性',
    },
    丹参注射液: {
      description: '丹参注射液宜单独使用',
      forbiddenMix: ['维生素C', '辅酶A'],
      reason: '混合可能发生化学反应影响疗效',
    },
  },
};

export default compatibilityDatabase;
