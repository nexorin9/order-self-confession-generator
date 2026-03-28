/**
 * 药品剂量阈值数据
 * 从 dosage-thresholds.json 转换而来
 */

export interface DrugMaxDose {
  maxDailyDose: number;
  unit: string;
  frequency: string;
  route: string;
}

export interface CumulativeDrugRule {
  description: string;
  drugs: string[];
  maxCumulativeDose: number;
  rule: string;
}

export interface UnitConversion {
  ratio: number;
  display: string;
}

export interface DosageThresholds {
  单药品剂量上限: Record<string, DrugMaxDose>;
  同类药品累积: Record<string, CumulativeDrugRule>;
  剂量单位换算: Record<string, UnitConversion>;
}

export const dosageThresholds: DosageThresholds = {
  单药品剂量上限: {
    '硝苯地平控释片': { maxDailyDose: 60, unit: 'mg', frequency: 'qd', route: '口服' },
    '氨氯地平片': { maxDailyDose: 10, unit: 'mg', frequency: 'qd', route: '口服' },
    '美托洛尔片': { maxDailyDose: 200, unit: 'mg', frequency: 'qd', route: '口服' },
    '比索洛尔片': { maxDailyDose: 10, unit: 'mg', frequency: 'qd', route: '口服' },
    '贝那普利片': { maxDailyDose: 40, unit: 'mg', frequency: 'qd', route: '口服' },
    '培哚普利片': { maxDailyDose: 8, unit: 'mg', frequency: 'qd', route: '口服' },
    '坎地沙坦片': { maxDailyDose: 32, unit: 'mg', frequency: 'qd', route: '口服' },
    '缬沙坦胶囊': { maxDailyDose: 320, unit: 'mg', frequency: 'qd', route: '口服' },
    '厄贝沙坦片': { maxDailyDose: 300, unit: 'mg', frequency: 'qd', route: '口服' },
    '阿司匹林肠溶片': { maxDailyDose: 100, unit: 'mg', frequency: 'qd', route: '口服' },
    '氯吡格雷片': { maxDailyDose: 75, unit: 'mg', frequency: 'qd', route: '口服' },
    '阿托伐他汀钙片': { maxDailyDose: 80, unit: 'mg', frequency: 'qd', route: '口服' },
    '瑞舒伐他汀钙片': { maxDailyDose: 20, unit: 'mg', frequency: 'qd', route: '口服' },
    '二甲双胍片': { maxDailyDose: 2000, unit: 'mg', frequency: 'bid', route: '口服' },
    '格列齐特片': { maxDailyDose: 320, unit: 'mg', frequency: 'qd', route: '口服' },
    '格列美脲片': { maxDailyDose: 6, unit: 'mg', frequency: 'qd', route: '口服' },
    '西格列汀片': { maxDailyDose: 100, unit: 'mg', frequency: 'qd', route: '口服' },
    '利拉鲁肽注射液': { maxDailyDose: 1.8, unit: 'mg', frequency: 'qd', route: '皮下注射' },
    '头孢呋辛酯片': { maxDailyDose: 1000, unit: 'mg', frequency: 'bid', route: '口服' },
    '头孢克肟胶囊': { maxDailyDose: 400, unit: 'mg', frequency: 'qd', route: '口服' },
    '左氧氟沙星片': { maxDailyDose: 500, unit: 'mg', frequency: 'qd', route: '口服' },
    '莫西沙星片': { maxDailyDose: 400, unit: 'mg', frequency: 'qd', route: '口服' },
    '阿莫西林克拉维酸钾片': { maxDailyDose: 1875, unit: 'mg', frequency: 'bid', route: '口服' },
    '奥美拉唑肠溶胶囊': { maxDailyDose: 40, unit: 'mg', frequency: 'qd', route: '口服' },
    '泮托拉唑钠肠溶胶囊': { maxDailyDose: 40, unit: 'mg', frequency: 'qd', route: '口服' },
    '埃索美拉唑镁肠溶胶囊': { maxDailyDose: 40, unit: 'mg', frequency: 'qd', route: '口服' },
    '兰索拉唑肠溶胶囊': { maxDailyDose: 30, unit: 'mg', frequency: 'qd', route: '口服' },
    '地西泮片': { maxDailyDose: 40, unit: 'mg', frequency: 'qd', route: '口服' },
    '阿普唑仑片': { maxDailyDose: 4, unit: 'mg', frequency: 'qd', route: '口服' },
    '氯硝西泮片': { maxDailyDose: 20, unit: 'mg', frequency: 'qd', route: '口服' },
    '酒石酸唑吡坦片': { maxDailyDose: 10, unit: 'mg', frequency: 'qd', route: '口服' },
    '曲马多缓释片': { maxDailyDose: 400, unit: 'mg', frequency: 'bid', route: '口服' },
    '盐酸羟考酮缓释片': { maxDailyDose: 200, unit: 'mg', frequency: 'q12h', route: '口服' },
    '硫酸吗啡缓释片': { maxDailyDose: 200, unit: 'mg', frequency: 'q12h', route: '口服' },
    '芬太尼透皮贴剂': { maxDailyDose: 4.2, unit: 'mg', frequency: 'q72h', route: '经皮' },
    '布洛芬缓释胶囊': { maxDailyDose: 1200, unit: 'mg', frequency: 'bid', route: '口服' },
    '对乙酰氨基酚片': { maxDailyDose: 3000, unit: 'mg', frequency: 'qd', route: '口服' },
    '塞来昔布胶囊': { maxDailyDose: 200, unit: 'mg', frequency: 'bid', route: '口服' },
    '洛索洛芬钠片': { maxDailyDose: 180, unit: 'mg', frequency: 'tid', route: '口服' },
    '甲钴胺片': { maxDailyDose: 1.5, unit: 'mg', frequency: 'tid', route: '口服' },
    '维生素B1片': { maxDailyDose: 30, unit: 'mg', frequency: 'tid', route: '口服' },
    '叶酸片': { maxDailyDose: 5, unit: 'mg', frequency: 'qd', route: '口服' },
    '葡萄糖酸钙口服溶液': { maxDailyDose: 3000, unit: 'mg', frequency: 'tid', route: '口服' },
    '骨化三醇软胶囊': { maxDailyDose: 2, unit: 'ug', frequency: 'qd', route: '口服' },
    '碳酸钙D3片': { maxDailyDose: 1500, unit: 'mg', frequency: 'qd', route: '口服' },
  },
  同类药品累积: {
    '降压药_ACEI': {
      description: 'ACEI类降压药累积检测',
      drugs: ['贝那普利片', '培哚普利片', '卡托普利片', '依那普利片', '赖诺普利片', '福辛普利片'],
      maxCumulativeDose: 1,
      rule: '同一患者同时使用多种ACEI类药物视为重复用药',
    },
    '降压药_ARB': {
      description: 'ARB类降压药累积检测',
      drugs: ['坎地沙坦片', '缬沙坦胶囊', '厄贝沙坦片', '氯沙坦钾片', '替米沙坦片', '奥美沙坦酯片'],
      maxCumulativeDose: 1,
      rule: '同一患者同时使用多种ARB类药物视为重复用药',
    },
    '降压药_CCB': {
      description: 'CCB类降压药累积检测',
      drugs: ['硝苯地平控释片', '氨氯地平片', '非洛地平缓释片', '拉西地平片', '贝尼地平片'],
      maxCumulativeDose: 2,
      rule: '同类CCB药物不建议联用，若需联用应谨慎',
    },
    '降压药_β受体阻滞剂': {
      description: 'β受体阻滞剂累积检测',
      drugs: ['美托洛尔片', '比索洛尔片', '阿替洛尔片', '普萘洛尔片', '卡维地洛片'],
      maxCumulativeDose: 1,
      rule: '同一患者同时使用多种β受体阻滞剂视为重复用药',
    },
    '降压药_利尿剂': {
      description: '利尿剂累积检测',
      drugs: ['呋塞米片', '螺内酯片', '氢氯噻嗪片', '吲达帕胺缓释片', '托拉塞米片'],
      maxCumulativeDose: 2,
      rule: '同类利尿剂不建议大剂量联用',
    },
    '他汀类': {
      description: '他汀类降脂药累积检测',
      drugs: ['阿托伐他汀钙片', '瑞舒伐他汀钙片', '辛伐他汀片', '匹伐他汀钙片', '洛伐他汀片', '普伐他汀钠片'],
      maxCumulativeDose: 1,
      rule: '同一患者同时使用多种他汀类药物视为重复用药',
    },
    '口服降糖药_磺脲类': {
      description: '磺脲类降糖药累积检测',
      drugs: ['格列齐特片', '格列美脲片', '格列吡嗪控释片', '格列喹酮片', '格列本脲片'],
      maxCumulativeDose: 1,
      rule: '同一患者同时使用多种磺脲类药物增加低血糖风险',
    },
    '口服降糖药_二甲双胍': {
      description: '二甲双胍类累积检测',
      drugs: ['二甲双胍片', '二甲双胍缓释片'],
      maxCumulativeDose: 1,
      rule: '同一患者同时使用多种二甲双胍制剂视为重复用药',
    },
    'NSAIDs': {
      description: '非甾体抗炎药累积检测',
      drugs: ['布洛芬缓释胶囊', '洛索洛芬钠片', '塞来昔布胶囊', '双氯芬酸钠缓释胶囊', '吲哚美辛肠溶片'],
      maxCumulativeDose: 1,
      rule: '同一患者同时使用多种NSAIDs增加胃肠道和心血管风险',
    },
    '镇静催眠药_BZD': {
      description: '苯二氮卓类镇静催眠药累积检测',
      drugs: ['地西泮片', '阿普唑仑片', '氯硝西泮片', '艾司唑仑片', '劳拉西泮片'],
      maxCumulativeDose: 2,
      rule: '同类BZD药物不建议大剂量联用',
    },
    '镇静催眠药_Zdrug': {
      description: 'Z类镇静催眠药累积检测',
      drugs: ['酒石酸唑吡坦片', '右佐匹克隆片', '扎来普隆胶囊'],
      maxCumulativeDose: 1,
      rule: 'Z类药物不建议与其他镇静催眠药联用',
    },
    '抗生素_头孢菌素': {
      description: '头孢菌素类抗生素累积检测',
      drugs: ['头孢呋辛酯片', '头孢克肟胶囊', '头孢地尼胶囊', '头孢克洛缓释片', '头孢氨苄胶囊'],
      maxCumulativeDose: 1,
      rule: '同一患者同时使用多种头孢菌素类抗生素视为重复用药',
    },
    '抗生素_氟喹诺酮': {
      description: '氟喹诺酮类抗生素累积检测',
      drugs: ['左氧氟沙星片', '莫西沙星片', '氧氟沙星片', '环丙沙星片'],
      maxCumulativeDose: 1,
      rule: '同一患者同时使用多种氟喹诺酮类抗生素视为重复用药',
    },
    '质子泵抑制剂': {
      description: '质子泵抑制剂累积检测',
      drugs: ['奥美拉唑肠溶胶囊', '泮托拉唑钠肠溶胶囊', '埃索美拉唑镁肠溶胶囊', '兰索拉唑肠溶胶囊', '雷贝拉唑钠肠溶胶囊'],
      maxCumulativeDose: 1,
      rule: '同一患者同时使用多种PPI视为重复用药',
    },
    '阿片类镇痛药': {
      description: '阿片类镇痛药累积检测',
      drugs: ['曲马多缓释片', '盐酸羟考酮缓释片', '硫酸吗啡缓释片', '芬太尼透皮贴剂'],
      maxCumulativeDose: 2,
      rule: '阿片类药物联用需严格评估，避免过度镇静和呼吸抑制',
    },
  },
  剂量单位换算: {
    'mg_to_g': { ratio: 0.001, display: '1mg = 0.001g' },
    'g_to_mg': { ratio: 1000, display: '1g = 1000mg' },
    'ug_to_mg': { ratio: 0.001, display: '1μg = 0.001mg' },
    'mg_to_ug': { ratio: 1000, display: '1mg = 1000μg' },
    'ml_to_L': { ratio: 0.001, display: '1mL = 0.001L' },
    'L_to_ml': { ratio: 1000, display: '1L = 1000mL' },
  },
};

export default dosageThresholds;