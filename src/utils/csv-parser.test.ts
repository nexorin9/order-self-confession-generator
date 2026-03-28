/**
 * CSV 解析器单元测试
 */

import {
  parseCSVLine,
  validateDateTimeFormat,
  validateDateLogic,
  parseDateTime,
  formatDateTime,
  parseOrderItem,
  aggregateOrdersByPatient,
  parseOrdersFromCSV,
} from './csv-parser.js';
import { RawOrderRow } from '../types/order.js';

describe('CSV 解析器', () => {
  describe('parseCSVLine', () => {
    test('解析简单逗号分隔行', () => {
      const line = 'P001,张三,男,65';
      const result = parseCSVLine(line);
      expect(result).toEqual(['P001', '张三', '男', '65']);
    });

    test('解析带引号包裹的字段', () => {
      const line = 'P001,"张三,男",65';
      const result = parseCSVLine(line);
      expect(result).toEqual(['P001', '张三,男', '65']);
    });

    test('处理转义引号', () => {
      const line = 'P001,"""张三"""';
      const result = parseCSVLine(line);
      expect(result).toEqual(['P001', '"张三"']);
    });

    test('处理首尾空格', () => {
      const line = '  P001  ,  张三  ,  男  ';
      const result = parseCSVLine(line);
      expect(result).toEqual(['P001', '张三', '男']);
    });

    test('处理空字段', () => {
      const line = 'P001,,男';
      const result = parseCSVLine(line);
      expect(result).toEqual(['P001', '', '男']);
    });

    test('处理末尾逗号', () => {
      const line = 'P001,张三,';
      const result = parseCSVLine(line);
      expect(result).toEqual(['P001', '张三', '']);
    });
  });

  describe('validateDateTimeFormat', () => {
    test('接受标准日期时间格式', () => {
      expect(() => validateDateTimeFormat('2026-03-15', '日期')).not.toThrow();
      expect(() => validateDateTimeFormat('2026-03-15 08:00', '日期')).not.toThrow();
    });

    test('拒绝无效格式', () => {
      expect(() => validateDateTimeFormat('2026/03/15', '日期')).toThrow();
      expect(() => validateDateTimeFormat('03-15-2026', '日期')).toThrow();
      expect(() => validateDateTimeFormat('2026-3-15', '日期')).toThrow();
      expect(() => validateDateTimeFormat('03-15', '日期')).toThrow();
      expect(() => validateDateTimeFormat('2026-03-15 8:00', '日期')).toThrow();
    });
  });

  describe('validateDateLogic', () => {
    test('无结束时间时不检查', () => {
      expect(() => validateDateLogic('2026-03-15', undefined, 1)).not.toThrow();
    });

    test('结束时间晚于开始时间时不抛出', () => {
      expect(() =>
        validateDateLogic('2026-03-15', '2026-03-20', 1)
      ).not.toThrow();
    });

    test('结束时间早于开始时间时抛出', () => {
      expect(() =>
        validateDateLogic('2026-03-20', '2026-03-15', 1)
      ).toThrow(/结束时间必须晚于开始时间/);
    });

    test('结束时间等于开始时间时抛出', () => {
      expect(() =>
        validateDateLogic('2026-03-15', '2026-03-15', 1)
      ).toThrow(/结束时间必须晚于开始时间/);
    });
  });

  describe('parseDateTime', () => {
    test('解析日期字符串', () => {
      const result = parseDateTime('2026-03-15');
      expect(result.getFullYear()).toBe(2026);
      expect(result.getMonth()).toBe(2); // 0-indexed
      expect(result.getDate()).toBe(15);
    });

    test('解析日期时间字符串', () => {
      const result = parseDateTime('2026-03-15 08:30');
      expect(result.getHours()).toBe(8);
      expect(result.getMinutes()).toBe(30);
    });

    test('无效格式抛出错误', () => {
      expect(() => parseDateTime('invalid')).toThrow();
    });
  });

  describe('formatDateTime', () => {
    test('格式化日期时间', () => {
      const date = new Date('2026-03-15T08:30:00');
      expect(formatDateTime(date)).toBe('2026-03-15 08:30');
    });

    test('补零处理', () => {
      const date = new Date('2026-01-05T09:05:00');
      expect(formatDateTime(date)).toBe('2026-01-05 09:05');
    });
  });

  describe('parseOrderItem', () => {
    test('解析有效的医嘱行', () => {
      const row: RawOrderRow = {
        patientId: 'P001',
        patientName: '张三',
        gender: '男',
        age: '65',
        department: '心内科',
        doctor: '李主任',
        admissionDate: '2026-03-15',
        orderId: 'O001',
        drugName: '硝苯地平缓释片',
        dosage: '30',
        unit: 'mg',
        frequency: 'qd',
        route: '口服',
        startTime: '2026-03-15 08:00',
        endTime: '2026-03-20',
      };

      const result = parseOrderItem(row);

      expect(result.orderId).toBe('O001');
      expect(result.drugName).toBe('硝苯地平缓释片');
      expect(result.dosage).toBe(30);
      expect(result.unit).toBe('mg');
      expect(result.endTime).toBe('2026-03-20');
    });

    test('无效剂量格式抛出错误', () => {
      const row: RawOrderRow = {
        patientId: 'P001',
        patientName: '张三',
        gender: '男',
        age: '65',
        department: '心内科',
        doctor: '李主任',
        admissionDate: '2026-03-15',
        orderId: 'O001',
        drugName: '硝苯地平缓释片',
        dosage: 'invalid',
        unit: 'mg',
        frequency: 'qd',
        route: '口服',
        startTime: '2026-03-15 08:00',
      };

      expect(() => parseOrderItem(row)).toThrow(/剂量格式错误/);
    });

    test('无结束时间时返回undefined', () => {
      const row: RawOrderRow = {
        patientId: 'P001',
        patientName: '张三',
        gender: '男',
        age: '65',
        department: '心内科',
        doctor: '李主任',
        admissionDate: '2026-03-15',
        orderId: 'O001',
        drugName: '硝苯地平缓释片',
        dosage: '30',
        unit: 'mg',
        frequency: 'qd',
        route: '口服',
        startTime: '2026-03-15 08:00',
      };

      const result = parseOrderItem(row);
      expect(result.endTime).toBeUndefined();
    });
  });

  describe('aggregateOrdersByPatient', () => {
    test('按患者ID聚合医嘱', () => {
      const rows: RawOrderRow[] = [
        {
          patientId: 'P001',
          patientName: '张三',
          gender: '男',
          age: '65',
          department: '心内科',
          doctor: '李主任',
          admissionDate: '2026-03-15',
          orderId: 'O001',
          drugName: '硝苯地平缓释片',
          dosage: '30',
          unit: 'mg',
          frequency: 'qd',
          route: '口服',
          startTime: '2026-03-15 08:00',
        },
        {
          patientId: 'P001',
          patientName: '张三',
          gender: '男',
          age: '65',
          department: '心内科',
          doctor: '李主任',
          admissionDate: '2026-03-15',
          orderId: 'O002',
          drugName: '美托洛尔片',
          dosage: '50',
          unit: 'mg',
          frequency: 'qd',
          route: '口服',
          startTime: '2026-03-15 08:00',
        },
        {
          patientId: 'P002',
          patientName: '李四',
          gender: '女',
          age: '72',
          department: '内分泌科',
          doctor: '赵医生',
          admissionDate: '2026-03-20',
          orderId: 'O003',
          drugName: '二甲双胍片',
          dosage: '500',
          unit: 'mg',
          frequency: 'bid',
          route: '口服',
          startTime: '2026-03-20 08:00',
        },
      ];

      const result = aggregateOrdersByPatient(rows);

      expect(result).toHaveLength(2);
      expect(result[0].patientId).toBe('P001');
      expect(result[0].orders).toHaveLength(2);
      expect(result[1].patientId).toBe('P002');
      expect(result[1].orders).toHaveLength(1);
    });

    test('无效年龄格式抛出错误', () => {
      const rows: RawOrderRow[] = [
        {
          patientId: 'P001',
          patientName: '张三',
          gender: '男',
          age: 'invalid',
          department: '心内科',
          doctor: '李主任',
          admissionDate: '2026-03-15',
          orderId: 'O001',
          drugName: '硝苯地平缓释片',
          dosage: '30',
          unit: 'mg',
          frequency: 'qd',
          route: '口服',
          startTime: '2026-03-15 08:00',
        },
      ];

      expect(() => aggregateOrdersByPatient(rows)).toThrow(/患者年龄格式错误/);
    });
  });

  describe('parseOrdersFromCSV', () => {
    test('解析完整的CSV内容', () => {
      const csv = `patientId,patientName,gender,age,department,doctor,admissionDate,orderId,drugName,dosage,unit,frequency,route,startTime,endTime
P001,张三,男,65,心内科,李主任,2026-03-15,O001,硝苯地平缓释片,30,mg,qd,口服,2026-03-15 08:00,
P001,张三,男,65,心内科,李主任,2026-03-15,O002,美托洛尔片,50,mg,qd,口服,2026-03-15 08:00,2026-03-20`;

      const result = parseOrdersFromCSV(csv);

      expect(result).toHaveLength(1);
      expect(result[0].patientId).toBe('P001');
      expect(result[0].patientName).toBe('张三');
      expect(result[0].orders).toHaveLength(2);
    });

    test('表头不匹配时抛出错误', () => {
      // 正确的列名但顺序错误
      const csv = `patientName,patientId,gender,age,department,doctor,admissionDate,orderId,drugName,dosage,unit,frequency,route,startTime,endTime
张三,P001,男,65,心内科,李主任,2026-03-15,O001,阿司匹林,100,mg,qd,口服,2026-03-15 08:00,`;

      expect(() => parseOrdersFromCSV(csv)).toThrow(/CSV表头不匹配/);
    });

    test('空文件抛出错误', () => {
      expect(() => parseOrdersFromCSV('')).toThrow(/CSV文件为空/);
    });

    test('缺少必填字段抛出错误', () => {
      const csv = `patientId,patientName,gender,age,department,doctor,admissionDate,orderId,drugName,dosage,unit,frequency,route,startTime,endTime
P001,张三,男,65,心内科,李主任,2026-03-15,O001,,30,mg,qd,口服,2026-03-15 08:00,`;

      expect(() => parseOrdersFromCSV(csv)).toThrow(/缺少必填字段: drugName/);
    });

    test('字段数量不匹配时抛出错误', () => {
      const csv = `patientId,patientName,gender,age,department,doctor,admissionDate,orderId,drugName,dosage,unit,frequency,route,startTime,endTime
P001,张三,男,65,心内科,李主任,2026-03-15,O001,硝苯地平缓释片,30,mg,qd,口服`;

      expect(() => parseOrdersFromCSV(csv)).toThrow(/字段数量不匹配/);
    });

    test('无效日期格式抛出错误', () => {
      const csv = `patientId,patientName,gender,age,department,doctor,admissionDate,orderId,drugName,dosage,unit,frequency,route,startTime,endTime
P001,张三,男,65,心内科,李主任,2026/03/15,O001,硝苯地平缓释片,30,mg,qd,口服,2026-03-15 08:00,`;

      expect(() => parseOrdersFromCSV(csv)).toThrow(/入院日期格式错误/);
    });

    test('结束时间早于开始时间抛出错误', () => {
      const csv = `patientId,patientName,gender,age,department,doctor,admissionDate,orderId,drugName,dosage,unit,frequency,route,startTime,endTime
P001,张三,男,65,心内科,李主任,2026-03-15,O001,硝苯地平缓释片,30,mg,qd,口服,2026-03-20 08:00,2026-03-15`;

      expect(() => parseOrdersFromCSV(csv)).toThrow(/结束时间必须晚于开始时间/);
    });

    test('处理带引号的复杂字段', () => {
      const csv = `patientId,patientName,gender,age,department,doctor,admissionDate,orderId,drugName,dosage,unit,frequency,route,startTime,endTime
P001,"张三,男",男,65,心内科,李主任,2026-03-15,O001,"硝苯地平,缓释片",30,mg,qd,口服,2026-03-15 08:00,`;

      const result = parseOrdersFromCSV(csv);

      expect(result[0].patientName).toBe('张三,男');
      expect(result[0].orders[0].drugName).toBe('硝苯地平,缓释片');
    });
  });
});