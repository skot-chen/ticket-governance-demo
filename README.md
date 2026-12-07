# 工单治理工作流 Demo · Ticket Governance Workflow

> **11字段标准化 → 三维度分析（时长/类型/办法）→ 4项KPI → P0/P1/P2优先级矩阵 → PDCA闭环**。导入任何符合模板的工单表，看板上的每个数字、表格、结论和改进建议都会按你的数据重新计算。自带 30 单虚构示例。

[在线看板 Demo](https://skot-chen.github.io/ticket-governance-demo/dashboard/) · [Excel 模板](template/工单治理模板.xlsx) · [下载 Windows exe](https://github.com/skot-chen/ticket-governance-demo/releases)

**中 / EN**：右上角按钮切换中英文（English: [English dashboard](https://skot-chen.github.io/ticket-governance-demo/dashboard/?lang=en) · [English template](template/ticket_template_en.xlsx)）。

---

## 快速开始

1. **打开在线看板**：访问 [在线地址](https://skot-chen.github.io/ticket-governance-demo/dashboard/)，等待图表加载。
2. **准备数据**：下载 `data/sample_30.xlsx` 查看示例，或下载 `template/工单治理模板.xlsx` 填入真实工单。
3. **导入 Excel**：把 Excel 文件拖入看板，或点击上传区域，页面会在浏览器本地读取并计算。
4. **查看分析**：按月份、产品、处理人、SLA 阈值（8 / 24 / 48 / 72 小时）筛选，所有内容同步重算。
5. **导出**：「导出 Excel 汇总」生成总览 / 问题分类 / 处理办法 / 改进建议 / 超时工单 5 个工作表；「导出一页纸 PDF」用浏览器打印。

不依赖任何外部库，断网也能用：Excel 读写用自带的 `dashboard/xlsx-lite.js`（浏览器自带的解压功能），图表是自己画的 SVG。只支持 `.xlsx`，旧版 `.xls` 请先另存为 `.xlsx`。

### 本地运行

直接双击 `dashboard/index.html`，或在仓库根目录启动静态服务器：

```bash
python3 -m http.server 8080
```

然后打开 `http://127.0.0.1:8080/dashboard/`。

### Windows exe

从 [GitHub Releases](https://github.com/skot-chen/ticket-governance-demo/releases) 下载 Windows 安装包。安装后打开 `ticket-governance-demo` 即可使用同一套看板。

本地构建桌面版：

```bash
cd electron
npm install
npm start
npm run pack:win
```

发布新版本时保持 Electron 版本和 Git tag 一致，例如：

```bash
git tag v0.1.0
git push origin v0.1.0
```

推送 `v*` tag 后，GitHub Actions 会在 Windows 环境构建 exe 并发布到 Releases。

## 目录结构

```
ticket-governance-demo/
├── dashboard/
│   ├── index.html            # 看板页面（界面）
│   ├── engine.js             # 计算：读表、KPI、结论、P0/P1/P2、预期效果、导出
│   ├── xlsx-lite.js          # 零依赖 .xlsx 读写
│   └── sample.js             # 内置 30 单示例（由 data/sample_30.xlsx 生成）
├── data/sample_30.xlsx       # 30 单虚构样例
├── template/工单治理模板.xlsx # 模板
├── test/                     # node --test 自动测试
├── electron/                 # Electron 桌面版与 Windows 打包配置
└── .github/workflows/        # Pages 发布与 Release 构建
```

### 测试

```bash
npm test          # 11 项测试：示例数据、日期解析、换数据后内容全部跟着变、筛选、SLA 阈值、导出
npm run sample    # 修改 data/sample_30.xlsx 后重新生成 dashboard/sample.js
```

## 方法摘要

- **字段标准化（11字段）**：单号/报障人/创建时间/问题描述/产品类型/问题分类/处理办法/Bug单号/完成时间/结单时间/处理人。分类与办法用枚举，Bug 单必填。
- **4 项 KPI**：单量与负载（人均、日均、峰值、环比）、问题集中度（前 3 类占比）、SLA 与超时（达成率、MTTR、中位数）、办法有效性（可前置自助比例）。
- **三维度**：时长分段（≤4h / 4-12h / 12-SLA / 超时）找长尾；类型排行找集中点；办法按平均时长和 SLA 内完成率排序。
- **优先级**：每个分类按「单量占比 × (1+超时率) × (1+研发占比)」打分，前 4 名生成 P0/P1/P2 卡片，附原因、建议动作、负责方和验收目标。
- **闭环**：PDCA，周会以看板为材料，下月同口径复测验收。

## GitHub Pages

GitHub Actions 会发布看板、样例数据和 Excel 模板。在线地址：

`https://skot-chen.github.io/ticket-governance-demo/dashboard/`

仓库首次启用 Pages 时，请在 Settings → Pages 中将 Source 设为 **GitHub Actions**。

## 许可

MIT License

---
*数据为仿真生成，仅用于演示方法与看板形态。*
