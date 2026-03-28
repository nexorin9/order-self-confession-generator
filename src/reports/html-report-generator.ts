/**
 * HTML可视化报告生成器
 *
 * 使用ECharts图表展示冲突分布和严重程度
 * 生成独立的HTML文件（无外部依赖）
 */

import type {
  ConflictAnalysisResult,
  PatientConflictResult,
  ConflictSource,
  ConflictSeverity,
} from '../rules/rule-engine.js';
import type { DualReport } from './dual-report-generator.js';

// ============== 类型定义 ==============

/** HTML报告配置 */
export interface HtmlReportConfig {
  /** 报告标题 */
  title?: string;
  /** 图表宽度 */
  chartWidth?: number;
  /** 是否显示详情面板 */
  showDetailPanel?: boolean;
  /** 主题颜色 */
  theme?: 'light' | 'dark';
}

/** 冲突数据用于图表 */
interface ChartData {
  bySource: { name: string; value: number; color: string }[];
  bySeverity: { name: string; value: number; color: string }[];
  byDepartment: { name: string; value: number }[];
  patientsWithConflicts: number;
  totalPatients: number;
  highRiskPatients: string[];
}

// ============== 颜色配置 ==============

const SEVERITY_COLORS: Record<ConflictSeverity, string> = {
  '高危': '#dc2626',
  '中危': '#f59e0b',
  '低危': '#3b82f6',
};

const SOURCE_COLORS: Record<ConflictSource, string> = {
  '剂量': '#8b5cf6',
  '配伍': '#f59e0b',
  '跨科': '#10b981',
};

const THEME_COLORS = {
  light: {
    background: '#ffffff',
    text: '#1f2937',
    subtext: '#6b7280',
    border: '#e5e7eb',
    cardBg: '#f9fafb',
  },
  dark: {
    background: '#1f2937',
    text: '#f9fafb',
    subtext: '#9ca3af',
    border: '#374151',
    cardBg: '#111827',
  },
};

// ============== 数据准备 ==============

/**
 * 从分析结果准备图表数据
 */
function prepareChartData(analysisResult: ConflictAnalysisResult): ChartData {
  const { statistics, highRiskPatients } = analysisResult;

  const bySource: { name: string; value: number; color: string }[] = [
    { name: '剂量冲突', value: statistics.bySource['剂量'] || 0, color: SOURCE_COLORS['剂量'] },
    { name: '配伍禁忌', value: statistics.bySource['配伍'] || 0, color: SOURCE_COLORS['配伍'] },
    { name: '跨科冲突', value: statistics.bySource['跨科'] || 0, color: SOURCE_COLORS['跨科'] },
  ].filter((item) => item.value > 0);

  const bySeverity: { name: string; value: number; color: string }[] = [
    { name: '高危', value: statistics.bySeverity['高危'] || 0, color: SEVERITY_COLORS['高危'] },
    { name: '中危', value: statistics.bySeverity['中危'] || 0, color: SEVERITY_COLORS['中危'] },
    { name: '低危', value: statistics.bySeverity['低危'] || 0, color: SEVERITY_COLORS['低危'] },
  ].filter((item) => item.value > 0);

  const byDepartment: { name: string; value: number }[] = Object.entries(
    statistics.byDepartment
  ).map(([name, value]) => ({ name, value }));

  return {
    bySource,
    bySeverity,
    byDepartment,
    patientsWithConflicts: statistics.patientsWithConflicts,
    totalPatients: statistics.totalPatients,
    highRiskPatients: highRiskPatients.map((p) => p.patientName),
  };
}

/**
 * 生成ECharts配置
 */
function generateEChartsConfig(data: ChartData, theme: 'light' | 'dark') {
  const colors = THEME_COLORS[theme];

  return {
    // 冲突来源分布饼图配置
    sourcePie: {
      backgroundColor: 'transparent',
      title: {
        text: '冲突来源分布',
        left: 'center',
        top: 10,
        textStyle: { color: colors.text, fontSize: 16, fontWeight: 'bold' as const },
      },
      tooltip: {
        trigger: 'item',
        formatter: '{b}: {c} ({d}%)',
      },
      legend: {
        bottom: 10,
        data: data.bySource.map((d) => d.name),
        textStyle: { color: colors.subtext },
      },
      series: [
        {
          name: '冲突来源',
          type: 'pie',
          radius: ['40%', '70%'],
          center: ['50%', '50%'],
          avoidLabelOverlap: false,
          itemStyle: {
            borderRadius: 10,
            borderColor: colors.background,
            borderWidth: 2,
          },
          label: {
            show: true,
            formatter: '{b}: {c}',
            color: colors.text,
          },
          emphasis: {
            label: {
              show: true,
              fontSize: 14,
              fontWeight: 'bold' as const,
            },
          },
          data: data.bySource,
        },
      ],
    },

    // 严重程度柱状图配置
    severityBar: {
      backgroundColor: 'transparent',
      title: {
        text: '严重程度分布',
        left: 'center',
        top: 10,
        textStyle: { color: colors.text, fontSize: 16, fontWeight: 'bold' as const },
      },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
      },
      grid: {
        left: '3%',
        right: '4%',
        bottom: '3%',
        top: 50,
        containLabel: true,
      },
      xAxis: {
        type: 'category',
        data: data.bySeverity.map((d) => d.name),
        axisTick: { alignWithLabel: true },
        axisLine: { lineStyle: { color: colors.border } },
        axisLabel: { color: colors.text },
      },
      yAxis: {
        type: 'value',
        axisLine: { lineStyle: { color: colors.border } },
        axisLabel: { color: colors.text },
        splitLine: { lineStyle: { color: colors.border, type: 'dashed' as const } },
      },
      series: [
        {
          name: '冲突数量',
          type: 'bar',
          barWidth: '50%',
          itemStyle: {
            color: (params: { dataIndex: number }) => data.bySeverity[params.dataIndex]?.color || '#3b82f6',
            borderRadius: [4, 4, 0, 0],
          },
          data: data.bySeverity.map((d) => d.value),
        },
      ],
    },

    // 科室分布柱状图配置
    departmentBar: data.byDepartment.length > 0
      ? {
          backgroundColor: 'transparent',
          title: {
            text: '涉及科室分布',
            left: 'center',
            top: 10,
            textStyle: { color: colors.text, fontSize: 16, fontWeight: 'bold' as const },
          },
          tooltip: {
            trigger: 'axis',
            axisPointer: { type: 'shadow' },
          },
          grid: {
            left: '3%',
            right: '4%',
            bottom: '3%',
            top: 50,
            containLabel: true,
          },
          xAxis: {
            type: 'category',
            data: data.byDepartment.map((d) => d.name),
            axisTick: { alignWithLabel: true },
            axisLine: { lineStyle: { color: colors.border } },
            axisLabel: { color: colors.text, rotate: 30 },
          },
          yAxis: {
            type: 'value',
            axisLine: { lineStyle: { color: colors.border } },
            axisLabel: { color: colors.text },
            splitLine: { lineStyle: { color: colors.border, type: 'dashed' as const } },
          },
          series: [
            {
              name: '冲突数量',
              type: 'bar',
              barWidth: '50%',
              itemStyle: {
                color: '#10b981',
                borderRadius: [4, 4, 0, 0],
              },
              data: data.byDepartment.map((d) => d.value),
            },
          ],
        }
      : null,
  };
}

// ============== HTML生成 ==============

/**
 * 生成完整的HTML报告
 */
export function generateHtmlReport(
  analysisResult: ConflictAnalysisResult,
  dualReport: DualReport,
  config: HtmlReportConfig = {}
): string {
  const {
    title = '医嘱自白书 - HTML可视化报告',
    chartWidth = 500,
    theme = 'light',
  } = config;

  const colors = THEME_COLORS[theme];
  const chartData = prepareChartData(analysisResult);
  const chartsConfig = generateEChartsConfig(chartData, theme);

  // 获取有冲突的患者详情
  const patientsWithConflicts = analysisResult.patientResults.filter(
    (p) => p.totalConflicts > 0
  );

  // 生成患者卡片HTML
  const patientCardsHtml = patientsWithConflicts
    .map((patient) => generatePatientCard(patient, dualReport))
    .join('\n');

  // 生成科室图表配置（如果存在）
  const departmentChartHtml = chartsConfig.departmentBar
    ? `<div class="chart-container" style="width: ${chartWidth}px;">
        <div id="departmentChart" style="width: 100%; height: 300px;"></div>
      </div>`
    : '';

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
  <script src="https://cdn.jsdelivr.net/npm/echarts@5.4.3/dist/echarts.min.js"></script>
  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
      background-color: ${colors.background};
      color: ${colors.text};
      line-height: 1.6;
      padding: 20px;
    }
    .header {
      text-align: center;
      padding: 30px 0;
      border-bottom: 2px solid ${colors.border};
      margin-bottom: 30px;
    }
    .header h1 {
      font-size: 28px;
      margin-bottom: 10px;
    }
    .header .subtitle {
      color: ${colors.subtext};
      font-size: 14px;
    }
    .summary-stats {
      display: flex;
      justify-content: center;
      gap: 30px;
      margin-top: 20px;
      flex-wrap: wrap;
    }
    .stat-item {
      text-align: center;
      padding: 15px 25px;
      background: ${colors.cardBg};
      border-radius: 8px;
      border: 1px solid ${colors.border};
    }
    .stat-value {
      font-size: 32px;
      font-weight: bold;
      color: ${colors.text};
    }
    .stat-label {
      font-size: 12px;
      color: ${colors.subtext};
      text-transform: uppercase;
    }
    .high-risk {
      color: ${SEVERITY_COLORS['高危']};
    }
    .medium-risk {
      color: ${SEVERITY_COLORS['中危']};
    }
    .low-risk {
      color: ${SEVERITY_COLORS['低危']};
    }
    .charts-section {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 20px;
      margin: 30px 0;
    }
    .chart-container {
      background: ${colors.cardBg};
      border-radius: 12px;
      border: 1px solid ${colors.border};
      padding: 20px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.05);
    }
    .detail-section {
      margin-top: 40px;
    }
    .section-title {
      font-size: 20px;
      margin-bottom: 20px;
      padding-bottom: 10px;
      border-bottom: 2px solid ${colors.border};
    }
    .patient-card {
      background: ${colors.cardBg};
      border: 1px solid ${colors.border};
      border-radius: 12px;
      margin-bottom: 20px;
      overflow: hidden;
      box-shadow: 0 2px 8px rgba(0,0,0,0.05);
    }
    .patient-header {
      padding: 15px 20px;
      background: linear-gradient(135deg, ${colors.cardBg} 0%, ${colors.border} 100%);
      border-bottom: 1px solid ${colors.border};
      cursor: pointer;
      display: flex;
      justify-content: space-between;
      align-items: center;
      transition: background 0.2s;
    }
    .patient-header:hover {
      background: linear-gradient(135deg, ${colors.border} 0%, ${colors.cardBg} 100%);
    }
    .patient-name {
      font-size: 18px;
      font-weight: bold;
    }
    .patient-meta {
      display: flex;
      gap: 15px;
      font-size: 14px;
      color: ${colors.subtext};
    }
    .severity-badge {
      padding: 4px 12px;
      border-radius: 20px;
      font-size: 12px;
      font-weight: bold;
    }
    .severity-high {
      background: ${SEVERITY_COLORS['高危']};
      color: white;
    }
    .severity-medium {
      background: ${SEVERITY_COLORS['中危']};
      color: white;
    }
    .severity-low {
      background: ${SEVERITY_COLORS['低危']};
      color: white;
    }
    .patient-details {
      padding: 20px;
      display: none;
    }
    .patient-details.expanded {
      display: block;
    }
    .conflict-item {
      padding: 15px;
      margin-bottom: 10px;
      border-radius: 8px;
      border-left: 4px solid;
      background: ${colors.background};
    }
    .conflict-high {
      border-left-color: ${SEVERITY_COLORS['高危']};
    }
    .conflict-medium {
      border-left-color: ${SEVERITY_COLORS['中危']};
    }
    .conflict-low {
      border-left-color: ${SEVERITY_COLORS['低危']};
    }
    .conflict-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 8px;
    }
    .conflict-drugs {
      font-weight: bold;
      font-size: 16px;
    }
    .conflict-source {
      font-size: 12px;
      padding: 2px 8px;
      border-radius: 4px;
      background: ${colors.border};
    }
    .conflict-description {
      color: ${colors.subtext};
      margin: 8px 0;
    }
    .conflict-suggestion {
      font-size: 14px;
      padding: 8px 12px;
      background: ${colors.cardBg};
      border-radius: 4px;
      margin-top: 8px;
    }
    .confession-section {
      margin-top: 15px;
      padding: 15px;
      background: linear-gradient(135deg, #fef3c7 0%, #fde68a 100%);
      border-radius: 8px;
      border: 1px solid #fbbf24;
    }
    .confession-title {
      font-weight: bold;
      margin-bottom: 10px;
      color: #92400e;
    }
    .confession-text {
      font-style: italic;
      line-height: 1.8;
      color: #78350f;
    }
    .footer {
      text-align: center;
      margin-top: 50px;
      padding: 20px;
      color: ${colors.subtext};
      font-size: 12px;
      border-top: 1px solid ${colors.border};
    }
    @media (max-width: 768px) {
      .charts-section {
        flex-direction: column;
        align-items: center;
      }
      .chart-container {
        width: 100% !important;
      }
      .summary-stats {
        flex-direction: column;
        align-items: center;
      }
    }
  </style>
</head>
<body>
  <div class="header">
    <h1>🩺 医嘱自白书 - HTML可视化报告</h1>
    <p class="subtitle">生成时间: ${new Date().toLocaleString('zh-CN')}</p>
    <div class="summary-stats">
      <div class="stat-item">
        <div class="stat-value">${chartData.totalPatients}</div>
        <div class="stat-label">患者总数</div>
      </div>
      <div class="stat-item">
        <div class="stat-value high-risk">${chartData.patientsWithConflicts}</div>
        <div class="stat-label">有冲突患者</div>
      </div>
      <div class="stat-item">
        <div class="stat-value">${analysisResult.statistics.totalConflicts}</div>
        <div class="stat-label">冲突总数</div>
      </div>
      <div class="stat-item">
        <div class="stat-value high-risk">${analysisResult.statistics.bySeverity['高危'] || 0}</div>
        <div class="stat-label">高危</div>
      </div>
      <div class="stat-item">
        <div class="stat-value medium-risk">${analysisResult.statistics.bySeverity['中危'] || 0}</div>
        <div class="stat-label">中危</div>
      </div>
      <div class="stat-item">
        <div class="stat-value low-risk">${analysisResult.statistics.bySeverity['低危'] || 0}</div>
        <div class="stat-label">低危</div>
      </div>
    </div>
  </div>

  <div class="charts-section">
    <div class="chart-container" style="width: ${chartWidth}px;">
      <div id="sourceChart" style="width: 100%; height: 300px;"></div>
    </div>
    <div class="chart-container" style="width: ${chartWidth}px;">
      <div id="severityChart" style="width: 100%; height: 300px;"></div>
    </div>
    ${departmentChartHtml}
  </div>

  <div class="detail-section">
    <h2 class="section-title">📋 患者详情</h2>
    <div class="patients-list">
      ${patientCardsHtml}
    </div>
  </div>

  <div class="footer">
    <p>本报告由医嘱自白书生成器自动生成</p>
    <p>医嘱自审对话，仅供参考，不作为最终医疗决策依据</p>
  </div>

  <script>
    // 初始化图表
    document.addEventListener('DOMContentLoaded', function() {
      // 冲突来源饼图
      var sourceChart = echarts.init(document.getElementById('sourceChart'));
      sourceChart.setOption(${JSON.stringify(chartsConfig.sourcePie)});

      // 严重程度柱状图
      var severityChart = echarts.init(document.getElementById('severityChart'));
      severityChart.setOption(${JSON.stringify(chartsConfig.severityBar)});

      ${chartsConfig.departmentBar ? `
      // 科室分布柱状图
      var departmentChart = echarts.init(document.getElementById('departmentChart'));
      departmentChart.setOption(${JSON.stringify(chartsConfig.departmentBar)});
      ` : ''}

      // 响应式调整
      window.addEventListener('resize', function() {
        sourceChart.resize();
        severityChart.resize();
        ${chartsConfig.departmentBar ? 'departmentChart.resize();' : ''}
      });
    });

    // 展开/收起患者详情
    function togglePatientDetails(patientId) {
      const details = document.getElementById('patient-' + patientId);
      if (details) {
        details.classList.toggle('expanded');
      }
    }
  </script>
</body>
</html>`;
}

/**
 * 生成单个患者卡片HTML
 */
function generatePatientCard(
  patient: PatientConflictResult,
  dualReport: DualReport
): string {
  const maxSeverity = patient.highSeverityCount > 0
    ? '高危'
    : patient.mediumSeverityCount > 0
      ? '中危'
      : '低危';

  const severityClass = maxSeverity === '高危'
    ? 'severity-high'
    : maxSeverity === '中危'
      ? 'severity-medium'
      : 'severity-low';

  // 获取该患者的自审对话
  const patientConfession = dualReport.doctorReport.patientConfessions.find(
    (pc) => pc.patientId === patient.patientId
  );

  // 生成冲突项HTML
  const conflictsHtml = patient.conflicts
    .map((conflict) => {
      const conflictClass = conflict.severity === '高危'
        ? 'conflict-high'
        : conflict.severity === '中危'
          ? 'conflict-medium'
          : 'conflict-low';

      return `
      <div class="conflict-item ${conflictClass}">
        <div class="conflict-header">
          <span class="conflict-drugs">${conflict.drugs.join(' + ')}</span>
          <span class="conflict-source">${conflict.source}</span>
        </div>
        <p class="conflict-description">${conflict.description}</p>
        <div class="conflict-suggestion">
          <strong>建议:</strong> ${conflict.suggestion}
        </div>
      </div>
    `;
    })
    .join('');

  // 自审独白
  const confessionHtml = patientConfession
    ? `
    <div class="confession-section">
      <div class="confession-title">💭 医嘱自白</div>
      <div class="confession-text">${patientConfession.dialogue.dialogue.replace(/\n/g, '<br>')}</div>
    </div>
  `
    : '';

  return `
  <div class="patient-card">
    <div class="patient-header" onclick="togglePatientDetails('${patient.patientId}')">
      <div>
        <div class="patient-name">${patient.patientName}</div>
        <div class="patient-meta">
          <span>ID: ${patient.patientId}</span>
          <span>冲突数: ${patient.totalConflicts}</span>
          <span>最高评分: ${patient.maxScore}</span>
        </div>
      </div>
      <span class="severity-badge ${severityClass}">${maxSeverity}</span>
    </div>
    <div class="patient-details" id="patient-${patient.patientId}">
      ${conflictsHtml}
      ${confessionHtml}
    </div>
  </div>
  `;
}

// ============== 导出快捷函数 ==============

/**
 * 生成HTML可视化报告
 */
export function generateHtmlVisualReport(
  analysisResult: ConflictAnalysisResult,
  dualReport: DualReport,
  config?: HtmlReportConfig
): string {
  return generateHtmlReport(analysisResult, dualReport, config);
}
