/**
 * 医嘱数据类型定义
 */

/**
 * 药品信息
 */
export interface DrugInfo {
  /** 药品名称 */
  drugName: string;
  /** 规格 */
  specification?: string;
  /** 生产厂家 */
  manufacturer?: string;
  /** 药品分类（如：抗生素、降压药等） */
  category?: string;
}

/**
 * 医嘱项目
 */
export interface OrderItem {
  /** 医嘱ID */
  orderId: string;
  /** 药品名称 */
  drugName: string;
  /** 剂量 */
  dosage: number;
  /** 单位（如：mg, g, ml） */
  unit: string;
  /** 频次（如：qd, bid, tid） */
  frequency: string;
  /** 用药途径（如：口服、静注、静脉滴注） */
  route: string;
  /** 开始时间 */
  startTime: string;
  /** 结束时间 */
  endTime?: string;
  /** 开具科室 */
  department: string;
  /** 开具医生 */
  doctor: string;
}

/**
 * 患者医嘱主记录
 */
export interface Order {
  /** 患者ID */
  patientId: string;
  /** 患者姓名 */
  patientName: string;
  /** 性别 */
  gender: '男' | '女';
  /** 年龄 */
  age: number;
  /** 住院科室 */
  department: string;
  /** 主管医生 */
  doctor: string;
  /** 入院日期 */
  admissionDate: string;
  /** 医嘱列表 */
  orders: OrderItem[];
}

/**
 * CSV行原始数据
 */
export interface RawOrderRow {
  patientId: string;
  patientName: string;
  gender: string;
  age: string;
  department: string;
  doctor: string;
  admissionDate: string;
  orderId: string;
  drugName: string;
  dosage: string;
  unit: string;
  frequency: string;
  route: string;
  startTime: string;
  endTime?: string;
}
