# Ticket Governance Workflow Demo

> **11-field standardization → 3-dimension analysis (duration/type/method) → 4 KPIs → P0/P1/P2 matrix → PDCA loop**. Import any ticket sheet that follows the template and every number, table, conclusion and suggestion is recalculated from your data. Ships with 30 made-up sample tickets.

[Live Dashboard](https://skot-chen.github.io/ticket-governance-demo/dashboard/) · [Excel Template](template/工单治理模板.xlsx) · [Download Windows exe](https://github.com/skot-chen/ticket-governance-demo/releases)

## Quick Start

1. **Open the dashboard**: visit the [live dashboard](https://skot-chen.github.io/ticket-governance-demo/dashboard/).
2. **Prepare data**: use `data/sample_30.xlsx` as a sample, or fill in `template/工单治理模板.xlsx` with real tickets.
3. **Import Excel**: drop an Excel file onto the dashboard or use the upload area. Data is read and processed in your browser.
4. **Review results**: filter by month, product, handler and SLA threshold; everything is recalculated.
5. **Export**: "导出 Excel 汇总" writes a 5-sheet summary workbook; "导出一页纸 PDF" prints a one-page report.

No external libraries, works offline: `.xlsx` files are read and written by the bundled `dashboard/xlsx-lite.js`, and charts are plain SVG. Only `.xlsx` is supported (save old `.xls` files as `.xlsx` first).

Run the tests with `npm test`.

## Local Run

Double-click `dashboard/index.html`, or start a static server from the repository root:

```bash
python3 -m http.server 8080
```

Open `http://127.0.0.1:8080/dashboard/`.

## Windows exe

Download the Windows installer from [GitHub Releases](https://github.com/skot-chen/ticket-governance-demo/releases). It opens the same dashboard as the web version.

Build locally:

```bash
cd electron
npm install
npm start
npm run pack:win
```

Keep the Electron version and Git tag aligned, for example:

```bash
git tag v0.1.0
git push origin v0.1.0
```

Pushing a `v*` tag triggers the Windows build and publishes the exe to GitHub Releases.

## GitHub Pages

GitHub Actions publishes the dashboard, sample data, and Excel template at:

`https://skot-chen.github.io/ticket-governance-demo/dashboard/`

For a first-time setup, open repository Settings → Pages and select **GitHub Actions** as the source.
