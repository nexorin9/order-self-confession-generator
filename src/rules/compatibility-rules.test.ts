/**
 * 配伍禁忌规则引擎单元测试
 */

import {
  checkOrderCompatibilityRules,
  checkAllOrdersCompatibilityRules,
  getCompatibilityConflictStatistics,
} from './compatibility-rules';
import { Order } from '../types/order';
import { compatibilityDatabase } from '../data/compatibility-database';

// 创建测试用医嘱数据
function createTestOrder(patientId: string, drugNames: string[]): Order {
  return {
    patientId,
    patientName: '测试患者',
    gender: '男',
    age: 60,
    department: '心内科',
    doctor: '张医生',
    admissionDate: '2024-01-01',
    orders: drugNames.map((drugName, index) => ({
      orderId: `ORD${index + 1}`,
      drugName,
      dosage: 10,
      unit: 'mg',
      frequency: 'qd',
      route: '口服',
      startTime: '2024-01-01 08:00',
      endTime: '2024-01-07',
      department: '心内科',
      doctor: '张医生',
    })),
  };
}

describe('配伍禁忌检测规则引擎', () => {
  describe('华法林与阿司匹林联用', () => {
    it('应检测到华法林与阿司匹林的严重相互作用', () => {
      const order = createTestOrder('P001', ['华法林钠片', '阿司匹林肠溶片']);
      const conflicts = checkOrderCompatibilityRules(order, compatibilityDatabase);

      expect(conflicts.length).toBeGreaterThan(0);
      const warfarinAspirinConflict = conflicts.find(
        (c) => c.drugs.includes('华法林钠片') && c.drugs.includes('阿司匹林肠溶片')
      );
      expect(warfarinAspirinConflict).toBeDefined();
      expect(warfarinAspirinConflict?.severity).toBe('高危');
      expect(warfarinAspirinConflict?.type).toBe('药物相互作用');
    });

    it('不应在单独使用华法林时报告冲突', () => {
      const order = createTestOrder('P002', ['华法林钠片']);
      const conflicts = checkOrderCompatibilityRules(order, compatibilityDatabase);

      const warfarinAspirinConflict = conflicts.find(
        (c) => c.drugs.includes('华法林钠片') && c.drugs.includes('阿司匹林肠溶片')
      );
      expect(warfarinAspirinConflict).toBeUndefined();
    });
  });

  describe('ACEI/ARB与保钾利尿剂联用', () => {
    it('应检测到ACEI与螺内酯的相互作用', () => {
      const order = createTestOrder('P003', ['贝那普利片', '螺内酯片']);
      const conflicts = checkOrderCompatibilityRules(order, compatibilityDatabase);

      expect(conflicts.length).toBeGreaterThan(0);
      const aceiPotassiumConflict = conflicts.find(
        (c) => c.type === '药物相互作用' && c.drugs.includes('贝那普利片') && c.drugs.includes('螺内酯片')
      );
      expect(aceiPotassiumConflict).toBeDefined();
      expect(aceiPotassiumConflict?.severity).toBe('中危');
    });

    it('应检测到ARB与螺内酯的相互作用', () => {
      const order = createTestOrder('P004', ['坎地沙坦片', '螺内酯片']);
      const conflicts = checkOrderCompatibilityRules(order, compatibilityDatabase);

      const arbPotassiumConflict = conflicts.find(
        (c) => c.type === '药物相互作用' && c.drugs.includes('坎地沙坦片') && c.drugs.includes('螺内酯片')
      );
      expect(arbPotassiumConflict).toBeDefined();
      expect(arbPotassiumConflict?.severity).toBe('中危');
    });
  });

  describe('ACEI与ARB联用', () => {
    it('应检测到ACEI与ARB联合使用的风险', () => {
      const order = createTestOrder('P005', ['贝那普利片', '坎地沙坦片']);
      const conflicts = checkOrderCompatibilityRules(order, compatibilityDatabase);

      const aceiArbConflict = conflicts.find(
        (c) => c.type === '药物相互作用' && c.drugs.includes('贝那普利片') && c.drugs.includes('坎地沙坦片')
      );
      expect(aceiArbConflict).toBeDefined();
      expect(aceiArbConflict?.severity).toBe('中危');
    });
  });

  describe('地高辛与排钾利尿剂联用', () => {
    it('应检测到地高辛与呋塞米的相互作用', () => {
      const order = createTestOrder('P006', ['地高辛片', '呋塞米片']);
      const conflicts = checkOrderCompatibilityRules(order, compatibilityDatabase);

      expect(conflicts.length).toBeGreaterThan(0);
      const digoxinConflict = conflicts.find(
        (c) => c.drugs.includes('地高辛片') && c.drugs.includes('呋塞米片')
      );
      expect(digoxinConflict).toBeDefined();
      expect(digoxinConflict?.severity).toBe('高危');
    });

    it('应检测到地高辛与氢氯噻嗪的相互作用', () => {
      const order = createTestOrder('P007', ['地高辛片', '氢氯噻嗪片']);
      const conflicts = checkOrderCompatibilityRules(order, compatibilityDatabase);

      const digoxinConflict = conflicts.find(
        (c) => c.drugs.includes('地高辛片') && c.drugs.includes('氢氯噻嗪片')
      );
      expect(digoxinConflict).toBeDefined();
      expect(digoxinConflict?.severity).toBe('高危');
    });
  });

  describe('β受体阻滞剂相互作用', () => {
    it('应检测到美托洛尔与维拉帕米的严重相互作用', () => {
      const order = createTestOrder('P008', ['美托洛尔片', '维拉帕米片']);
      const conflicts = checkOrderCompatibilityRules(order, compatibilityDatabase);

      const conflict = conflicts.find(
        (c) => c.drugs.includes('美托洛尔片') && c.drugs.includes('维拉帕米片')
      );
      expect(conflict).toBeDefined();
      expect(conflict?.severity).toBe('高危');
    });

    it('应检测到美托洛尔与胺碘酮的严重相互作用', () => {
      const order = createTestOrder('P009', ['美托洛尔片', '胺碘酮片']);
      const conflicts = checkOrderCompatibilityRules(order, compatibilityDatabase);

      const conflict = conflicts.find(
        (c) => c.drugs.includes('美托洛尔片') && c.drugs.includes('胺碘酮片')
      );
      expect(conflict).toBeDefined();
      expect(conflict?.severity).toBe('高危');
    });
  });

  describe('他汀类相互作用', () => {
    it('应检测到阿托伐他汀与克拉霉素的严重相互作用', () => {
      const order = createTestOrder('P010', ['阿托伐他汀钙片', '克拉霉素片']);
      const conflicts = checkOrderCompatibilityRules(order, compatibilityDatabase);

      const conflict = conflicts.find(
        (c) => c.drugs.includes('阿托伐他汀钙片') && c.drugs.includes('克拉霉素片')
      );
      expect(conflict).toBeDefined();
      expect(conflict?.severity).toBe('高危');
      expect(conflict?.score).toBeGreaterThanOrEqual(85);
    });

    it('应检测到辛伐他汀与胺碘酮的相互作用', () => {
      const order = createTestOrder('P011', ['辛伐他汀片', '胺碘酮片']);
      const conflicts = checkOrderCompatibilityRules(order, compatibilityDatabase);

      const conflict = conflicts.find(
        (c) => c.drugs.includes('辛伐他汀片') && c.drugs.includes('胺碘酮片')
      );
      expect(conflict).toBeDefined();
      expect(conflict?.severity).toBe('高危');
    });
  });

  describe('氟喹诺酮与茶碱相互作用', () => {
    it('应检测到左氧氟沙星与茶碱的相互作用', () => {
      const order = createTestOrder('P012', ['左氧氟沙星片', '茶碱片']);
      const conflicts = checkOrderCompatibilityRules(order, compatibilityDatabase);

      const conflict = conflicts.find(
        (c) => c.drugs.includes('左氧氟沙星片') && c.drugs.includes('茶碱片')
      );
      expect(conflict).toBeDefined();
      expect(conflict?.severity).toBe('高危');
    });

    it('应检测到莫西沙星与茶碱的相互作用', () => {
      const order = createTestOrder('P013', ['莫西沙星片', '茶碱片']);
      const conflicts = checkOrderCompatibilityRules(order, compatibilityDatabase);

      const conflict = conflicts.find(
        (c) => c.drugs.includes('莫西沙星片') && c.drugs.includes('茶碱片')
      );
      expect(conflict).toBeDefined();
      expect(conflict?.severity).toBe('高危');
    });
  });

  describe('中药注射剂配伍', () => {
    it('应检测到清开灵与氨基糖苷类的配伍禁忌', () => {
      const order = createTestOrder('P014', ['清开灵注射液', '庆大霉素注射液']);
      const conflicts = checkOrderCompatibilityRules(order, compatibilityDatabase);

      const conflict = conflicts.find(
        (c) => c.type === '中药注射剂配伍' && c.drugs.includes('清开灵注射液')
      );
      expect(conflict).toBeDefined();
      expect(conflict?.severity).toBe('高危');
    });

    it('应检测到双黄连与头孢菌素类的配伍禁忌', () => {
      const order = createTestOrder('P015', ['双黄连注射液', '头孢克肟胶囊']);
      const conflicts = checkOrderCompatibilityRules(order, compatibilityDatabase);

      const conflict = conflicts.find(
        (c) => c.type === '中药注射剂配伍' && c.drugs.includes('双黄连注射液')
      );
      expect(conflict).toBeDefined();
      expect(conflict?.severity).toBe('高危');
    });

    it('应检测到参麦与甘露醇的配伍禁忌', () => {
      // 使用'甘露醇'来匹配数据库中的 forbiddenMix
      const order = createTestOrder('P016', ['参麦注射液', '甘露醇']);
      const conflicts = checkOrderCompatibilityRules(order, compatibilityDatabase);

      const conflict = conflicts.find(
        (c) => c.type === '中药注射剂配伍' && c.drugs.includes('参麦注射液')
      );
      expect(conflict).toBeDefined();
      expect(conflict?.severity).toBe('高危');
    });
  });

  describe('输液体外配伍', () => {
    it('应检测到碳酸氢钠与含钙溶液的配伍禁忌', () => {
      const order = createTestOrder('P017', ['碳酸氢钠注射液', '葡萄糖酸钙注射液']);
      const conflicts = checkOrderCompatibilityRules(order, compatibilityDatabase);

      const conflict = conflicts.find(
        (c) => c.type === '输液体外配伍' && c.drugs.includes('碳酸氢钠注射液')
      );
      expect(conflict).toBeDefined();
      expect(conflict?.severity).toBe('高危');
    });

    it('应检测到甘露醇与地塞米松的配伍问题', () => {
      const order = createTestOrder('P018', ['甘露醇注射液', '地塞米松磷酸钠注射液']);
      const conflicts = checkOrderCompatibilityRules(order, compatibilityDatabase);

      const conflict = conflicts.find(
        (c) => c.type === '输液体外配伍' && c.drugs.includes('甘露醇注射液')
      );
      expect(conflict).toBeDefined();
      expect(conflict?.severity).toBe('中危');
    });
  });

  describe('阿司匹林与布洛芬相互作用', () => {
    it('应检测到阿司匹林与布洛芬的相互作用', () => {
      const order = createTestOrder('P019', ['阿司匹林肠溶片', '布洛芬缓释胶囊']);
      const conflicts = checkOrderCompatibilityRules(order, compatibilityDatabase);

      const conflict = conflicts.find(
        (c) => c.drugs.includes('阿司匹林肠溶片') && c.drugs.includes('布洛芬缓释胶囊')
      );
      expect(conflict).toBeDefined();
      expect(conflict?.severity).toBe('中危');
    });
  });

  describe('糖皮质激素与NSAIDs相互作用', () => {
    it('应检测到地塞米松与布洛芬的严重相互作用', () => {
      const order = createTestOrder('P020', ['地塞米松片', '布洛芬缓释胶囊']);
      const conflicts = checkOrderCompatibilityRules(order, compatibilityDatabase);

      const conflict = conflicts.find(
        (c) => c.type === '药物相互作用' && c.drugs.includes('地塞米松片')
      );
      expect(conflict).toBeDefined();
      expect(conflict?.severity).toBe('高危');
    });
  });

  describe('无冲突场景', () => {
    it('单独使用无相互作用的药物应无冲突', () => {
      const order = createTestOrder('P021', ['氨氯地平片', '二甲双胍片']);
      const conflicts = checkOrderCompatibilityRules(order, compatibilityDatabase);

      expect(conflicts.length).toBe(0);
    });

    it('使用有相互作用但剂量安全的药物组合应报告冲突', () => {
      // 使用ACEI+ARB组合，这个有定义的相互作用
      const order = createTestOrder('P022', ['贝那普利片', '坎地沙坦片']);
      const conflicts = checkOrderCompatibilityRules(order, compatibilityDatabase);

      expect(conflicts.length).toBeGreaterThan(0);
    });
  });

  describe('多患者批量检测', () => {
    it('应对多个患者进行批量配伍禁忌检测', () => {
      const orders: Order[] = [
        createTestOrder('P023', ['华法林钠片', '阿司匹林肠溶片']), // 有冲突
        createTestOrder('P024', ['氨氯地平片']), // 无冲突
        createTestOrder('P025', ['地高辛片', '呋塞米片']), // 有冲突
      ];

      const results = checkAllOrdersCompatibilityRules(orders, compatibilityDatabase);

      expect(results.size).toBe(2); // 只有2个患者有冲突
      expect(results.has('P023')).toBe(true);
      expect(results.has('P024')).toBe(false);
      expect(results.has('P025')).toBe(true);
    });
  });

  describe('冲突统计', () => {
    it('应正确统计冲突信息', () => {
      const orders: Order[] = [
        createTestOrder('P026', ['华法林钠片', '阿司匹林肠溶片']), // 高危
        createTestOrder('P027', ['贝那普利片', '螺内酯片']), // 中危
      ];

      const results = checkAllOrdersCompatibilityRules(orders, compatibilityDatabase);
      const stats = getCompatibilityConflictStatistics(results);

      expect(stats.totalPatients).toBe(2);
      expect(stats.totalConflicts).toBeGreaterThanOrEqual(2);
      expect(stats.bySeverity['高危']).toBeGreaterThanOrEqual(1);
      expect(stats.bySeverity['中危']).toBeGreaterThanOrEqual(1);
    });
  });

  describe('冲突排序', () => {
    it('应按严重程度和评分排序冲突', () => {
      // 使用华法林钠片+阿司匹林肠溶片（高危冲突）
      const order = createTestOrder('P028', ['华法林钠片', '阿司匹林肠溶片']);
      const conflicts = checkOrderCompatibilityRules(order, compatibilityDatabase);

      // 高危冲突应该在前面
      expect(conflicts.length).toBeGreaterThan(0);
      expect(conflicts[0].severity).toBe('高危');
    });
  });

  describe('口服降糖药相互作用', () => {
    it('应检测到西格列汀与磺脲类的相互作用', () => {
      const order = createTestOrder('P029', ['西格列汀片', '格列齐特片']);
      const conflicts = checkOrderCompatibilityRules(order, compatibilityDatabase);

      const conflict = conflicts.find(
        (c) => c.drugs.includes('西格列汀片') && c.drugs.includes('格列齐特片')
      );
      expect(conflict).toBeDefined();
      expect(conflict?.severity).toBe('中危');
    });
  });

  describe('华法林与NSAIDs相互作用', () => {
    it('应检测到华法林与布洛芬的严重相互作用', () => {
      const order = createTestOrder('P030', ['华法林钠片', '布洛芬缓释胶囊']);
      const conflicts = checkOrderCompatibilityRules(order, compatibilityDatabase);

      const conflict = conflicts.find(
        (c) => c.drugs.includes('华法林钠片') && c.drugs.includes('布洛芬缓释胶囊')
      );
      expect(conflict).toBeDefined();
      expect(conflict?.severity).toBe('高危');
    });
  });

  describe('5-HT3受体拮抗剂重复使用', () => {
    it('应检测到两种5-HT3受体拮抗剂的重复使用', () => {
      const order = createTestOrder('P031', ['帕洛诺司琼注射液', '昂丹司琼注射液']);
      const conflicts = checkOrderCompatibilityRules(order, compatibilityDatabase);

      const conflict = conflicts.find(
        (c) => c.type === '药物相互作用' &&
          c.drugs.includes('帕洛诺司琼注射液') &&
          c.drugs.includes('昂丹司琼注射液')
      );
      expect(conflict).toBeDefined();
      expect(conflict?.severity).toBe('低危');
    });
  });

  describe('多巴胺与阿拉明配伍禁忌', () => {
    it('应检测到多巴胺与阿拉明的配伍禁忌', () => {
      const order = createTestOrder('P032', ['多巴胺注射液', '阿拉明注射液']);
      const conflicts = checkOrderCompatibilityRules(order, compatibilityDatabase);

      const conflict = conflicts.find(
        (c) => c.drugs.includes('多巴胺注射液') && c.drugs.includes('阿拉明注射液')
      );
      expect(conflict).toBeDefined();
      expect(conflict?.severity).toBe('高危');
    });
  });

  describe('边界情况', () => {
    it('空医嘱列表应返回空冲突', () => {
      const order: Order = {
        patientId: 'P033',
        patientName: '测试患者',
        gender: '男',
        age: 60,
        department: '心内科',
        doctor: '张医生',
        admissionDate: '2024-01-01',
        orders: [],
      };

      const conflicts = checkOrderCompatibilityRules(order, compatibilityDatabase);
      expect(conflicts.length).toBe(0);
    });

    it('不存在的药物组合应不报告冲突', () => {
      const order = createTestOrder('P034', ['虚拟药品A', '虚拟药品B']);
      const conflicts = checkOrderCompatibilityRules(order, compatibilityDatabase);
      // 数据库中没有这些药物的记录，不应该有冲突
      expect(conflicts.length).toBe(0);
    });
  });
});
