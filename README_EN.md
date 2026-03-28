# Order Confession Generator

> Use LLM to generate first-person "inner monologues" for medical orders, allowing orders to proactively raise concerns about dosages, drug compatibility, and cross-department conflicts, transforming passive prescription review into proactive order self-review dialogue.

## Project Overview

Order Confession Generator is an AI-assisted tool for hospital IT departments, medical insurance offices, and quality control departments. It reads order CSV data, uses a rule engine to detect potential conflicts (dosage, compatibility, cross-department), and generates "first-person inner monologues" for orders in a gentle self-reflective tone to help doctors identify issues before formal review.

## Features

### Core Features

- **CSV Order Parsing**: Supports importing order data in multiple formats
- **Dosage Conflict Detection**: Single drug overdose, cumulative dosage of same-class drugs, unit confusion
- **Compatibility Conflict Detection**: Drug interactions, IV admixture incompatibility, TCM injection compatibility
- **Cross-Department Conflict Detection**: Cross-department prescription conflicts, duplicate medications, treatment duration conflicts
- **LLM Monologue Generation**: Generates first-person "inner monologues" for orders with gentle concern expression
- **Dual Version Reports**: Doctor perspective (monologue-focused) + Reviewer perspective (objective list)
- **Multi-format Output**: JSON / Markdown / HTML (ECharts visualization)

### Tech Stack

- **Runtime**: Node.js (ESM)
- **Language**: TypeScript
- **LLM**: OpenAI API (compatible with custom base URL)
- **Visualization**: ECharts

## Usage

### Installation

```bash
npm install
```

### Configuration

Copy `.env.example` to `.env` and fill in your API Key:

```bash
cp .env.example .env
```

```env
OPENAI_API_KEY=your_api_key_here
OPENAI_BASE_URL=https://api.openai.com/v1
MODEL_NAME=gpt-4o
```

### Running

```bash
# Development mode
npm run dev

# Build and run
npm run build
npm start -- --input data/sample-orders.csv --output reports/

# CLI Arguments
# --input <path>    Input CSV file path
# --output <path>   Output directory path
# --format <type>  Output format: json|html|markdown (default: json)
# --mock           Use mock mode (no API Key required)
# --verbose        Verbose output mode
# --help           Show help information
```

### Sample Output

Output reports contain:

- **Doctor Perspective Report**: Order confession monologue + gentle reminders
- **Reviewer Perspective Report**: Objective conflict list + severity scores
- **HTML Visualization**: Conflict distribution pie chart + severity bar chart

Sample report location: `reports/order-confession-report.md`

## Sample Data

Sample order data is located at `data/sample-orders.csv`, containing:

- Normal order cases
- Dosage overdose cases
- Compatibility conflict cases
- Cross-department conflict cases

## Project Structure

```
order-self-confession-generator/
├── src/
│   ├── cli/           # Command line tool
│   ├── config/        # Configuration management
│   ├── data/          # Rule data files
│   ├── llm/           # LLM API client
│   ├── reports/       # Report generators
│   ├── rules/         # Rule engine
│   ├── types/         # TypeScript type definitions
│   ├── utils/         # Utility functions
│   └── index.ts       # Main entry point
├── data/              # Sample data
├── reports/           # Output reports directory
├── package.json
├── tsconfig.json
└── README.md
```

## Detailed Usage Guide

### Step 1: Prepare Order Data

Organize order data in CSV format, ensuring it contains the following columns:

| Column | Description | Example |
|--------|-------------|---------|
| patientId | Patient ID | P001 |
| patientName | Patient Name | Zhang San |
| gender | Gender | Male/Female |
| age | Age | 65 |
| department | Department | Cardiology |
| doctor | Attending Physician | Dr. Wang |
| admissionDate | Admission Date | 2024-01-15 |
| orderId | Order ID | O001 |
| drugName | Drug Name | Nifedipine SR Tablet |
| dosage | Single Dose | 30 |
| unit | Unit | mg |
| frequency | Frequency | bid |
| route | Administration Route | Oral |
| startTime | Start Time | 2024-01-15 09:00 |
| endTime | End Time | 2024-01-20 09:00 |

**Frequency Code Reference**:

| Code | Meaning | Times per Day |
|------|---------|---------------|
| qd | Once daily | 1 |
| bid | Twice daily | 2 |
| tid | Three times daily | 3 |
| qid | Four times daily | 4 |
| q12h | Every 12 hours | 2 |
| q8h | Every 8 hours | 3 |
| q6h | Every 6 hours | 4 |
| qn | Every night | 1 |
| prn | As needed | 0 (not counted in daily dose) |

### Step 2: Run Analysis

```bash
# Use mock mode (no API Key required)
npm start -- --input data/sample-orders.csv --output reports/ --mock

# Use real API
npm start -- --input data/sample-orders.csv --output reports/ --format json

# Generate HTML visualization report
npm start -- --input data/sample-orders.csv --output reports/ --format html --verbose
```

### Step 3: View Reports

Reports will be output to the specified directory:

- **JSON Report**: `reports/report-{timestamp}.json`
- **Markdown Report**: `reports/report-{timestamp}.md`
- **HTML Report**: `reports/report-{timestamp}.html`

## Conflict Type Reference

### 1. Dosage Conflicts

| Conflict Type | Description | Severity |
|---------------|-------------|----------|
| Single Drug Overdose | Single drug daily dose exceeds maximum recommended dose | High |
| Same-Class Cumulative | Cumulative dose of same-class drugs (e.g., multiple antihypertensives) too high | High |
| Unit Confusion | mg/g/μg unit input errors | High |

**Examples**:
- Nifedipine SR Tablet 30mg bid (daily dose 60mg, exceeds max 45mg) → High
- Using two ACEI drugs simultaneously → High

### 2. Compatibility Conflicts

| Conflict Type | Description | Severity |
|---------------|-------------|----------|
| Drug Interactions | Adverse reactions from combining two drugs | High/Medium |
| IV Admixture Incompatibility | IV drugs mixed causing precipitation/crystallization | High |
| TCM Injection Compatibility | Compatibility conflicts between TCM injections and other drugs | High |

**Examples**:
- Warfarin + Aspirin → Increased bleeding risk (High)
- Digoxin + Furosemide → Furosemide causes hypokalemia, increasing digoxin toxicity risk (High)
- Mannitol + Dexamethasone → IV admixture crystallization (High)

### 3. Cross-Department Conflicts

| Conflict Type | Description | Severity |
|---------------|-------------|----------|
| Cross-Department Prescription Conflict | Drugs prescribed by different departments that may interact | High |
| Cross-Department Duplicate Medication | Same-class drugs prescribed by different departments | Medium |
| Cross-Department Duration Conflict | Same drug used by multiple departments causing overdose | High |

**Examples**:
- Cardiology prescribes ACEI + Nephrology prescribes potassium-sparing diuretic → Hyperkalemia risk (High)
- Surgery prescribes Cefuroxime + Respiratory prescribes Cefixime → Cephalosporin duplication (Low)

## Output Format Reference

### JSON Format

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
      "byDepartment": { "Cardiology": 3, "Endocrinology": 2 }
    }
  },
  "patientResults": [
    {
      "patient": { "id": "P001", "name": "Zhang San", "department": "Cardiology" },
      "conflicts": [...],
      "doctorConfession": "...",
      "reviewerReport": "..."
    }
  ]
}
```

### Markdown Format

Markdown reports contain **dual versions**:

**Doctor Perspective**:
- 💭 Order confession monologue (first person, gentle tone)
- 📌 Core concerns (key issues highlighted)
- Gentle reminders (avoiding accusations)

**Reviewer Perspective**:
- 📊 Statistical analysis (charts displayed)
- Conflict list (graded by severity)
- Objective suggestions (professional medical advice)

### HTML Format

HTML reports contain:
- ECharts visualization charts (pie chart, bar chart)
- Interactive patient cards (click to expand details)
- Responsive design (mobile support)
- Order monologue text highlighted display

## FAQ

### Q: Error "CSV format error"

**A**: Check CSV file format:
1. Ensure file encoding is UTF-8
2. Ensure column names match requirements
3. Ensure date format is `YYYY-MM-DD` or `YYYY-MM-DD HH:MM`
4. Ensure numeric fields don't contain unit symbols (e.g., "30mg" should be "30")

### Q: Error "API Key not configured"

**A**: There are two solutions:
1. Configure real API Key: Edit `.env` file, fill in `OPENAI_API_KEY`
2. Use mock mode: Add `--mock` parameter, no API Key required

### Q: How to generate HTML visualization report?

**A**: Use `--format html` parameter:
```bash
npm start -- --input data/sample-orders.csv --output reports/ --format html
```

### Q: What output formats are supported?

**A**: Three formats supported:
- `--format json` (default): Structured JSON data
- `--format markdown`: Dual-version Markdown report
- `--format html`: ECharts visualization HTML report

### Q: Will large files cause timeout?

**A**: System has built-in optimization:
- Automatically batch process when exceeding 100 patients
- 100 patients per batch with progress display
- Resume support (within 24 hours)

### Q: How to view detailed debug information?

**A**: Use `--verbose` parameter:
```bash
npm start -- --input data/sample-orders.csv --verbose
```

### Q: How is conflict severity scored?

**A**: System scores on 0-100 scale:
- **High**: ≥70 points (e.g., drug interaction causing toxicity risk)
- **Medium**: 40-69 points (e.g., same-class drug accumulation)
- **Low**: <40 points (e.g., minor cross-department duplicate medication)

### Q: Can I customize the API endpoint?

**A**: Yes. Configure `OPENAI_BASE_URL` in `.env`, supports custom server endpoints compatible with OpenAI API.

## Use Cases

- Pre-prescription review (physician self-check)
- Medical insurance reconciliation analysis
- Medical record quality control assistance
- Hospital grade review material preparation

## Contact and Technical Support

- **Issue Reporting**: Issues welcome
- **Feature Suggestions**: Pull requests welcome
- **Technical Consultation**: Contact author via donation section

---

## Support the Author

If you find this project helpful, feel free to buy me a coffee! ☕

![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| Chain | Address |
|-------|---------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |
