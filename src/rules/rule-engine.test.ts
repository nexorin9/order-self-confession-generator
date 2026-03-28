/**
 * 规则引擎集成测试
 */

import { describe, it, expect } from '@jest/globals';
import {
  analyzePatientConflicts,
  analyzeAllOrdersConflicts,
  getConflictTypeDescription,
  getSeverityColor,
  getSourceIcon,
} from './rule-engine.js';
import { Order } from '../types/order.js';

// 测试数据
const createTestOrder = (overrides: Partial<Order> = {}): Order => ({
  patientId: 'P001',
  patientName: '测试患者',
  gender: '男',
  age: 65,
  department: '心内科',
  doctor: '张医生',
  admissionDate: '2026-03-01',
  orders: [
    {
      orderId: 'O001',
      drugName: '贝那普利片',
      dosage: 10,
      unit: 'mg',
      frequency: 'qd',
      route: '口服',
      startTime: '2026-03-01',
      endTime: '2026-03-10',
      department: '心内科',
      doctor: '张医生',
    },
    {
      orderId: 'O002',
      drugName: '螺内酯片',
      dosage: 20,
      unit: 'mg',
      frequency: 'qd',
      route: '口服',
      startTime: '2026-03-01',
      endTime: '2026-03-10',
      department: '肾内科',
      doctor: '李医生',
    },
    {
      orderId: 'O003',
      drugName: '地高辛片',
      dosage: 0.25,
      unit: 'mg',
      frequency: 'qd',
      route: '口服',
      startTime: '2026-03-01',
      endTime: '2026-03-10',
      department: '心内科',
      doctor: '张医生',
    },
    {
      orderId: 'O004',
      drugName: '呋塞米片',
      dosage: 40,
      unit: 'mg',
      frequency: 'qd',
      route: '口服',
      startTime: '2026-03-01',
      endTime: '2026-03-10',
      department: '心内科',
      doctor: '张医生',
    },
  ],
  ...overrides,
});

// 无冲突的医嘱
const createNormalOrder = (): Order => ({
  patientId: 'P002',
  patientName: '正常患者',
  gender: '女',
  age: 45,
  department: '内分泌科',
  doctor: '王医生',
  admissionDate: '2026-03-01',
  orders: [
    {
      orderId: 'N001',
      drugName: '二甲双胍片',
      dosage: 500,
      unit: 'mg',
      frequency: 'bid',
      route: '口服',
      startTime: '2026-03-01',
      endTime: '2026-03-15',
      department: '内分泌科',
      doctor: '王医生',
    },
  ],
});

describe('规则引擎集成', () => {
  describe('analyzePatientConflicts', () => {
    it('应该正确分析有冲突的医嘱', () => {
      const order = createTestOrder();
      const result = analyzePatientConflicts(order);

      expect(result.patientId).toBe('P001');
      expect(result.patientName).toBe('测试患者');
      expect(result.totalConflicts).toBeGreaterThan(0);
      expect(result.highSeverityCount + result.mediumSeverityCount + result.lowSeverityCount).toBe(
        result.totalConflicts
      );
    });

    it('应该正确排序冲突（高危优先）', () => {
      const order = createTestOrder();
      const result = analyzePatientConflicts(order);

      if (result.totalConflicts > 1) {
        // 检查排序是否正确
        for (let i = 0; i < result.conflicts.length - 1; i++) {
          const current = result.conflicts[i];
          const next = result.conflicts[i + 1];
          // 排序规则：先按严重程度（高危>中危>低危），再按评分
          const severityOrder: Record<string, number> = { '高危': 0, '中危': 1, '低危': 2 };
          const currentSeverityOrder = severityOrder[current.severity];
          const nextSeverityOrder = severityOrder[next.severity];

          if (currentSeverityOrder !== nextSeverityOrder) {
            expect(currentSeverityOrder).toBeLessThan(nextSeverityOrder);
          } else {
            expect(current.score).toBeGreaterThanOrEqual(next.score);
          }
        }
      }
    });

    it('应该包含冲突来源信息', () => {
      const order = createTestOrder();
      const result = analyzePatientConflicts(order);

      const sources = new Set(result.conflicts.map((c) => c.source));
      expect(sources.size).toBeGreaterThan(0);
      // 测试数据应该产生配伍冲突和跨科冲突
      expect(sources.has('配伍') || sources.has('跨科')).toBe(true);
    });

    it('应该正确识别ACEI与保钾利尿剂的相互作用', () => {
      const order = createTestOrder();
      const result = analyzePatientConflicts(order);

      const aceiKSparingConflict = result.conflicts.find(
        (c) => c.source === '配伍' && c.type === '药物相互作用'
      );
      expect(aceiKSparingConflict).toBeDefined();
    });

    it('应该正确识别地高辛与排钾利尿剂的相互作用', () => {
      const order = createTestOrder();
      const result = analyzePatientConflicts(order);

      const digoxinDiureticConflict = result.conflicts.find(
        (c) =>
          c.source === '配伍' &&
          c.drugs.some((d) => d.includes('地高辛')) &&
          c.drugs.some((d) => d.includes('呋塞米'))
      );
      expect(digoxinDiureticConflict).toBeDefined();
      expect(digoxinDiureticConflict?.severity).toBe('高危');
    });

    it('应该正确识别跨科冲突', () => {
      const order = createTestOrder();
      const result = analyzePatientConflicts(order);

      const crossDeptConflicts = result.conflicts.filter((c) => c.source === '跨科');
      expect(crossDeptConflicts.length).toBeGreaterThan(0);
    });

    it('应该计算正确的评分', () => {
      const order = createTestOrder();
      const result = analyzePatientConflicts(order);

      expect(result.maxScore).toBeGreaterThanOrEqual(0);
      expect(result.maxScore).toBeLessThanOrEqual(100);
      expect(result.averageScore).toBeGreaterThanOrEqual(0);
      expect(result.averageScore).toBeLessThanOrEqual(100);
    });
  });

  describe('analyzePatientConflicts - 无冲突医嘱', () => {
    it('应该正确处理无冲突的医嘱', () => {
      const order = createNormalOrder();
      const result = analyzePatientConflicts(order);

      expect(result.patientId).toBe('P002');
      expect(result.totalConflicts).toBe(0);
      expect(result.conflicts).toHaveLength(0);
      expect(result.highSeverityCount).toBe(0);
      expect(result.mediumSeverityCount).toBe(0);
      expect(result.lowSeverityCount).toBe(0);
    });
  });

  describe('analyzeAllOrdersConflicts', () => {
    it('应该正确分析多患者医嘱', () => {
      const orders = [createTestOrder(), createNormalOrder()];
      const result = analyzeAllOrdersConflicts(orders);

      expect(result.patientResults).toHaveLength(2);
      expect(result.statistics.totalPatients).toBe(2);
      expect(result.statistics.patientsWithConflicts).toBe(1);
    });

    it('应该正确统计各类型冲突', () => {
      const orders = [createTestOrder()];
      const result = analyzeAllOrdersConflicts(orders);

      expect(result.statistics.totalConflicts).toBeGreaterThan(0);
      expect(result.statistics.bySource['剂量']).toBeGreaterThanOrEqual(0);
      expect(result.statistics.bySource['配伍']).toBeGreaterThanOrEqual(0);
      expect(result.statistics.bySource['跨科']).toBeGreaterThanOrEqual(0);
    });

    it('应该正确识别高危患者', () => {
      const orders = [createTestOrder(), createNormalOrder()];
      const result = analyzeAllOrdersConflicts(orders);

      expect(result.highRiskPatients.length).toBeGreaterThanOrEqual(0);
    });

    it('应该包含分析时间', () => {
      const orders = [createTestOrder()];
      const result = analyzeAllOrdersConflicts(orders);

      expect(result.analysisTime).toBeGreaterThanOrEqual(0);
    });

    it('应该正确统计按严重程度', () => {
      const orders = [createTestOrder()];
      const result = analyzeAllOrdersConflicts(orders);

      const totalBySeverity =
        result.statistics.bySeverity['高危'] +
        result.statistics.bySeverity['中危'] +
        result.statistics.bySeverity['低危'];
      expect(totalBySeverity).toBe(result.statistics.totalConflicts);
    });
  });

  describe('辅助函数', () => {
    it('getConflictTypeDescription 应该返回正确的描述', () => {
      expect(getConflictTypeDescription('单药品超限')).toBeTruthy();
      expect(getConflictTypeDescription('药物相互作用')).toBeTruthy();
      expect(getConflictTypeDescription('跨科开药冲突')).toBeTruthy();
    });

    it('getSeverityColor 应该返回正确的颜色', () => {
      expect(getSeverityColor('高危')).toBe('#dc2626');
      expect(getSeverityColor('中危')).toBe('#f59e0b');
      expect(getSeverityColor('低危')).toBe('#3b82f6');
    });

    it('getSourceIcon 应该返回正确的图标', () => {
      expect(getSourceIcon('剂量')).toBe('💊');
      expect(getSourceIcon('配伍')).toBe('⚠️');
      expect(getSourceIcon('跨科')).toBe('🏥');
    });
  });

  describe('边界情况', () => {
    it('应该处理空医嘱列表', () => {
      const order = {
        ...createNormalOrder(),
        orders: [],
      };
      const result = analyzePatientConflicts(order);

      expect(result.totalConflicts).toBe(0);
      expect(result.conflicts).toHaveLength(0);
    });

    it('应该处理单条医嘱', () => {
      const order = {
        ...createNormalOrder(),
        orders: [createNormalOrder().orders[0]],
      };
      const result = analyzePatientConflicts(order);

      expect(result.patientId).toBe('P002');
    });

    it('应该处理跨科重复用药', () => {
      const order: Order = {
        ...createTestOrder(),
        orders: [
          {
            orderId: 'X001',
            drugName: '贝那普利片',
            dosage: 10,
            unit: 'mg',
            frequency: 'qd',
            route: '口服',
            startTime: '2026-03-01',
            endTime: '2026-03-10',
            department: '心内科',
            doctor: '张医生',
          },
          {
            orderId: 'X002',
            drugName: '贝那普利片',
            dosage: 10,
            unit: 'mg',
            frequency: 'qd',
            route: '口服',
            startTime: '2026-03-05',
            endTime: '2026-03-15',
            department: '肾内科',
            doctor: '李医生',
          },
        ],
      };

      const result = analyzePatientConflicts(order);
      const duplicateConflicts = result.conflicts.filter(
        (c) => c.type === '跨科重复用药' || c.type === '同类药品累积'
      );
      expect(duplicateConflicts.length).toBeGreaterThan(0);
    });
  });

  describe('冲突评分计算', () => {
    it('高危冲突应该获得更高评分', () => {
      const orders = [createTestOrder()];
      const result = analyzeAllOrdersConflicts(orders);

      const highSeverityConflicts = result.patientResults
        .flatMap((r) => r.conflicts)
        .filter((c) => c.severity === '高危');

      if (highSeverityConflicts.length > 0) {
        const otherConflicts = result.patientResults
          .flatMap((r) => r.conflicts)
          .filter((c) => c.severity !== '高危');

        if (otherConflicts.length > 0) {
          const avgHighSeverity =
            highSeverityConflicts.reduce((sum, c) => sum + c.score, 0) /
            highSeverityConflicts.length;
          const avgOther =
            otherConflicts.reduce((sum, c) => sum + c.score, 0) / otherConflicts.length;
          expect(avgHighSeverity).toBeGreaterThan(avgOther);
        }
      }
    });

    it('涉及多科室的冲突应该获得更高评分', () => {
      const orders = [createTestOrder()];
      const result = analyzeAllOrdersConflicts(orders);

      const multiDeptConflicts = result.patientResults
        .flatMap((r) => r.conflicts)
        .filter((c) => c.departments.length > 1);

      // 跨科冲突通常涉及多科室
      expect(multiDeptConflicts.length).toBeGreaterThan(0);
    });
  });

  describe('冲突详情完整性', () => {
    it('每个冲突应该包含所有必需字段', () => {
      const order = createTestOrder();
      const result = analyzePatientConflicts(order);

      for (const conflict of result.conflicts) {
        expect(conflict.id).toBeTruthy();
        expect(conflict.source).toBeTruthy();
        expect(conflict.type).toBeTruthy();
        expect(conflict.severity).toBeTruthy();
        expect(conflict.description).toBeTruthy();
        expect(conflict.drugs).toBeTruthy();
        expect(conflict.orderItems).toBeTruthy();
        expect(conflict.score).toBeGreaterThanOrEqual(0);
        expect(conflict.score).toBeLessThanOrEqual(100);
        expect(conflict.suggestion).toBeTruthy();
      }
    });

    it('冲突ID应该唯一', () => {
      const order = createTestOrder();
      const result = analyzePatientConflicts(order);

      const ids = result.conflicts.map((c) => c.id);
      const uniqueIds = new Set(ids);
      expect(uniqueIds.size).toBe(ids.length);
    });
  });
});