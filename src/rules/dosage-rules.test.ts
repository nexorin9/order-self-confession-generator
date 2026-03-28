/**
 * 剂量冲突检测规则引擎 - 单元测试
 */

import {
  checkSingleOrderDosageRules,
  checkOrderDosageRules,
  checkAllOrdersDosageRules,
  calculateDailyDose,
  normalizeToMg,
  getConflictStatistics,
  loadDosageThresholdsSync,
} from './dosage-rules.js';
import { Order, OrderItem } from '../types/order.js';

// 加载阈值数据
const thresholds = loadDosageThresholdsSync();

describe('剂量规则引擎', () => {
  describe('calculateDailyDose', () => {
    it('应正确计算每日剂量 - qd', () => {
      const item: OrderItem = {
        orderId: '1',
        drugName: '硝苯地平控释片',
        dosage: 30,
        unit: 'mg',
        frequency: 'qd',
        route: '口服',
        startTime: '2024-01-01 08:00',
        endTime: '2024-01-07 08:00',
        department: '心内科',
        doctor: '张三',
      };
      expect(calculateDailyDose(item)).toBe(30);
    });

    it('应正确计算每日剂量 - bid', () => {
      const item: OrderItem = {
        orderId: '2',
        drugName: '二甲双胍片',
        dosage: 500,
        unit: 'mg',
        frequency: 'bid',
        route: '口服',
        startTime: '2024-01-01 08:00',
        endTime: '2024-01-07 08:00',
        department: '内分泌科',
        doctor: '李四',
      };
      expect(calculateDailyDose(item)).toBe(1000);
    });

    it('应正确计算每日剂量 - tid', () => {
      const item: OrderItem = {
        orderId: '3',
        drugName: '甲钴胺片',
        dosage: 0.5,
        unit: 'mg',
        frequency: 'tid',
        route: '口服',
        startTime: '2024-01-01 08:00',
        endTime: '2024-01-07 08:00',
        department: '神经内科',
        doctor: '王五',
      };
      expect(calculateDailyDose(item)).toBe(1.5);
    });

    it('应正确计算每日剂量 - q12h', () => {
      const item: OrderItem = {
        orderId: '4',
        drugName: '曲马多缓释片',
        dosage: 100,
        unit: 'mg',
        frequency: 'q12h',
        route: '口服',
        startTime: '2024-01-01 08:00',
        endTime: '2024-01-07 08:00',
        department: '疼痛科',
        doctor: '赵六',
      };
      expect(calculateDailyDose(item)).toBe(200);
    });
  });

  describe('normalizeToMg', () => {
    it('应正确转换 mg 单位', () => {
      expect(normalizeToMg(50, 'mg')).toBe(50);
    });

    it('应正确转换 g 到 mg', () => {
      expect(normalizeToMg(0.05, 'g')).toBe(50);
    });

    it('应正确转换 μg 到 mg', () => {
      expect(normalizeToMg(100, 'μg')).toBe(0.1);
    });

    it('应正确处理 L 到 ml', () => {
      expect(normalizeToMg(0.5, 'L')).toBe(500);
    });
  });

  describe('单药品剂量超限检测', () => {
    it('应检测到超剂量使用', () => {
      const item: OrderItem = {
        orderId: '1',
        drugName: '硝苯地平控释片',
        dosage: 90,
        unit: 'mg',
        frequency: 'qd',
        route: '口服',
        startTime: '2024-01-01 08:00',
        endTime: '2024-01-07 08:00',
        department: '心内科',
        doctor: '张三',
      };
      const conflicts = checkSingleOrderDosageRules(item, thresholds);
      expect(conflicts.length).toBeGreaterThan(0);
      expect(conflicts[0].type).toBe('单药品超限');
    });

    it('应通过正常剂量', () => {
      const item: OrderItem = {
        orderId: '1',
        drugName: '硝苯地平控释片',
        dosage: 30,
        unit: 'mg',
        frequency: 'qd',
        route: '口服',
        startTime: '2024-01-01 08:00',
        endTime: '2024-01-07 08:00',
        department: '心内科',
        doctor: '张三',
      };
      const conflicts = checkSingleOrderDosageRules(item, thresholds);
      expect(conflicts.length).toBe(0);
    });

    it('应检测到bid频次导致超剂量', () => {
      const item: OrderItem = {
        orderId: '1',
        drugName: '氨氯地平片',
        dosage: 10,
        unit: 'mg',
        frequency: 'bid',
        route: '口服',
        startTime: '2024-01-01 08:00',
        endTime: '2024-01-07 08:00',
        department: '心内科',
        doctor: '张三',
      };
      const conflicts = checkSingleOrderDosageRules(item, thresholds);
      expect(conflicts.length).toBeGreaterThan(0);
      expect(conflicts[0].type).toBe('单药品超限');
    });

    it('应检测到美托洛尔超剂量', () => {
      const item: OrderItem = {
        orderId: '1',
        drugName: '美托洛尔片',
        dosage: 100,
        unit: 'mg',
        frequency: 'tid',
        route: '口服',
        startTime: '2024-01-01 08:00',
        endTime: '2024-01-07 08:00',
        department: '心内科',
        doctor: '张三',
      };
      const conflicts = checkSingleOrderDosageRules(item, thresholds);
      expect(conflicts.length).toBeGreaterThan(0);
      expect(conflicts[0].type).toBe('单药品超限');
      // 100mg tid = 300mg/日，超过200mg/日最大剂量，但未超过2倍，故为中危
      expect(conflicts[0].severity).toBe('中危');
    });
  });

  describe('同类药品累积检测', () => {
    it('应检测到多种ACEI类降压药联用', () => {
      const order: Order = {
        patientId: 'P001',
        patientName: '张三',
        gender: '男',
        age: 65,
        department: '心内科',
        doctor: '李四',
        admissionDate: '2024-01-01',
        orders: [
          {
            orderId: '1',
            drugName: '贝那普利片',
            dosage: 10,
            unit: 'mg',
            frequency: 'qd',
            route: '口服',
            startTime: '2024-01-01 08:00',
            department: '心内科',
            doctor: '李四',
          },
          {
            orderId: '2',
            drugName: '培哚普利片',
            dosage: 4,
            unit: 'mg',
            frequency: 'qd',
            route: '口服',
            startTime: '2024-01-01 08:00',
            department: '肾内科',
            doctor: '王五',
          },
        ],
      };
      const conflicts = checkOrderDosageRules(order, thresholds);
      const cumulativeConflicts = conflicts.filter((c) => c.type === '同类药品累积');
      expect(cumulativeConflicts.length).toBeGreaterThan(0);
    });

    it('应检测到多种他汀类药物联用', () => {
      const order: Order = {
        patientId: 'P002',
        patientName: '李四',
        gender: '女',
        age: 70,
        department: '内分泌科',
        doctor: '赵六',
        admissionDate: '2024-01-01',
        orders: [
          {
            orderId: '1',
            drugName: '阿托伐他汀钙片',
            dosage: 20,
            unit: 'mg',
            frequency: 'qd',
            route: '口服',
            startTime: '2024-01-01 08:00',
            department: '内分泌科',
            doctor: '赵六',
          },
          {
            orderId: '2',
            drugName: '瑞舒伐他汀钙片',
            dosage: 10,
            unit: 'mg',
            frequency: 'qd',
            route: '口服',
            startTime: '2024-01-01 08:00',
            department: '内分泌科',
            doctor: '赵六',
          },
        ],
      };
      const conflicts = checkOrderDosageRules(order, thresholds);
      const cumulativeConflicts = conflicts.filter((c) => c.type === '同类药品累积');
      expect(cumulativeConflicts.length).toBeGreaterThan(0);
    });

    it('应通过正常的多种不同类降压药联用', () => {
      const order: Order = {
        patientId: 'P003',
        patientName: '王五',
        gender: '男',
        age: 60,
        department: '心内科',
        doctor: '李四',
        admissionDate: '2024-01-01',
        orders: [
          {
            orderId: '1',
            drugName: '贝那普利片',
            dosage: 10,
            unit: 'mg',
            frequency: 'qd',
            route: '口服',
            startTime: '2024-01-01 08:00',
            department: '心内科',
            doctor: '李四',
          },
          {
            orderId: '2',
            drugName: '硝苯地平控释片',
            dosage: 30,
            unit: 'mg',
            frequency: 'qd',
            route: '口服',
            startTime: '2024-01-01 08:00',
            department: '心内科',
            doctor: '李四',
          },
          {
            orderId: '3',
            drugName: '美托洛尔片',
            dosage: 25,
            unit: 'mg',
            frequency: 'bid',
            route: '口服',
            startTime: '2024-01-01 08:00',
            department: '心内科',
            doctor: '李四',
          },
        ],
      };
      const conflicts = checkOrderDosageRules(order, thresholds);
      const cumulativeConflicts = conflicts.filter((c) => c.type === '同类药品累积');
      expect(cumulativeConflicts.length).toBe(0);
    });
  });

  describe('剂量单位混淆检测', () => {
    it('应检测到硝苯地平 g vs mg 单位混淆', () => {
      const item: OrderItem = {
        orderId: '1',
        drugName: '硝苯地平控释片',
        dosage: 5,
        unit: 'g',
        frequency: 'qd',
        route: '口服',
        startTime: '2024-01-01 08:00',
        endTime: '2024-01-07 08:00',
        department: '心内科',
        doctor: '张三',
      };
      const conflicts = checkSingleOrderDosageRules(item, thresholds);
      expect(conflicts.length).toBeGreaterThan(0);
      expect(conflicts[0].type).toBe('单位混淆');
    });
  });

  describe('checkAllOrdersDosageRules', () => {
    it('应对多个患者进行剂量规则检测', () => {
      const orders: Order[] = [
        {
          patientId: 'P001',
          patientName: '张三',
          gender: '男',
          age: 65,
          department: '心内科',
          doctor: '李四',
          admissionDate: '2024-01-01',
          orders: [
            {
              orderId: '1',
              drugName: '贝那普利片',
              dosage: 10,
              unit: 'mg',
              frequency: 'qd',
              route: '口服',
              startTime: '2024-01-01 08:00',
              department: '心内科',
              doctor: '李四',
            },
          ],
        },
        {
          patientId: 'P002',
          patientName: '李四',
          gender: '女',
          age: 70,
          department: '内分泌科',
          doctor: '赵六',
          admissionDate: '2024-01-01',
          orders: [
            {
              orderId: '1',
              drugName: '阿托伐他汀钙片',
              dosage: 20,
              unit: 'mg',
              frequency: 'qd',
              route: '口服',
              startTime: '2024-01-01 08:00',
              department: '内分泌科',
              doctor: '赵六',
            },
            {
              orderId: '2',
              drugName: '瑞舒伐他汀钙片',
              dosage: 10,
              unit: 'mg',
              frequency: 'qd',
              route: '口服',
              startTime: '2024-01-01 08:00',
              department: '内分泌科',
              doctor: '赵六',
            },
          ],
        },
      ];
      const results = checkAllOrdersDosageRules(orders, thresholds);
      expect(results.size).toBe(1);
      expect(results.has('P002')).toBe(true);
    });
  });

  describe('getConflictStatistics', () => {
    it('应正确统计冲突信息', () => {
      const orders: Order[] = [
        {
          patientId: 'P001',
          patientName: '张三',
          gender: '男',
          age: 65,
          department: '心内科',
          doctor: '李四',
          admissionDate: '2024-01-01',
          orders: [
            {
              orderId: '1',
              drugName: '贝那普利片',
              dosage: 10,
              unit: 'mg',
              frequency: 'qd',
              route: '口服',
              startTime: '2024-01-01 08:00',
              department: '心内科',
              doctor: '李四',
            },
            {
              orderId: '2',
              drugName: '培哚普利片',
              dosage: 4,
              unit: 'mg',
              frequency: 'qd',
              route: '口服',
              startTime: '2024-01-01 08:00',
              department: '肾内科',
              doctor: '王五',
            },
          ],
        },
      ];
      const results = checkAllOrdersDosageRules(orders, thresholds);
      const stats = getConflictStatistics(results);
      expect(stats.totalPatients).toBe(1);
      expect(stats.totalConflicts).toBeGreaterThan(0);
    });
  });
});