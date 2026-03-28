# 医嘱自白书生成器

> 用 LLM 生成医嘱的第一人称"内心独白"，让医嘱主动提出对剂量、配伍、跨科冲突的疑虑，变被动处方审核为主动医嘱自审对话。

## 项目简介

医嘱自白书生成器是一款面向医院信息科、医保办、质控部门的 AI 辅助工具。它读取医嘱 CSV 数据，通过规则引擎检测潜在冲突（剂量、配伍、跨科），再由 LLM 生成医嘱的"第一人称内心独白"，以温和的自我反思语气主动提出疑虑，帮助医生在正式审方前发现问题。

## 功能说明

### 核心功能

- **CSV 医嘱解析**：支持多种格式的医嘱数据导入
- **剂量冲突检测**：单药品超限、同类药品累积剂量、剂量单位混淆
- **配伍禁忌检测**：药物相互作用、输液体外配伍、中药注射剂配伍
- **跨科冲突检测**：跨科开药冲突、重复用药、疗程冲突
- **LLM 独白生成**：生成医嘱第一人称"内心独白"，温和表达疑虑
- **双版本报告**：医生视角（独白为主）+ 审方视角（客观列表）
- **多格式输出**：JSON / Markdown / HTML（ECharts 可视化）

### 技术栈

- **Runtime**: Node.js (ESM)
- **Language**: TypeScript
- **LLM**: OpenAI API (兼容自定义 base URL)
- **Visualization**: ECharts

## 使用方法

### 安装

```bash
npm install
```

### 配置

复制 `.env.example` 为 `.env`，填入 API Key：

```bash
cp .env.example .env
```

```env
OPENAI_API_KEY=your_api_key_here
OPENAI_BASE_URL=https://api.openai.com/v1
MODEL_NAME=gpt-4o
```

### 运行

```bash
# 开发模式
npm run dev

# 构建并运行
npm run build
npm start -- --input data/sample-orders.csv --output reports/

# CLI 参数
# --input <path>    输入 CSV 文件路径
# --output <path>   输出目录路径
# --format <type>   输出格式: json|html|markdown (默认: json)
# --mock            使用 Mock 模式（无需 API Key）
# --verbose         详细输出模式
# --help            显示帮助信息
```

### 示例输出

输出报告包含：

- **医生视角报告**：医嘱自白独白 + 温和提醒
- **审方视角报告**：客观冲突列表 + 严重程度评分
- **HTML 可视化**：冲突分布饼图 + 严重程度柱状图

报告示例路径：`reports/order-confession-report.md`

## 示例数据

示例医嘱数据位于 `data/sample-orders.csv`，包含：

- 正常医嘱案例
- 剂量超限案例
- 配伍禁忌案例
- 跨科冲突案例

## 项目结构

```
order-self-confession-generator/
├── src/
│   ├── cli/           # 命令行工具
│   ├── config/        # 配置管理
│   ├── data/          # 规则数据文件
│   ├── llm/           # LLM API 客户端
│   ├── reports/       # 报告生成器
│   ├── rules/        # 规则引擎
│   ├── types/         # TypeScript 类型定义
│   ├── utils/         # 工具函数
│   └── index.ts       # 主入口
├── data/              # 示例数据
├── reports/           # 输出报告目录
├── package.json
├── tsconfig.json
└── README.md
```

## 详细使用说明

### 第一步：准备医嘱数据

将医嘱数据整理为 CSV 格式，确保包含以下列：

| 列名 | 说明 | 示例 |
|------|------|------|
| patientId | 患者ID | P001 |
| patientName | 患者姓名 | 张三 |
| gender | 性别 | 男/女 |
| age | 年龄 | 65 |
| department | 科室 | 心内科 |
| doctor | 主治医生 | 王医生 |
| admissionDate | 入院日期 | 2024-01-15 |
| orderId | 医嘱ID | O001 |
| drugName | 药品名称 | 硝苯地平缓释片 |
| dosage | 单次剂量 | 30 |
| unit | 单位 | mg |
| frequency | 频次 | bid |
| route | 给药途径 | 口服 |
| startTime | 开始时间 | 2024-01-15 09:00 |
| endTime | 结束时间 | 2024-01-20 09:00 |

**频次代码对照**：

| 代码 | 含义 | 每日次数 |
|------|------|----------|
| qd | 每日一次 | 1 |
| bid | 每日两次 | 2 |
| tid | 每日三次 | 3 |
| qid | 每日四次 | 4 |
| q12h | 每12小时一次 | 2 |
| q8h | 每8小时一次 | 3 |
| q6h | 每6小时一次 | 4 |
| qn | 每晚一次 | 1 |
| prn | 按需服用 | 0 (不计入日剂量) |

### 第二步：运行分析

```bash
# 使用 Mock 模式（无需 API Key）
npm start -- --input data/sample-orders.csv --output reports/ --mock

# 使用真实 API
npm start -- --input data/sample-orders.csv --output reports/ --format json

# 生成 HTML 可视化报告
npm start -- --input data/sample-orders.csv --output reports/ --format html --verbose
```

### 第三步：查看报告

报告将输出到指定目录：

- **JSON 报告**：`reports/report-{timestamp}.json`
- **Markdown 报告**：`reports/report-{timestamp}.md`
- **HTML 报告**：`reports/report-{timestamp}.html`

## 冲突类型说明

### 1. 剂量冲突

| 冲突类型 | 说明 | 严重程度 |
|----------|------|----------|
| 单药品超限 | 单一药品日剂量超过说明书最大剂量 | 高危 |
| 同类药品累积 | 同类药物（如多种降压药）累计剂量过高 | 高危 |
| 单位混淆 | mg/g/μg 单位输入错误 | 高危 |

**示例**：
- 硝苯地平缓释片 30mg bid（日剂量60mg，超过最大剂量45mg）→ 高危
- 同时使用两种 ACEI 类药物 → 高危

### 2. 配伍禁忌

| 冲突类型 | 说明 | 严重程度 |
|----------|------|----------|
| 药物相互作用 | 两药联用产生不良反应 | 高危/中危 |
| 输液体外配伍 | 静脉药物混合产生沉淀/结晶 | 高危 |
| 中药注射剂配伍 | 中药注射剂与其他药物配伍禁忌 | 高危 |

**示例**：
- 华法林 + 阿司匹林 → 增加出血风险（高危）
- 地高辛 + 呋塞米 → 呋塞米导致低钾，增加地高辛中毒风险（高危）
- 甘露醇 + 地塞米松 → 输液配伍析出结晶（高危）

### 3. 跨科冲突

| 冲突类型 | 说明 | 严重程度 |
|----------|------|----------|
| 跨科开药冲突 | 不同科室开具可能相互作用的药物 | 高危 |
| 跨科重复用药 | 不同科室开具同类药物 | 中危 |
| 跨科疗程冲突 | 同一药物多科使用导致过量 | 高危 |

**示例**：
- 心内科开具 ACEI + 肾内科开具保钾利尿剂 → 高钾血症风险（高危）
- 外科开具头孢呋辛 + 呼吸内科开具头孢克肟 → 头孢菌素重复（低危）

## 输出格式说明

### JSON 格式

```json
{
  "header": {
    "generatedAt": "2024-01-20T10:30:00.000Z",
    "totalPatients": 10,
    "patientsWithConflicts": 3,
    "totalConflicts": 5,
    "statistics": {
      "bySource": { "dosage": 2, "compatibility": 2, "crossDept": 1 },
      "bySeverity": { "high": 2, "medium": 2, "low": 1 },
      "byDepartment": { "心内科": 3, "内分泌科": 2 }
    }
  },
  "patientResults": [
    {
      "patient": { "id": "P001", "name": "张三", "department": "心内科" },
      "conflicts": [...],
      "doctorConfession": "...",
      "reviewerReport": "..."
    }
  ]
}
```

### Markdown 格式

Markdown 报告包含**双版本**：

**医生视角**：
- 💭 医嘱自白独白（第一人称，语气温和）
- 📌 核心疑虑（关键问题突出显示）
- 温和提醒（避免指责）

**审方视角**：
- 📊 统计分析（图表展示）
- 冲突列表（按严重程度分级）
- 客观建议（专业医学建议）

### HTML 格式

HTML 报告包含：
- ECharts 可视化图表（饼图、柱状图）
- 可交互患者卡片（点击展开详情）
- 响应式设计（支持移动端）
- 医嘱独白文本高亮展示

## 常见问题 FAQ

### Q: 运行报错 "CSV format error"

**A**: 检查 CSV 文件格式：
1. 确保文件编码为 UTF-8
2. 确保列名与要求一致
3. 确保日期格式为 `YYYY-MM-DD` 或 `YYYY-MM-DD HH:MM`
4. 确保数值字段不包含单位符号（如 "30mg" 应写为 "30"）

### Q: 运行报错 "API Key not configured"

**A**: 有两种解决方式：
1. 配置真实 API Key：编辑 `.env` 文件，填入 `OPENAI_API_KEY`
2. 使用 Mock 模式：添加 `--mock` 参数，无需 API Key

### Q: 如何生成 HTML 可视化报告？

**A**: 使用 `--format html` 参数：
```bash
npm start -- --input data/sample-orders.csv --output reports/ --format html
```

### Q: 支持哪些输出格式？

**A**: 支持三种格式：
- `--format json`（默认）：结构化 JSON 数据
- `--format markdown`：双版本 Markdown 报告
- `--format html`：ECharts 可视化 HTML 报告

### Q: 大文件处理会超时吗？

**A**: 系统内置优化机制：
- 超过 100 个患者自动分批处理
- 每批 100 个患者，带进度显示
- 支持断点续传（24 小时内）

### Q: 如何查看详细调试信息？

**A**: 使用 `--verbose` 参数：
```bash
npm start -- --input data/sample-orders.csv --verbose
```

### Q: 冲突检测的严重程度如何划分？

**A**: 系统按 0-100 分评分：
- **高危**：≥70 分（如药物相互作用导致中毒风险）
- **中危**：40-69 分（如同类药品累积）
- **低危**：<40 分（如轻微跨科重复用药）

### Q: 可以自定义 API 端点吗？

**A**: 可以。在 `.env` 中配置 `OPENAI_BASE_URL`，支持兼容 OpenAI API 的自定义服务端点。

## 适用场景

- 处方前置审核（医生自我检查）
- 医保对账差异分析
- 病案质控辅助
- 等级评审材料准备

## 联系方式和技术支持

- **问题反馈**：欢迎提交 Issue
- **功能建议**：欢迎提交 Pull Request
- **技术咨询**：可通过打赏区块联系作者

---

## 支持作者

如果您觉得这个项目对您有帮助，欢迎打赏支持！
Wechat:gdgdmp
![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| 币种 | 地址 |
|------|------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |
