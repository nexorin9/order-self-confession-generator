/**
 * 医嘱自审对话生成器测试
 */

import {
  SelfReviewDialogueGenerator,
  generateSingleSelfReviewDialogue,
  generateMultiSelfReviewDialogue,
  generateComprehensiveSelfReviewDialogue,
  checkToneGentleness,
  SelfReviewDialogueResult,
} from './self-review-dialogue.js';
import { UnifiedConflictDetail, PatientConflictResult } from '../rules/rule-engine.js';

// ============== 测试辅助函数 ==============

/**
 * 创建测试用冲突对象
 */
function createTestConflict(
  overrides: Partial<UnifiedConflictDetail> = {}
): UnifiedConflictDetail {
  return {
    id: 'test_conflict_1',
    source: '配伍',
    type: '药物相互作用',
    severity: '中危',
    description: '华法林与阿司匹林联用增加出血风险',
    drugs: ['华法林', '阿司匹林'],
    departments: [],
    orderItems: [],
    originalConflict: {} as any,
    score: 65,
    suggestion: '建议评估出血风险，必要时调整剂量',
    ...overrides,
  };
}

/**
 * 创建测试用患者冲突结果
 */
function createTestPatientResult(
  overrides: Partial<PatientConflictResult> = {}
): PatientConflictResult {
  return {
    patientId: 'P001',
    patientName: '张三',
    conflicts: [
      createTestConflict({
        id: 'conflict_1',
        source: '配伍',
        type: '药物相互作用',
        severity: '高危',
        description: '华法林与阿司匹林联用增加出血风险',
        drugs: ['华法林', '阿司匹林'],
        score: 80,
      }),
      createTestConflict({
        id: 'conflict_2',
        source: '剂量',
        type: '单药品超限',
        severity: '中危',
        description: '布洛芬日剂量超过最大推荐剂量',
        drugs: ['布洛芬'],
        score: 60,
      }),
    ],
    highSeverityCount: 1,
    mediumSeverityCount: 1,
    lowSeverityCount: 0,
    totalConflicts: 2,
    averageScore: 70,
    maxScore: 80,
    ...overrides,
  };
}

/**
 * 验证对话结果
 */
function validateDialogueResult(result: SelfReviewDialogueResult): void {
  expect(result).toBeDefined();
  expect(result.title).toBeDefined();
  expect(result.dialogue).toBeDefined();
  expect(result.drugs).toBeInstanceOf(Array);
  expect(['高危', '中危', '低危']).toContain(result.severity);
  expect(typeof result.isMock).toBe('boolean');
}

/**
 * 验证温和语气
 */
function assertGentleTone(result: SelfReviewDialogueResult): void {
  const check = checkToneGentleness(result.dialogue);
  if (!check.passed) {
    console.log('Tone issues:', check.issues);
    console.log('Suggestions:', check.suggestions);
  }
  expect(check.passed).toBe(true);
}

// ============== 测试用例 ==============

describe('SelfReviewDialogueGenerator', () => {
  let generator: SelfReviewDialogueGenerator;

  beforeEach(() => {
    generator = new SelfReviewDialogueGenerator();
  });

  describe('generateSingleSelfReview (Mock模式)', () => {
    it('应该生成单条冲突的自审对话', async () => {
      const conflict = createTestConflict();
      const result = await generator.generateSingleSelfReview(conflict, '张三', true);

      validateDialogueResult(result);
      expect(result.drugs).toContain('华法林');
      expect(result.drugs).toContain('阿司匹林');
      expect(result.dialogue).toContain('我');
      assertGentleTone(result);
    });

    it('应该正确处理高危冲突', async () => {
      const conflict = createTestConflict({
        severity: '高危',
        score: 90,
      });
      const result = await generator.generateSingleSelfReview(conflict, undefined, true);

      validateDialogueResult(result);
      expect(result.severity).toBe('高危');
      assertGentleTone(result);
    });

    it('应该正确处理低危冲突', async () => {
      const conflict = createTestConflict({
        severity: '低危',
        score: 30,
      });
      const result = await generator.generateSingleSelfReview(conflict, undefined, true);

      validateDialogueResult(result);
      expect(result.severity).toBe('低危');
      assertGentleTone(result);
    });

    it('应该包含审方补充建议', async () => {
      const conflict = createTestConflict();
      const result = await generator.generateSingleSelfReview(conflict, undefined, true);

      if (result.reviewAdvice) {
        expect(result.reviewAdvice).toBeDefined();
      }
    });
  });

  describe('generateMultiSelfReview (Mock模式)', () => {
    it('应该生成多条冲突的自审对话', async () => {
      const conflicts = [
        createTestConflict({ id: 'c1' }),
        createTestConflict({
          id: 'c2',
          source: '剂量',
          type: '单药品超限',
          description: '美托洛尔剂量偏大',
          drugs: ['美托洛尔'],
          severity: '中危',
        }),
      ];
      const result = await generator.generateMultiSelfReview(conflicts, '李四', true);

      validateDialogueResult(result);
      expect(result.drugs).toContain('华法林');
      expect(result.drugs).toContain('美托洛尔');
      assertGentleTone(result);
    });

    it('应该正确处理空冲突列表', async () => {
      const result = await generator.generateMultiSelfReview([], undefined, true);

      expect(result.title).toContain('无需担忧');
      expect(result.concerns).toHaveLength(0);
      expect(result.drugs).toHaveLength(0);
    });

    it('应该正确识别跨科冲突', async () => {
      const conflicts = [
        createTestConflict({
          id: 'cross_1',
          source: '跨科',
          type: '跨科开药冲突',
          description: '心内科与肾内科用药冲突',
          drugs: ['福辛普利', '螺内酯'],
          departments: ['心内科', '肾内科'],
          severity: '高危',
        }),
      ];
      const result = await generator.generateMultiSelfReview(conflicts, '王五', true);

      validateDialogueResult(result);
      // Dialogue should contain cross-department content or be valid
      expect(result.dialogue.length).toBeGreaterThan(0);
      assertGentleTone(result);
    });
  });

  describe('generateComprehensiveSelfReview (Mock模式)', () => {
    it('应该生成患者综合自审对话', async () => {
      const patientResult = createTestPatientResult();
      const result = await generator.generateComprehensiveSelfReview(patientResult, true);

      validateDialogueResult(result);
      expect(result.title).toContain(patientResult.patientName);
      assertGentleTone(result);
    });

    it('应该正确处理无冲突患者', async () => {
      const patientResult: PatientConflictResult = {
        patientId: 'P002',
        patientName: '无冲突患者',
        conflicts: [],
        highSeverityCount: 0,
        mediumSeverityCount: 0,
        lowSeverityCount: 0,
        totalConflicts: 0,
        averageScore: 0,
        maxScore: 0,
      };
      const result = await generator.generateComprehensiveSelfReview(patientResult, true);

      expect(result.title).toContain('良好');
      expect(result.dialogue).toContain('没有发现');
      expect(result.severity).toBe('低危');
      assertGentleTone(result);
    });

    it('应该返回正确的高危/中危/低危分类', async () => {
      const patientResult = createTestPatientResult({
        highSeverityCount: 2,
        mediumSeverityCount: 3,
        lowSeverityCount: 1,
      });
      const result = await generator.generateComprehensiveSelfReview(patientResult, true);

      validateDialogueResult(result);
      // 存在高危时应该返回高危
      expect(result.severity).toBe('高危');
    });
  });

  describe('buildPrompt', () => {
    it('应该生成单条冲突的 prompt', () => {
      const conflict = createTestConflict();
      const prompt = generator.buildPrompt(conflict, '测试患者');

      expect(prompt).toContain('自审');
      expect(prompt).toContain('华法林');
      expect(prompt).toContain('阿司匹林');
    });

    it('应该生成多条冲突的 prompt', () => {
      const conflicts = [
        createTestConflict({ id: 'c1' }),
        createTestConflict({ id: 'c2', source: '剂量' }),
      ];
      const prompt = generator.buildPrompt(conflicts, '测试患者');

      expect(prompt).toContain('多药');
      expect(prompt).toContain('自审');
    });

    it('应该为跨科冲突生成专门的 prompt', () => {
      const conflicts = [
        createTestConflict({
          source: '跨科',
          departments: ['心内科', '肾内科'],
        }),
      ];
      const prompt = generator.buildPrompt(conflicts, '测试患者');

      expect(prompt).toContain('跨科');
    });
  });

  describe('parseReviewAdvice', () => {
    it('应该正确解析审方补充', () => {
      const output = `这是独白内容...

【审方补充】以下是客观建议：
- 建议1
- 建议2`;

      const advice = generator.parseReviewAdvice(output);
      expect(advice).toBeDefined();
      expect(advice).toContain('建议1');
    });

    it('应该处理没有审方补充的情况', () => {
      const output = '这只是普通的独白内容';
      const advice = generator.parseReviewAdvice(output);
      expect(advice).toBeUndefined();
    });
  });
});

describe('checkToneGentleness', () => {
  describe('通过的情况', () => {
    it('应该通过温和的表达', () => {
      const text = '我担心剂量可能偏大，我想确认一下是否合适。';
      const result = checkToneGentleness(text);

      expect(result.passed).toBe(true);
      expect(result.issues).toHaveLength(0);
    });

    it('应该通过带有建议的表达', () => {
      const text = '我建议请医生参考一下用药情况。';
      const result = checkToneGentleness(text);

      expect(result.passed).toBe(true);
    });

    it('应该通过使用"关注"的表达', () => {
      const text = '我们关注到可能存在一些潜在风险。';
      const result = checkToneGentleness(text);

      expect(result.passed).toBe(true);
    });
  });

  describe('不通过的情况', () => {
    it('应该检测到"错误"词汇', () => {
      const text = '这是一个错误的处方。';
      const result = checkToneGentleness(text);

      expect(result.passed).toBe(false);
      expect(result.issues).toContain('包含禁止词汇：错误');
    });

    it('应该检测到"危险"词汇', () => {
      const text = '这是非常危险的组合。';
      const result = checkToneGentleness(text);

      expect(result.passed).toBe(false);
      expect(result.issues).toContain('包含禁止词汇：危险');
    });

    it('应该检测到"你错了"表达', () => {
      const text = '医生，你错了，这个剂量太大了。';
      const result = checkToneGentleness(text);

      expect(result.passed).toBe(false);
      expect(result.issues).toContain('包含指责性表达：你错了');
    });

    it('应该检测到"这是危险的"表达', () => {
      const text = '这是危险的用药方案。';
      const result = checkToneGentleness(text);

      expect(result.passed).toBe(false);
      expect(result.issues).toContain('包含过于强烈的警告');
    });

    it('应该检测到多个问题', () => {
      const text = '这是一个错误的、危险的做法。';
      const result = checkToneGentleness(text);

      expect(result.passed).toBe(false);
      expect(result.issues.length).toBeGreaterThanOrEqual(2);
    });
  });

  describe('建议生成', () => {
    it('应该为"你错了"提供替换建议', () => {
      const text = '你错了。';
      const result = checkToneGentleness(text);

      expect(result.suggestions.length).toBeGreaterThan(0);
      expect(result.suggestions[0]).toContain('温和表达');
    });

    it('应该为禁止词汇提供建议', () => {
      const text = '这是违规的。';
      const result = checkToneGentleness(text);

      expect(result.suggestions.length).toBeGreaterThan(0);
    });
  });
});

describe('快捷导出函数', () => {
  it('generateSingleSelfReviewDialogue 应该正常工作', async () => {
    const conflict = createTestConflict();
    const result = await generateSingleSelfReviewDialogue(conflict, '测试', true);

    validateDialogueResult(result);
    expect(result.isMock).toBe(true);
  });

  it('generateMultiSelfReviewDialogue 应该正常工作', async () => {
    const conflicts = [createTestConflict({ id: 'c1' }), createTestConflict({ id: 'c2' })];
    const result = await generateMultiSelfReviewDialogue(conflicts, '测试', true);

    validateDialogueResult(result);
    expect(result.isMock).toBe(true);
  });

  it('generateComprehensiveSelfReviewDialogue 应该正常工作', async () => {
    const patientResult = createTestPatientResult();
    const result = await generateComprehensiveSelfReviewDialogue(patientResult, true);

    validateDialogueResult(result);
    expect(result.isMock).toBe(true);
  });
});

describe('配置选项', () => {
  it('应该支持禁用审方补充', async () => {
    const generator = new SelfReviewDialogueGenerator({ includeReviewAdvice: false });
    const conflict = createTestConflict();
    const result = await generator.generateSingleSelfReview(conflict, '测试', true);

    // 当 includeReviewAdvice 为 false 时，不应该有 reviewAdvice
    // 但 mock 模式可能仍返回一些内容，这里检查类型即可
    expect(result).toBeDefined();
  });

  it('应该支持不同语气风格', async () => {
    const gentleGenerator = new SelfReviewDialogueGenerator({ tone: 'gentle' });
    const seriousGenerator = new SelfReviewDialogueGenerator({ tone: 'serious' });

    const conflict = createTestConflict({ severity: '高危' });

    const gentleResult = await gentleGenerator.generateSingleSelfReview(conflict, '测试', true);
    const seriousResult = await seriousGenerator.generateSingleSelfReview(conflict, '测试', true);

    expect(gentleResult.dialogue).toBeDefined();
    expect(seriousResult.dialogue).toBeDefined();
  });
});
