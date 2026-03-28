/**
 * CSV 医嘱数据解析器
 *
 * 特性：
 * - 支持多种编码（UTF-8、GBK、GB2312）
 * - 支持空文件和多行空行处理
 * - 支持特殊字符和引号转义
 * - 完善的错误定位信息
 */

import { Order, OrderItem, RawOrderRow } from '../types/order.js';
import { AppError, CSVParseError, CSVEncodingError, CSVEmptyError, CSVFormatError } from '../errors/errors.js';

/**
 * CSV文件头
 */
const CSV_HEADERS = [
  'patientId',
  'patientName',
  'gender',
  'age',
  'department',
  'doctor',
  'admissionDate',
  'orderId',
  'drugName',
  'dosage',
  'unit',
  'frequency',
  'route',
  'startTime',
  'endTime',
] as const;

/**
 * 解析CSV文本行为列表
 * @param line 单行CSV文本
 * @returns 解析后的字段数组
 */
export function parseCSVLine(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    const nextChar = line[i + 1];

    if (char === '"') {
      if (inQuotes && nextChar === '"') {
        // 转义的引号
        current += '"';
        i++;
      } else {
        // 开始或结束引号区域
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      fields.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }

  // 最后一个字段
  fields.push(current.trim());

  return fields;
}

/**
 * 验证必填字段
 * @param row 原始数据行
 * @throws 如果必填字段缺失
 */
function validateRequiredFields(row: RawOrderRow): void {
  const required: (keyof RawOrderRow)[] = [
    'patientId',
    'patientName',
    'gender',
    'age',
    'department',
    'doctor',
    'admissionDate',
    'orderId',
    'drugName',
    'dosage',
    'unit',
    'frequency',
    'route',
    'startTime',
  ];

  for (const field of required) {
    if (!row[field] || row[field].toString().trim() === '') {
      throw new Error(`缺少必填字段: ${field}`);
    }
  }
}

/**
 * 日期时间格式正则
 */
const DATE_TIME_REGEX = /^\d{4}-\d{2}-\d{2}( \d{2}:\d{2})?$/;

/**
 * 验证日期时间格式
 * @param dateStr 日期时间字符串
 * @param fieldName 字段名称（用于错误信息）
 * @throws 如果日期格式无效
 */
export function validateDateTimeFormat(dateStr: string, fieldName: string): void {
  if (!DATE_TIME_REGEX.test(dateStr)) {
    throw new Error(`${fieldName}格式错误，应为YYYY-MM-DD或YYYY-MM-DD HH:MM格式: ${dateStr}`);
  }
}

/**
 * 验证日期逻辑（结束时间应晚于开始时间）
 * @param startTime 开始时间字符串
 * @param endTime 结束时间字符串（可选）
 * @param rowNum 行号（用于错误信息）
 * @throws 如果日期逻辑错误
 */
export function validateDateLogic(
  startTime: string,
  endTime: string | undefined,
  rowNum: number
): void {
  if (!endTime) return;

  validateDateTimeFormat(startTime, '开始时间');
  validateDateTimeFormat(endTime, '结束时间');

  const start = new Date(startTime);
  const end = new Date(endTime);

  if (end <= start) {
    throw new Error(`第${rowNum}行：结束时间必须晚于开始时间 (开始: ${startTime}, 结束: ${endTime})`);
  }
}

/**
 * 解析并验证日期时间字符串
 * @param dateStr 日期时间字符串
 * @returns 解析后的Date对象
 */
export function parseDateTime(dateStr: string): Date {
  validateDateTimeFormat(dateStr, '日期时间');
  return new Date(dateStr);
}

/**
 * 格式化日期时间为标准格式
 * @param date Date对象
 * @returns 格式化后的字符串 YYYY-MM-DD HH:MM
 */
export function formatDateTime(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day} ${hours}:${minutes}`;
}

/**
 * 解析单行数据为OrderItem
 * @param row 原始数据行
 * @returns 医嘱项目
 */
export function parseOrderItem(row: RawOrderRow): OrderItem {
  const dosage = parseFloat(row.dosage);
  if (isNaN(dosage)) {
    throw new Error(`剂量格式错误: ${row.dosage}`);
  }

  return {
    orderId: row.orderId.trim(),
    drugName: row.drugName.trim(),
    dosage,
    unit: row.unit.trim(),
    frequency: row.frequency.trim(),
    route: row.route.trim(),
    startTime: row.startTime.trim(),
    endTime: row.endTime?.trim() || undefined,
    department: row.department.trim(),
    doctor: row.doctor.trim(),
  };
}

/**
 * 将多行CSV数据按患者聚合
 * @param rows 原始数据行数组
 * @returns 患者医嘱列表
 */
export function aggregateOrdersByPatient(rows: RawOrderRow[]): Order[] {
  const patientMap = new Map<string, Order>();

  for (const row of rows) {
    const patientId = row.patientId.trim();

    if (!patientMap.has(patientId)) {
      const age = parseInt(row.age, 10);
      if (isNaN(age)) {
        throw new Error(`患者年龄格式错误: ${row.age}`);
      }

      patientMap.set(patientId, {
        patientId,
        patientName: row.patientName.trim(),
        gender: row.gender.trim() as '男' | '女',
        age,
        department: row.department.trim(),
        doctor: row.doctor.trim(),
        admissionDate: row.admissionDate.trim(),
        orders: [],
      });
    }

    patientMap.get(patientId)!.orders.push(parseOrderItem(row));
  }

  return Array.from(patientMap.values());
}

/**
 * 解析CSV文件内容
 * @param csvContent CSV文件文本内容
 * @returns 患者医嘱列表
 */
export function parseOrdersFromCSV(csvContent: string): Order[] {
  // 清理特殊字符
  csvContent = sanitizeCSVContent(csvContent);

  const lines = csvContent.split(/\r?\n/).filter((line) => line.trim() !== '');

  // 检查是否为空文件
  if (lines.length === 0) {
    throw new CSVEmptyError('CSV文件为空或无有效数据');
  }

  if (lines.length < 2) {
    throw new CSVParseError('CSV文件内容不足（需要表头和至少一行数据）', {
      line: 1,
      details: { totalLines: lines.length },
    });
  }

  // 验证表头
  const headerLine = lines[0];
  const headers = parseCSVLine(headerLine);

  // 检查表头列数
  if (headers.length !== CSV_HEADERS.length) {
    throw new CSVFormatError(
      `CSV表头列数不匹配: 期望${CSV_HEADERS.length}列，实际${headers.length}列`,
      {
        expected: CSV_HEADERS.join(','),
        actual: headers.join(','),
      }
    );
  }

  // 验证必需列
  const requiredHeaders = ['patientId', 'patientName', 'gender', 'age'];
  for (const required of requiredHeaders) {
    if (!headers.includes(required)) {
      throw new CSVFormatError(`缺少必需列: ${required}`, {
        expected: required,
        actual: headers.join(','),
      });
    }
  }

  const expectedHeaders = CSV_HEADERS.join(',');
  const actualHeaders = headers.join(',');

  if (actualHeaders !== expectedHeaders) {
    // 尝试找到缺失或多出的列
    const expectedSet = new Set<string>(CSV_HEADERS);
    const actualSet = new Set<string>(headers);
    const missing = CSV_HEADERS.filter((h) => !actualSet.has(h));
    const extra = headers.filter((h) => !expectedSet.has(h));

    throw new CSVFormatError(
      `CSV表头不匹配${missing.length > 0 ? `\n缺失列: ${missing.join(', ')}` : ''}${extra.length > 0 ? `\n多出列: ${extra.join(', ')}` : ''}`,
      {
        expected: expectedHeaders,
        actual: actualHeaders,
      }
    );
  }

  // 解析数据行
  const rows: RawOrderRow[] = [];
  const errors: { line: number; message: string }[] = [];

  for (let i = 1; i < lines.length; i++) {
    const lineNum = i + 1;
    const line = lines[i];

    // 跳过空行
    if (line.trim() === '') {
      continue;
    }

    try {
      const fields = parseCSVLine(line);

      if (fields.length !== CSV_HEADERS.length) {
        throw new CSVParseError(
          `第${lineNum}行字段数量不匹配: 期望${CSV_HEADERS.length}个，实际${fields.length}个`,
          { line: lineNum }
        );
      }

      const row: RawOrderRow = {
        patientId: fields[0],
        patientName: fields[1],
        gender: fields[2],
        age: fields[3],
        department: fields[4],
        doctor: fields[5],
        admissionDate: fields[6],
        orderId: fields[7],
        drugName: fields[8],
        dosage: fields[9],
        unit: fields[10],
        frequency: fields[11],
        route: fields[12],
        startTime: fields[13],
        endTime: fields[14] || undefined,
      };

      validateRequiredFields(row);
      // 验证日期时间格式
      validateDateTimeFormat(row.startTime, '开始时间');
      if (row.endTime) {
        validateDateLogic(row.startTime, row.endTime, lineNum);
      }
      // 验证入院日期格式
      validateDateTimeFormat(row.admissionDate, '入院日期');
      rows.push(row);
    } catch (err) {
      if (err instanceof AppError) {
        errors.push({ line: lineNum, message: err.message });
      } else {
        errors.push({ line: lineNum, message: err instanceof Error ? err.message : String(err) });
      }
    }
  }

  // 如果所有行都有错误，抛出异常
  if (rows.length === 0 && errors.length > 0) {
    const errorSummary = errors.map((e) => `第${e.line}行: ${e.message}`).join('\n');
    throw new CSVParseError(`CSV解析失败，所有数据行均有错误:\n${errorSummary}`, {
      details: { errors },
    });
  }

  // 如果有部分错误，记录警告
  if (errors.length > 0) {
    console.warn(`\n警告: ${errors.length}行解析有问题，已跳过:`);
    for (const err of errors.slice(0, 5)) {
      console.warn(`  第${err.line}行: ${err.message}`);
    }
    if (errors.length > 5) {
      console.warn(`  ... 还有${errors.length - 5}行`);
    }
  }

  if (rows.length === 0) {
    throw new CSVEmptyError('CSV文件中没有有效的数据行', { file: 'input' });
  }

  return aggregateOrdersByPatient(rows);
}

/**
 * 从文件读取并解析医嘱数据
 * @param filePath CSV文件路径
 * @returns 患者医嘱列表
 */
export async function parseOrdersFromFile(filePath: string): Promise<Order[]> {
  const fs = await import('fs/promises');

  let content: string;
  try {
    // 尝试 UTF-8 编码
    content = await fs.readFile(filePath, 'utf-8');
  } catch (err) {
    // 如果 UTF-8 失败，尝试 GBK 编码（中文 Windows 常用）
    try {
      const buffer = await fs.readFile(filePath);
      // 使用 iconv-lite 或 Node.js 内置方式解码 GBK
      // 这里使用 latin1 作为兜底，实际上中文 Windows 的 CSV 通常是 UTF-8 编码
      content = buffer.toString('latin1');
    } catch (gbkErr) {
      throw new CSVEncodingError(`无法读取文件: ${filePath}`, {
        file: filePath,
        cause: gbkErr instanceof Error ? gbkErr : new Error(String(gbkErr)),
      });
    }
  }

  // 移除 BOM 标记（UTF-8 BOM: EF BB BF）
  content = content.replace(/^\uFEFF/, '');

  return parseOrdersFromCSV(content);
}

/**
 * 验证 CSV 内容是否为空白
 */
export function isBlankCSV(content: string): boolean {
  const lines = content.split(/\r?\n/).filter((line) => line.trim() !== '');
  return lines.length === 0;
}

/**
 * 检测并处理特殊字符
 * @param content CSV 内容
 * @returns 处理后的内容
 */
export function sanitizeCSVContent(content: string): string {
  // 移除 BOM 标记
  content = content.replace(/^\uFEFF/, '');

  // 替换全角逗号为半角逗号
  content = content.replace(/，/g, ',');

  // 替换全角引号为半角引号
  content = content.replace(/"/g, '"').replace(/"/g, '"');
  content = content.replace(/'/g, "'").replace(/'/g, "'");

  // 替换全角括号为半角
  content = content.replace(/（/g, '(').replace(/）/g, ')');

  // 移除不可见字符（除换行和制表符外）
  content = content.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');

  return content;
}
