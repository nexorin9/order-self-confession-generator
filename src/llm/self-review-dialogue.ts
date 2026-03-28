/**
 * 医嘱自审对话生成器
 *
 * 实现医嘱第一人称"自审对话"：让医嘱主动提出对剂量、配伍、跨科冲突的疑虑
 * 变被动处方审核为主动医嘱自审对话
 */

import { UnifiedConflictDetail, PatientConflictResult, ConflictSource } from '../rules/rule-engine.js';

// ============== 类型定义 ==============

/** 自审对话类型 */
export type SelfReviewDialogueType =
  | 'single_self_check'      // 单条医嘱自审
  | 'multi_interaction'       // 多药相互作用对话
  | 'cross_dept_doubt'       // 跨科疑虑对话
  | 'comprehensive_review';  // 综合自审

/** 自审对话结果 */
export interface SelfReviewDialogueResult {
  /** 对话标题 */
  title: string;
  /** 对话内容（第一人称） */
  dialogue: string;
  /** 疑虑点列表 */
  concerns: string[];
  /** 审方补充建议 */
  reviewAdvice?: string;
  /** 涉及药物 */
  drugs: string[];
  /** 严重程度 */
  severity: '高危' | '中危' | '低危';
  /** 是否为 Mock 输出 */
  isMock: boolean;
}

/** 自审对话生成器配置 */
export interface SelfReviewDialogueConfig {
  /** 是否包含审方视角补充 */
  includeReviewAdvice?: boolean;
  /** 对话风格：温和/中性/严肃 */
  tone?: 'gentle' | 'neutral' | 'serious';
}

// ============== 疑虑表达模板 ==============

/** 剂量疑虑表达模板 */
const DOSAGE_CONCERN_TEMPLATES = [
  '我担心自己的剂量是不是有点大...',
  '我在想，这个剂量会不会给患者带来负担？',
  '每当我被服用时，我都在反思：这个量合适吗？',
  '我有点忐忑，日剂量会不会超过了安全范围？',
  '我在思考，持续使用这个剂量是否真的适合...',
];

/** 配伍疑虑表达模板 */
const COMPATIBILITY_CONCERN_TEMPLATES = [
  '当我看到身边还有其他药物时，我不禁在想：我们真的能和平共处吗？',
  '我和这些药物同时存在，我有点担心会产生什么反应...',
  '我在反思，和这些药一起使用，会不会有什么我没想到的问题？',
  '看到还有其他药物被一起处方，我心里有点不踏实...',
  '我在想，我们之间会不会产生什么意想不到的相互作用？',
];

/** 跨科疑虑表达模板 */
const CROSS_DEPT_CONCERN_TEMPLATES = [
  '我来自某个科室，但我听说还有来自其他科室的兄弟姐妹们也在被使用...',
  '当我得知其他科室也在给这位患者开药时，我不禁在想：我们的治疗目标一致吗？',
  '我有点担心，来自不同科室的我们，会不会在治疗方向上有分歧？',
  '我在思考，多科会诊下的用药，是否真的协调一致？',
  '看到这位患者还在使用其他科室的药物，我有些疑虑需要表达...',
];

/** 温和确认表达 */
const GENTLE_CONFIRMATION_PHRASES = [
  '我想确认一下...',
  '能否请您帮我核实...',
  '我想请教一下...',
  '能否麻烦您再看看...',
  '我想了解一下...',
];

/** 审方补充建议开头 */
const REVIEW_ADVICE_INTROS = [
  '【审方补充】作为审方药师，我想提供一些客观建议：',
  '【审方视角】从专业角度，建议关注以下几点：',
  '【参考意见】根据药学知识，提出以下建议供参考：',
];

/** 严重程度对应的态度调整 */
const TONE_ADJUSTMENTS: Record<string, { urgency: string; followUp: string }> = {
  '高危': {
    urgency: '我非常担心...',
    followUp: '恳请医生重点关注，必要时请与我核对。',
  },
  '中危': {
    urgency: '我有些担心...',
    followUp: '请医生酌情参考，帮忙确认一下。',
  },
  '低危': {
    urgency: '我小小的疑虑是...',
    followUp: '仅供医生参考，不急。',
  },
};

// ============== Mock 对话生成 ==============

/**
 * 生成 Mock 自审对话
 */
function generateMockSelfReviewDialogue(
  conflicts: UnifiedConflictDetail[],
  patientName?: string,
  config?: SelfReviewDialogueConfig
): SelfReviewDialogueResult {
  if (conflicts.length === 0) {
    return {
      title: '✅ 医嘱自审 - 无需担忧',
      dialogue: `各位好，我是今天为 ${patientName || '这位患者'} 开具的药品。经过自我审视，我没有发现需要特别提醒的问题。我们各司其职，配合良好，相信能够顺利帮助患者恢复健康。`,
      concerns: [],
      drugs: [],
      severity: '低危',
      isMock: true,
    };
  }

  const primaryConflict = conflicts[0];
  const source = primaryConflict.source as ConflictSource;
  const severity = primaryConflict.severity as '高危' | '中危' | '低危';
  const tone = TONE_ADJUSTMENTS[severity];

  // 根据冲突来源选择不同的疑虑模板
  let concernExpression = '';
  if (source === '剂量') {
    concernExpression = DOSAGE_CONCERN_TEMPLATES[Math.floor(Math.random() * DOSAGE_CONCERN_TEMPLATES.length)];
  } else if (source === '配伍') {
    concernExpression = COMPATIBILITY_CONCERN_TEMPLATES[Math.floor(Math.random() * COMPATIBILITY_CONCERN_TEMPLATES.length)];
  } else {
    concernExpression = CROSS_DEPT_CONCERN_TEMPLATES[Math.floor(Math.random() * CROSS_DEPT_CONCERN_TEMPLATES.length)];
  }

  // 构建对话
  let dialogue = tone.urgency + '\n\n';
  dialogue += concernExpression + '\n\n';

  // 添加具体冲突描述
  dialogue += '具体情况如下：\n';
  for (const conflict of conflicts.slice(0, 3)) {
    dialogue += `- ${conflict.drugs.join('、')}：${conflict.description}\n`;
  }

  // 添加确认请求
  dialogue += '\n' + GENTLE_CONFIRMATION_PHRASES[Math.floor(Math.random() * GENTLE_CONFIRMATION_PHRASES.length)];
  dialogue += '\n\n' + tone.followUp;

  // 生成疑虑点列表
  const concerns = conflicts.slice(0, 3).map((c) => ({
    type: c.type,
    description: c.description,
    severity: c.severity,
  }));

  // 生成审方补充（如果启用）
  let reviewAdvice: string | undefined;
  if (config?.includeReviewAdvice !== false) {
    const intro = REVIEW_ADVICE_INTROS[Math.floor(Math.random() * REVIEW_ADVICE_INTROS.length)];
    reviewAdvice = intro + '\n';
    for (const conflict of conflicts.slice(0, 3)) {
      if (conflict.suggestion) {
        reviewAdvice += `- ${conflict.drugs.join('、')}：${conflict.suggestion}\n`;
      }
    }
  }

  return {
    title: `💭 医嘱自审 - ${source}疑虑`,
    dialogue,
    concerns: concerns.map((c) => `[${c.severity}] ${c.description}`),
    reviewAdvice,
    drugs: conflicts.flatMap((c) => c.drugs),
    severity,
    isMock: true,
  };
}

/**
 * 生成单条医嘱自审对话的 Prompt
 */
function buildSingleSelfCheckPrompt(
  conflict: UnifiedConflictDetail,
  patientName?: string,
  _config?: SelfReviewDialogueConfig
): string {
  const tone = TONE_ADJUSTMENTS[conflict.severity];
  const patientContext = patientName ? `患者姓名：${patientName}\n` : '';

  return `你是一款药物，现在需要你以第一人称的方式，进行一次"自审对话"——即自我反思和提出疑虑。

【任务说明】
请模拟药品的内心独白，表达对自己被处方的思考和疑虑。这是"自审"而非"他审"：是药品自己反思自己，而不是外部审方来评判。

${patientContext}【我的信息】
药物：我（${conflict.drugs.join('、')}）
冲突类型：${conflict.type}
来源：${conflict.source}
严重程度：${conflict.severity}（评分：${conflict.score}）
问题描述：${conflict.description}
${conflict.suggestion ? `初步建议：${conflict.suggestion}` : ''}

【对话要求】
1. 以"我"的视角，写一段 150-200 字的内心独白
2. 开头使用"${tone.urgency}"表达对应程度的担忧
3. 表达对这个${conflict.source}问题的疑虑
4. 使用"我想确认..."、"能否请您帮我核实..."等温和表达
5. 不要指责医生，而是以协助完善的心态表达
6. ${tone.followUp}

【语气风格】
- ${conflict.severity === '高危' ? '表达适度紧迫感，但保持专业' : conflict.severity === '中危' ? '温和表达关注' : '轻松但认真地提出小疑虑'}
- 符合中国医院药房/医保从业者的沟通习惯
- 体现"自审"而非"审判"的态度

【审方视角（可选补充）】
如果你愿意，可以在独白结束后，以【审方补充】开头提供客观的医学建议。`;
}

/**
 * 生成多药相互作用对话的 Prompt
 */
function buildMultiInteractionPrompt(
  conflicts: UnifiedConflictDetail[],
  patientName?: string,
  _config?: SelfReviewDialogueConfig
): string {
  const patientContext = patientName ? `患者姓名：${patientName}\n` : '';
  const highCount = conflicts.filter((c) => c.severity === '高危').length;

  let conflictsDetail = '';
  for (let i = 0; i < conflicts.length; i++) {
    const conflict = conflicts[i];
    conflictsDetail += `\n${i + 1}. ${conflict.drugs.join('、')}（${conflict.source}）`;
    conflictsDetail += `\n   问题：${conflict.description}`;
    conflictsDetail += `\n   程度：${conflict.severity}`;
    if (conflict.suggestion) {
      conflictsDetail += `\n   建议：${conflict.suggestion}`;
    }
  }

  return `你们是一组药物，现在需要进行一场"多药自审对话"——模拟多款药物之间的相互讨论和自我反思。

【任务说明】
请模拟多种药物同时被处方时的内心独白和相互对话，表达药物们对同时使用的疑虑和思考。

${patientContext}【我们的问题】
共 ${conflicts.length} 个问题${highCount > 0 ? `（其中 ${highCount} 个高危）` : ''}：${conflictsDetail}

【对话要求】
1. 以"我"和"我们"的视角，写一段 250-350 字的综合对话
2. 模拟药物之间的"协商"和"自我质疑"
3. 开头可以用"我们碰面了..."或"当我们相遇时..."作为开场
4. 使用"我担心..."、"我想确认..."等温和表达
5. 不要指责医生，而是以协助完善用药方案的心态
6. 重点关注高危问题，但也要温和地提及中低危问题
7. 符合中国医院药房/医保从业者的沟通习惯

【审方视角（可选补充）】
如果愿意，可以在对话结束后，以【审方补充】开头提供客观建议。`;
}

/**
 * 生成跨科疑虑对话的 Prompt
 */
function buildCrossDeptDoubtPrompt(
  conflicts: UnifiedConflictDetail[],
  patientName?: string,
  _config?: SelfReviewDialogueConfig
): string {
  const patientContext = patientName ? `患者姓名：${patientName}\n` : '';

  // 按科室分组
  const deptGroups = new Map<string, UnifiedConflictDetail[]>();
  for (const conflict of conflicts) {
    for (const dept of conflict.departments) {
      if (!deptGroups.has(dept)) {
        deptGroups.set(dept, []);
      }
      deptGroups.get(dept)!.push(conflict);
    }
  }

  let deptDetail = '';
  for (const [dept, deptConflicts] of deptGroups) {
    const drugs = [...new Set(deptConflicts.flatMap((c) => c.drugs))];
    deptDetail += `\n- ${dept}：${drugs.join('、')}`;
  }

  return `我是一款来自某个科室的药物，现在我发现这位患者还在使用来自其他科室的药物，我需要进行跨科"自审对话"。

【任务说明】
请以第一人称"我"的视角，表达对跨科用药的疑虑和反思。

${patientContext}【我的发现】
这位患者的多科用药情况如下：${deptDetail}

【对话要求】
1. 以"我"的视角，写一段 200-250 字的跨科自审独白
2. 开头可以用"我来自XX科，但我发现..."或"当我得知还有来自其他科室的兄弟姐妹..."作为开场
3. 温和地提出跨科用药可能存在的协调问题
4. 使用"我想确认..."、"我担心..."等柔和表达
5. 不要指责其他科室的医生，而是以协调整体治疗方案的角度
6. 符合中国医院药房/医保从业者的沟通习惯

【审方视角（可选补充）】
如果愿意，可以在独白结束后，以【审方补充】开头提供整体用药协调建议。`;
}

/**
 * 生成综合自审对话的 Prompt
 */
function buildComprehensiveReviewPrompt(
  patientResult: PatientConflictResult,
  _config?: SelfReviewDialogueConfig
): string {
  const patient = `${patientResult.patientName}（ID: ${patientResult.patientId}）`;

  const conflictsBySource = {
    '剂量': patientResult.conflicts.filter((c) => c.source === '剂量'),
    '配伍': patientResult.conflicts.filter((c) => c.source === '配伍'),
    '跨科': patientResult.conflicts.filter((c) => c.source === '跨科'),
  };

  let sourceDetail = '';
  for (const [source, sourceConflicts] of Object.entries(conflictsBySource)) {
    if (sourceConflicts.length > 0) {
      sourceDetail += `\n【${source}冲突】${sourceConflicts.length} 个`;
      for (const conflict of sourceConflicts.slice(0, 2)) {
        sourceDetail += `\n  - ${conflict.drugs.join('、')}：${conflict.description}`;
      }
      if (sourceConflicts.length > 2) {
        sourceDetail += `\n  ... 还有 ${sourceConflicts.length - 2} 个`;
      }
    }
  }

  return `我是为 ${patient} 开具的所有药品的集合。今天，我们需要进行一次综合的"自审对话"。

【任务说明】
请以第一人称"我们"的视角，对这位患者的整体用药方案进行综合自审和反思。

【患者用药自审报告】
- 用药冲突总数：${patientResult.totalConflicts} 个
- 高危冲突：${patientResult.highSeverityCount} 个
- 中危冲突：${patientResult.mediumSeverityCount} 个
- 低危冲突：${patientResult.lowSeverityCount} 个
- 综合评分：${patientResult.averageScore}（最高：${patientResult.maxScore}）

【冲突分布】${sourceDetail}

【对话要求】
1. 以"我们"的综合视角，写一段 300-400 字的全方位自审对话
2. 从剂量、配伍、跨科三个维度进行综合反思
3. 突出高危和中危冲突的重要性
4. 使用温和的表达，如"我们关注到..."、"我们建议..."、"请医生参考..."
5. 不做有罪推定，而是以"协助完善"为出发点
6. 符合中国医院药房/医保从业者的沟通习惯

【审方视角（必须包含）】
请在独白结束后，以【审方补充】开头提供：
1. 客观的医学建议
2. 优先级处理建议（高/中/低）
3. 具体可操作的建议`;
}

// ============== 自审对话生成器类 =============

/**
 * 自审对话生成器
 *
 * 特点：
 * - 医嘱自我质疑（自审）而非外部审方
 * - 温和语气，使用"我担心..."、"我想确认..."等表达
 * - 可补充审方视角的客观建议
 */
export class SelfReviewDialogueGenerator {
  private config: SelfReviewDialogueConfig;

  constructor(config?: SelfReviewDialogueConfig) {
    this.config = {
      includeReviewAdvice: true,
      tone: 'gentle',
      ...config,
    };
  }

  /**
   * 生成单条冲突的自审对话
   */
  async generateSingleSelfReview(
    conflict: UnifiedConflictDetail,
    patientName?: string,
    mockMode: boolean = false
  ): Promise<SelfReviewDialogueResult> {
    if (mockMode) {
      return generateMockSelfReviewDialogue([conflict], patientName, this.config);
    }

    // 使用 LLM 生成（需要外部调用者提供 LLM 客户端）
    const prompt = buildSingleSelfCheckPrompt(conflict, patientName, this.config);

    // 这里返回 prompt，实际生成由外部 LLM 客户端处理
    return {
      title: `💭 医嘱自审 - ${conflict.source}疑虑`,
      dialogue: `[需要 LLM 生成] ${prompt}`,
      concerns: [`[${conflict.severity}] ${conflict.description}`],
      reviewAdvice: this.config.includeReviewAdvice ? conflict.suggestion : undefined,
      drugs: conflict.drugs,
      severity: conflict.severity as '高危' | '中危' | '低危',
      isMock: false,
    };
  }

  /**
   * 生成多条冲突的自审对话
   */
  async generateMultiSelfReview(
    conflicts: UnifiedConflictDetail[],
    patientName?: string,
    mockMode: boolean = false
  ): Promise<SelfReviewDialogueResult> {
    if (conflicts.length === 0) {
      return {
        title: '✅ 医嘱自审 - 无需担忧',
        dialogue: '经过自审，没有发现问题。',
        concerns: [],
        drugs: [],
        severity: '低危',
        isMock: mockMode,
      };
    }

    // 判断是否主要是跨科冲突
    const crossDeptCount = conflicts.filter((c) => c.source === '跨科').length;
    const isMainlyCrossDept = crossDeptCount > conflicts.length / 2;

    if (mockMode) {
      return generateMockSelfReviewDialogue(conflicts, patientName, this.config);
    }

    const prompt = isMainlyCrossDept
      ? buildCrossDeptDoubtPrompt(conflicts, patientName, this.config)
      : buildMultiInteractionPrompt(conflicts, patientName, this.config);

    return {
      title: `💭 医嘱自审 - 多重疑虑`,
      dialogue: `[需要 LLM 生成] ${prompt}`,
      concerns: conflicts.slice(0, 3).map((c) => `[${c.severity}] ${c.description}`),
      reviewAdvice: this.config.includeReviewAdvice ? conflicts[0]?.suggestion : undefined,
      drugs: [...new Set(conflicts.flatMap((c) => c.drugs))],
      severity: conflicts[0]?.severity as '高危' | '中危' | '低危' || '低危',
      isMock: false,
    };
  }

  /**
   * 生成患者综合自审对话
   */
  async generateComprehensiveSelfReview(
    patientResult: PatientConflictResult,
    mockMode: boolean = false
  ): Promise<SelfReviewDialogueResult> {
    if (patientResult.conflicts.length === 0) {
      return {
        title: '✅ 医嘱自审 - 用药方案良好',
        dialogue: `我是为 ${patientResult.patientName} 开具的所有药品。经过自审，我们没有发现需要特别提醒的问题。用药方案各司其职，相信能够顺利帮助患者恢复健康。`,
        concerns: [],
        drugs: [],
        severity: '低危',
        isMock: mockMode,
      };
    }

    if (mockMode) {
      const mockResult = generateMockSelfReviewDialogue(patientResult.conflicts, patientResult.patientName, this.config);
      mockResult.title = `💭 医嘱自审 - ${patientResult.patientName}综合评估`;
      return mockResult;
    }

    const prompt = buildComprehensiveReviewPrompt(patientResult, this.config);

    return {
      title: `💭 医嘱自审 - ${patientResult.patientName}综合评估`,
      dialogue: `[需要 LLM 生成] ${prompt}`,
      concerns: patientResult.conflicts.slice(0, 5).map((c) => `[${c.severity}] ${c.description}`),
      reviewAdvice: this.config.includeReviewAdvice
        ? `高危 ${patientResult.highSeverityCount} 个，中危 ${patientResult.mediumSeverityCount} 个，低危 ${patientResult.lowSeverityCount} 个。建议优先处理高危冲突。`
        : undefined,
      drugs: [...new Set(patientResult.conflicts.flatMap((c) => c.drugs))],
      severity:
        patientResult.highSeverityCount > 0
          ? '高危'
          : patientResult.mediumSeverityCount > 0
            ? '中危'
            : '低危',
      isMock: false,
    };
  }

  /**
   * 生成对话内容（供外部 LLM 使用）
   */
  buildPrompt(
    conflict: UnifiedConflictDetail | UnifiedConflictDetail[],
    patientName?: string
  ): string {
    if (Array.isArray(conflict)) {
      const crossDeptCount = conflict.filter((c) => c.source === '跨科').length;
      const isMainlyCrossDept = crossDeptCount > conflict.length / 2;
      return isMainlyCrossDept
        ? buildCrossDeptDoubtPrompt(conflict, patientName, this.config)
        : buildMultiInteractionPrompt(conflict, patientName, this.config);
    }
    return buildSingleSelfCheckPrompt(conflict, patientName, this.config);
  }

  /**
   * 解析 LLM 输出中的审方补充
   */
  parseReviewAdvice(output: string): string | undefined {
    const match = output.match(/【审方补充】([\s\S]*?)$/);
    return match ? match[1].trim() : undefined;
  }
}

// ============== 导出快捷函数 =============

/**
 * 生成单条冲突的自审对话
 */
export async function generateSingleSelfReviewDialogue(
  conflict: UnifiedConflictDetail,
  patientName?: string,
  mockMode: boolean = false
): Promise<SelfReviewDialogueResult> {
  const generator = new SelfReviewDialogueGenerator();
  return generator.generateSingleSelfReview(conflict, patientName, mockMode);
}

/**
 * 生成多条冲突的自审对话
 */
export async function generateMultiSelfReviewDialogue(
  conflicts: UnifiedConflictDetail[],
  patientName?: string,
  mockMode: boolean = false
): Promise<SelfReviewDialogueResult> {
  const generator = new SelfReviewDialogueGenerator();
  return generator.generateMultiSelfReview(conflicts, patientName, mockMode);
}

/**
 * 生成患者综合自审对话
 */
export async function generateComprehensiveSelfReviewDialogue(
  patientResult: PatientConflictResult,
  mockMode: boolean = false
): Promise<SelfReviewDialogueResult> {
  const generator = new SelfReviewDialogueGenerator();
  return generator.generateComprehensiveSelfReview(patientResult, mockMode);
}

// ============== 语气温和性检查 =============

/** 禁止使用的指责性词汇 */
const FORBIDDEN_WORDS = [
  '错误',
  '危险',
  '违规',
  '违法',
  '致命',
  '事故',
  '追究',
  '责任',
  '处罚',
  '惩罚',
  '有罪',
  '定罪',
  '审判',
  '指控',
  '罪名',
];

/** 温和性检查结果 */
export interface ToneCheckResult {
  /** 是否通过 */
  passed: boolean;
  /** 问题词汇列表 */
  issues: string[];
  /** 建议 */
  suggestions: string[];
}

/**
 * 检查文本的语气温和性
 */
export function checkToneGentleness(text: string): ToneCheckResult {
  const issues: string[] = [];
  const suggestions: string[] = [];

  // 检查禁止词汇
  for (const word of FORBIDDEN_WORDS) {
    if (text.includes(word)) {
      issues.push(`包含禁止词汇：${word}`);
      suggestions.push(`建议使用更温和的表达，如"关注"、"建议"、"请核实"等`);
    }
  }

  // 检查过于强烈的表达
  if (text.includes('你错了')) {
    issues.push('包含指责性表达：你错了');
    suggestions.push('建议使用"我想确认..."、"请您参考..."等温和表达');
  }

  if (text.includes('这是危险的')) {
    issues.push('包含过于强烈的警告');
    suggestions.push('建议使用"我有些担心..."等温和表达');
  }

  return {
    passed: issues.length === 0,
    issues,
    suggestions: [...new Set(suggestions)],
  };
}
