/**
 * 跨科冲突检测规则引擎 - 单元测试
 */

import {
  checkOrderCrossDeptRules,
  checkAllOrdersCrossDeptRules,
  getCrossDeptConflictStatistics,
} from './cross-dept-rules.js';
import { Order } from '../types/order.js';

describe('跨科冲突检测规则引擎', () => {
  describe('跨科开药冲突检测', () => {
    it('应检测心内科与肾内科同时开具影响肾功能药物的冲突', () => {
      const order: Order = {
        patientId: 'P001',
        patientName: '张三',
        gender: '男',
        age: 65,
        department: '心内科',
        doctor: '李主任',
        admissionDate: '2026-03-15',
        orders: [
          {
            orderId: 'O001',
            drugName: '地高辛片',
            dosage: 0.25,
            unit: 'mg',
            frequency: 'qd',
            route: '口服',
            startTime: '2026-03-15 08:00',
            department: '心内科',
            doctor: '李主任',
          },
          {
            orderId: 'O002',
            drugName: '呋塞米片',
            dosage: 20,
            unit: 'mg',
            frequency: 'qd',
            route: '口服',
            startTime: '2026-03-15 08:00',
            department: '肾内科',
            doctor: '王主任',
          },
        ],
      };

      const conflicts = checkOrderCrossDeptRules(order);
      const crossDeptConflicts = conflicts.filter(
        (c) => c.type === '跨科开药冲突'
      );

      expect(crossDeptConflicts.length).toBeGreaterThan(0);
      expect(crossDeptConflicts[0].departments).toContain('心内科');
      expect(crossDeptConflicts[0].departments).toContain('肾内科');
    });

    it('应检测心内科与消化内科同时开具抗凝药的冲突', () => {
      const order: Order = {
        patientId: 'P002',
        patientName: '李四',
        gender: '女',
        age: 72,
        department: '心内科',
        doctor: '赵主任',
        admissionDate: '2026-03-20',
        orders: [
          {
            orderId: 'O003',
            drugName: '阿司匹林肠溶片',
            dosage: 100,
            unit: 'mg',
            frequency: 'qd',
            route: '口服',
            startTime: '2026-03-20 08:00',
            department: '心内科',
            doctor: '赵主任',
          },
          {
            orderId: 'O004',
            drugName: '阿司匹林肠溶片',
            dosage: 100,
            unit: 'mg',
            frequency: 'qd',
            route: '口服',
            startTime: '2026-03-20 08:00',
            department: '消化内科',
            doctor: '周主任',
          },
        ],
      };

      const conflicts = checkOrderCrossDeptRules(order);
      const anticoagulantConflicts = conflicts.filter(
        (c) => c.description.includes('抗凝') || c.description.includes('抗血小板')
      );

      expect(anticoagulantConflicts.length).toBeGreaterThan(0);
      expect(anticoagulantConflicts[0].severity).toBe('高危');
    });

    it('应检测内分泌科与心内科二甲双胍与β受体阻滞剂的相互作用', () => {
      const order: Order = {
        patientId: 'P003',
        patientName: '王五',
        gender: '男',
        age: 58,
        department: '内分泌科',
        doctor: '孙主任',
        admissionDate: '2026-03-21',
        orders: [
          {
            orderId: 'O005',
            drugName: '二甲双胍片',
            dosage: 500,
            unit: 'mg',
            frequency: 'bid',
            route: '口服',
            startTime: '2026-03-21 08:00',
            department: '内分泌科',
            doctor: '孙主任',
          },
          {
            orderId: 'O006',
            drugName: '美托洛尔片',
            dosage: 50,
            unit: 'mg',
            frequency: 'qd',
            route: '口服',
            startTime: '2026-03-21 08:00',
            department: '心内科',
            doctor: '郑主任',
          },
        ],
      };

      const conflicts = checkOrderCrossDeptRules(order);
      const interactionConflicts = conflicts.filter(
        (c) => c.type === '跨科开药冲突'
      );

      expect(interactionConflicts.length).toBeGreaterThan(0);
      expect(interactionConflicts[0].severity).toBe('低危');
    });
  });

  describe('跨科重复用药检测', () => {
    it('应检测同一药品被不同科室重复开具', () => {
      const order: Order = {
        patientId: 'P004',
        patientName: '赵六',
        gender: '女',
        age: 55,
        department: '心内科',
        doctor: '吴主任',
        admissionDate: '2026-03-22',
        orders: [
          {
            orderId: 'O007',
            drugName: '硝苯地平控释片',
            dosage: 30,
            unit: 'mg',
            frequency: 'qd',
            route: '口服',
            startTime: '2026-03-22 08:00',
            department: '心内科',
            doctor: '吴主任',
          },
          {
            orderId: 'O008',
            drugName: '硝苯地平控释片',
            dosage: 30,
            unit: 'mg',
            frequency: 'qd',
            route: '口服',
            startTime: '2026-03-22 08:00',
            department: '肾内科',
            doctor: '周主任',
          },
        ],
      };

      const conflicts = checkOrderCrossDeptRules(order);
      const duplicateConflicts = conflicts.filter(
        (c) => c.type === '跨科重复用药'
      );

      expect(duplicateConflicts.length).toBeGreaterThan(0);
      expect(duplicateConflicts[0].departments).toContain('心内科');
      expect(duplicateConflicts[0].departments).toContain('肾内科');
    });

    it('应检测同类药物被不同科室开具', () => {
      const order: Order = {
        patientId: 'P005',
        patientName: '孙七',
        gender: '男',
        age: 68,
        department: '骨科',
        doctor: '郑主任',
        admissionDate: '2026-03-23',
        orders: [
          {
            orderId: 'O009',
            drugName: '布洛芬缓释胶囊',
            dosage: 300,
            unit: 'mg',
            frequency: 'bid',
            route: '口服',
            startTime: '2026-03-23 08:00',
            department: '骨科',
            doctor: '郑主任',
          },
          {
            orderId: 'O010',
            drugName: '布洛芬缓释胶囊',
            dosage: 300,
            unit: 'mg',
            frequency: 'bid',
            route: '口服',
            startTime: '2026-03-23 08:00',
            department: '风湿科',
            doctor: '冯主任',
          },
        ],
      };

      const conflicts = checkOrderCrossDeptRules(order);
      const duplicateConflicts = conflicts.filter(
        (c) => c.type === '跨科重复用药'
      );

      expect(duplicateConflicts.length).toBeGreaterThan(0);
      // 布洛芬缓释胶囊被骨科和风湿科同时开具
    });
  });

  describe('跨科疗程冲突检测', () => {
    it('应检测同一药品多科使用且疗程重叠', () => {
      const order: Order = {
        patientId: 'P006',
        patientName: '周八',
        gender: '男',
        age: 52,
        department: '骨科',
        doctor: '陈主任',
        admissionDate: '2026-03-24',
        orders: [
          {
            orderId: 'O011',
            drugName: '布洛芬缓释胶囊',
            dosage: 300,
            unit: 'mg',
            frequency: 'bid',
            route: '口服',
            startTime: '2026-03-24 08:00',
            endTime: '2026-03-30',
            department: '骨科',
            doctor: '陈主任',
          },
          {
            orderId: 'O012',
            drugName: '布洛芬缓释胶囊',
            dosage: 300,
            unit: 'mg',
            frequency: 'bid',
            route: '口服',
            startTime: '2026-03-26 08:00',
            endTime: '2026-04-01',
            department: '风湿科',
            doctor: '冯主任',
          },
        ],
      };

      const conflicts = checkOrderCrossDeptRules(order);
      const durationConflicts = conflicts.filter(
        (c) => c.type === '跨科疗程冲突'
      );

      expect(durationConflicts.length).toBeGreaterThan(0);
      expect(durationConflicts[0].description).toContain('重叠');
    });

    it('应检测阿片类药物多科使用的高风险', () => {
      const order: Order = {
        patientId: 'P007',
        patientName: '吴九',
        gender: '女',
        age: 45,
        department: '肿瘤科',
        doctor: '林主任',
        admissionDate: '2026-03-25',
        orders: [
          {
            orderId: 'O013',
            drugName: '曲马多缓释片',
            dosage: 100,
            unit: 'mg',
            frequency: 'bid',
            route: '口服',
            startTime: '2026-03-25 08:00',
            department: '肿瘤科',
            doctor: '林主任',
          },
          {
            orderId: 'O014',
            drugName: '曲马多缓释片',
            dosage: 100,
            unit: 'mg',
            frequency: 'bid',
            route: '口服',
            startTime: '2026-03-25 08:00',
            department: '疼痛科',
            doctor: '潘主任',
          },
        ],
      };

      const conflicts = checkOrderCrossDeptRules(order);
      const opioidConflicts = conflicts.filter(
        (c) => c.drugs.some((d) => d.includes('曲马多'))
      );

      expect(opioidConflicts.length).toBeGreaterThan(0);
      expect(opioidConflicts[0].severity).toBe('高危');
    });
  });

  describe('无冲突场景', () => {
    it('单一科室的医嘱应不产生跨科冲突', () => {
      const order: Order = {
        patientId: 'P008',
        patientName: '郑十',
        gender: '男',
        age: 35,
        department: '呼吸内科',
        doctor: '孙主任',
        admissionDate: '2026-03-26',
        orders: [
          {
            orderId: 'O015',
            drugName: '头孢呋辛酯片',
            dosage: 500,
            unit: 'mg',
            frequency: 'bid',
            route: '口服',
            startTime: '2026-03-26 08:00',
            endTime: '2026-03-30',
            department: '呼吸内科',
            doctor: '孙主任',
          },
          {
            orderId: 'O016',
            drugName: '左氧氟沙星片',
            dosage: 500,
            unit: 'mg',
            frequency: 'qd',
            route: '口服',
            startTime: '2026-03-26 08:00',
            endTime: '2026-03-30',
            department: '呼吸内科',
            doctor: '孙主任',
          },
        ],
      };

      const conflicts = checkOrderCrossDeptRules(order);

      // 呼吸内科单独使用抗生素，不应产生跨科冲突
      const crossDeptConflicts = conflicts.filter(
        (c) => c.type === '跨科开药冲突' || c.type === '跨科重复用药' || c.type === '跨科疗程冲突'
      );
      expect(crossDeptConflicts.length).toBe(0);
    });

    it('不同科室使用不同类药物不应产生冲突', () => {
      const order: Order = {
        patientId: 'P009',
        patientName: '冯十一',
        gender: '女',
        age: 62,
        department: '内分泌科',
        doctor: '赵主任',
        admissionDate: '2026-03-27',
        orders: [
          {
            orderId: 'O017',
            drugName: '二甲双胍片',
            dosage: 500,
            unit: 'mg',
            frequency: 'bid',
            route: '口服',
            startTime: '2026-03-27 08:00',
            department: '内分泌科',
            doctor: '赵主任',
          },
          {
            orderId: 'O018',
            drugName: '氨溴索口服液',
            dosage: 30,
            unit: 'mg',
            frequency: 'tid',
            route: '口服',
            startTime: '2026-03-27 08:00',
            department: '呼吸内科',
            doctor: '孙主任',
          },
        ],
      };

      const conflicts = checkOrderCrossDeptRules(order);
      const crossDeptConflicts = conflicts.filter(
        (c) => c.type === '跨科开药冲突' || c.type === '跨科重复用药'
      );

      // 二甲双胍和氨溴索不属于同类药物，不应产生冲突
      expect(crossDeptConflicts.length).toBe(0);
    });
  });

  describe('多患者批量检测', () => {
    it('应对多个患者医嘱进行批量跨科冲突检测', () => {
      const orders: Order[] = [
        {
          patientId: 'P010',
          patientName: '陈十二',
          gender: '男',
          age: 55,
          department: '心内科',
          doctor: '潘主任',
          admissionDate: '2026-03-28',
          orders: [
            {
              orderId: 'O019',
              drugName: '地高辛片',
              dosage: 0.25,
              unit: 'mg',
              frequency: 'qd',
              route: '口服',
              startTime: '2026-03-28 08:00',
              department: '心内科',
              doctor: '潘主任',
            },
            {
              orderId: 'O020',
              drugName: '呋塞米片',
              dosage: 20,
              unit: 'mg',
              frequency: 'qd',
              route: '口服',
              startTime: '2026-03-28 08:00',
              department: '肾内科',
              doctor: '陈主任',
            },
          ],
        },
        {
          patientId: 'P011',
          patientName: '周十三',
          gender: '女',
          age: 48,
          department: '内分泌科',
          doctor: '林主任',
          admissionDate: '2026-03-28',
          orders: [
            {
              orderId: 'O021',
              drugName: '二甲双胍片',
              dosage: 500,
              unit: 'mg',
              frequency: 'bid',
              route: '口服',
              startTime: '2026-03-28 08:00',
              department: '内分泌科',
              doctor: '林主任',
            },
          ],
        },
      ];

      const results = checkAllOrdersCrossDeptRules(orders);

      // P010有心内科+肾内科冲突，P011无冲突
      expect(results.size).toBeGreaterThanOrEqual(1);
      expect(results.has('P010')).toBe(true);
    });

    it('应正确统计跨科冲突信息', () => {
      const orders: Order[] = [
        {
          patientId: 'P012',
          patientName: '郑十四',
          gender: '男',
          age: 65,
          department: '心内科',
          doctor: '潘主任',
          admissionDate: '2026-03-28',
          orders: [
            {
              orderId: 'O022',
              drugName: '阿司匹林肠溶片',
              dosage: 100,
              unit: 'mg',
              frequency: 'qd',
              route: '口服',
              startTime: '2026-03-28 08:00',
              department: '心内科',
              doctor: '潘主任',
            },
            {
              orderId: 'O023',
              drugName: '阿司匹林肠溶片',
              dosage: 100,
              unit: 'mg',
              frequency: 'qd',
              route: '口服',
              startTime: '2026-03-28 08:00',
              department: '消化内科',
              doctor: '周主任',
            },
          ],
        },
      ];

      const results = checkAllOrdersCrossDeptRules(orders);
      const stats = getCrossDeptConflictStatistics(results);

      expect(stats.totalPatients).toBe(1);
      expect(stats.totalConflicts).toBeGreaterThan(0);
      expect(stats.bySeverity.高危).toBeGreaterThan(0);
      expect(stats.byDepartment.心内科).toBeGreaterThan(0);
      expect(stats.byDepartment.消化内科).toBeGreaterThan(0);
    });
  });

  describe('边界情况', () => {
    it('空医嘱列表应返回空冲突', () => {
      const order: Order = {
        patientId: 'P013',
        patientName: '吴十五',
        gender: '女',
        age: 30,
        department: '内科',
        doctor: '医生',
        admissionDate: '2026-03-28',
        orders: [],
      };

      const conflicts = checkOrderCrossDeptRules(order);
      expect(conflicts.length).toBe(0);
    });

    it('只有一条医嘱时不应产生跨科冲突', () => {
      const order: Order = {
        patientId: 'P014',
        patientName: '郑十六',
        gender: '男',
        age: 40,
        department: '心内科',
        doctor: '主任',
        admissionDate: '2026-03-28',
        orders: [
          {
            orderId: 'O024',
            drugName: '美托洛尔片',
            dosage: 50,
            unit: 'mg',
            frequency: 'qd',
            route: '口服',
            startTime: '2026-03-28 08:00',
            department: '心内科',
            doctor: '主任',
          },
        ],
      };

      const conflicts = checkOrderCrossDeptRules(order);
      const crossDeptConflicts = conflicts.filter(
        (c) => c.type === '跨科开药冲突' || c.type === '跨科重复用药' || c.type === '跨科疗程冲突'
      );
      expect(crossDeptConflicts.length).toBe(0);
    });

    it('同一科室的多条医嘱不应产生跨科冲突', () => {
      const order: Order = {
        patientId: 'P015',
        patientName: '周十七',
        gender: '女',
        age: 50,
        department: '心内科',
        doctor: '主任',
        admissionDate: '2026-03-28',
        orders: [
          {
            orderId: 'O025',
            drugName: '美托洛尔片',
            dosage: 50,
            unit: 'mg',
            frequency: 'qd',
            route: '口服',
            startTime: '2026-03-28 08:00',
            department: '心内科',
            doctor: '主任',
          },
          {
            orderId: 'O026',
            drugName: '硝苯地平控释片',
            dosage: 30,
            unit: 'mg',
            frequency: 'qd',
            route: '口服',
            startTime: '2026-03-28 08:00',
            department: '心内科',
            doctor: '主任',
          },
        ],
      };

      const conflicts = checkOrderCrossDeptRules(order);
      const crossDeptConflicts = conflicts.filter(
        (c) => c.type === '跨科开药冲突' || c.type === '跨科重复用药' || c.type === '跨科疗程冲突'
      );
      expect(crossDeptConflicts.length).toBe(0);
    });
  });
});
