# Pipeline Intelligence Dashboard

A pipeline analytics tool that generates simulated CRM data with interconnected variables and turns it into actionable diagnostics. Configure your verticals, products, reps, and targets — the engine builds a coherent dataset where every filter combination tells a different, realistic story.

**[Live Demo →](https://antmend.github.io/pipeline-dashboard)**

---

## Why this exists

Most pipeline dashboards are just grouped bar charts on top of raw CRM exports. They show you *what* happened but not *why*, and they definitely don't tell you what's likely to happen next.

A VP of Sales looking at 200 open deals needs to answer five questions fast:

1. **Are we going to hit target this quarter?** Not "what's our weighted pipeline" — an actual probabilistic answer with scenarios.
2. **Where are deals getting stuck?** Which stages are bottlenecks, which deals are past their expected cycle?
3. **Why are we losing?** And is the loss pattern different for Enterprise Healthcare vs. SMB SaaS?
4. **Which reps need help?** Not just win rates — who has aging deals, who's ramping, who's overloaded?
5. **How much pipeline is at risk right now?** Dollar value, not just count.

This dashboard answers all five in one view, with filters that let you slice by vertical, product, and rep to see how the answers change for each segment.

---

## How the data engine works

The core idea: **every input variable interacts with every other variable.** Nothing is cosmetic.

### Deal generation model

Each simulated deal is built from the intersection of three profiles:

```
Effective Win Rate = Vertical WR × (Product WR / baseline) × Rep Ramp Modifier
Effective Cycle    = avg(Vertical Cycle, Product Cycle) × gaussian(μ=1, σ=0.2)
Deal Value         = gaussian(product midpoint, product range/4)
Loss Reason        = weighted_pick(Vertical Loss Profile × Deal Band Adjustments)
```

**Verticals** carry a full behavioral profile — not just a label. Healthcare has an 18% base win rate, 65-day cycles, and loses deals primarily to "Timing" and "No Decision." SaaS has 27% win rate, 35-day cycles, and loses to "Competitor" and "Price." These are based on published B2B SaaS benchmarks, and they're fully editable.

**Products** aren't just price tiers. Starter has a 32% win rate and 22-day cycle. Enterprise has 15% and 65 days. When you cross Enterprise × Healthcare, you get a very different animal than Starter × SaaS — and the data reflects that.

**Rep ramp** is time-based. Under 3 months = 30% of full capacity. 3–6 months = 50%. 6–12 = 75%. 12+ = full. This multiplier directly affects win rates for that rep's deals.

**Loss reasons** are weighted by industry profile *and* adjusted by deal band. Enterprise deals lose more to "Price" and "No Decision." SMB deals lose more to "Competitor." These aren't random assignments — they're probability-weighted picks that produce realistic distributions.

### Deal lifecycle

Deals progress through a time-based funnel:

| Age vs. Cycle | Stage | Can Close? |
|---|---|---|
| 0–25% | Discovery | No |
| 25–50% | Qualification | 10% drop to Closed Lost |
| 50–75% | Proposal | 10% drop to Closed Lost |
| 75–100% | Negotiation | 15% drop to Closed Lost |
| 100%+ | Mature | Closes Won or Lost per effective WR |

This means your pipeline always has realistic stage distribution. Early deals sit in Discovery. Only mature deals resolve. Some fall out mid-funnel (stalled, ghosted, disqualified). The win rate you see in the dashboard reflects actual closed outcomes, not a coin flip at generation time.

### Key design decisions

| Decision | Rationale |
|---|---|
| Gaussian noise on cycles | Real deals don't follow a fixed timeline. σ=0.2 produces ±20% variation which matches typical CRM data. |
| Blended vertical+product cycles | Neither vertical nor product alone determines cycle length. A 50/50 blend captures both market dynamics and deal complexity. |
| Band-adjusted loss weights | Enterprise deals fail for different reasons than SMB. Applying multipliers (1.3×–1.4×) to specific reasons by band produces believable loss distributions. |
| Ramp as a WR multiplier | Simplification. In production you'd also adjust deal volume and deal size for ramping reps. V1 focuses on conversion impact. |
| Minimum 50 deals | Below 50, the analytics have too much variance to be useful. Capped at 500 for performance. |

---

## Features

### Configuration Wizard (5 steps)

**Company** — name, quarterly revenue target, number of deals to simulate (50–500).

**Verticals** — pick from 6 industries with pre-loaded B2B benchmarks. Each expands to show win rate, cycle days, and loss reason distribution — all editable. Warning banner: *"These are industry benchmarks. Override with your own data if you have it."*

**Products** — 3 default tiers (Starter/Professional/Enterprise) with win rate, cycle, and deal size range. Add or remove tiers. Each has an "Adjust" panel for fine-tuning.

**Reps** — name + start date. Ramp level computed automatically and shown as a color-coded badge (Ramping → 50% → 75% → Full).

**Launch** — review summary, generate pipeline.

### Pipeline Overview

Six KPI cards: Open Pipeline, Won Revenue, Win Rate, Avg Cycle, Velocity ($/day), Attainment (% of target). All color-coded by health thresholds.

Four chart panels: Pipeline by Stage (horizontal bars), Why Deals Are Lost (donut + legend), Win Rate by Vertical, Revenue by Product.

Rep Performance table with pipeline, closed won, and win rate bars.

**Global filters** — Vertical, Product, Rep dropdowns. Every panel, chart, and table responds to filters. Clear button to reset.

### Pipeline Health & Diagnostics

**Health Score (0–100)** — circular gauge weighted by pipeline value at risk. Green ≥70, amber ≥45, red below. Calculated as: healthy deal value minus penalties for aging (20%) and stuck (50%) deal value.

**Diagnostic Alerts** — auto-generated based on data patterns:
- 🔴 Stuck deals: count and dollar value past 80% of expected cycle
- 🟡 Bottleneck detection: stage with disproportionately high value concentration
- 🟡 Weak conversion: identifies worst stage-to-stage transition below 60%
- 🔵 Speed insight: flags when fast-closing deals (<45d) win at significantly higher rates

**Stage Conversion Funnel** — proportional bars showing how many deals pass from each stage to the next. Conversion percentages between stages, color-coded by health.

**Stage Velocity** — per stage: deal count, average age, total value, and health bar showing how close deals are to their expected cycle.

### Forecast vs. Target

**Quota Attainment Forecast** — stacked progress bar (Closed Won + Weighted Pipeline) against target line. Hit Probability percentage.

**Three scenarios:**
- **Worst Case** — only Negotiation-stage deals close at their weighted probability
- **Expected** — all open deals weighted by individual win probability
- **Best Case** — all open deals close

Each shows dollar value and gap/surplus against target.

**Gap Analysis** — if expected falls short of target, calculates how many additional deals you'd need at current avg deal size and win rate to close the gap.

**Weighted Forecast by Stage** — raw value vs. probability-weighted value per stage. Shows why $4M in Discovery is really only $400K of forecastable revenue.

**Expected Close Timeline** — groups open deals by remaining cycle time (0–30d, 30–60d, 60–90d, 90d+). Shows when pipeline is likely to convert.

### Deal Table

**Filter tabs** — All, Open, At Risk, Won, Lost. Each with live count.

**Risk detection:**
- **Stuck** (red) — past 80% of expected cycle, still open
- **Aging** (amber) — 60–80% of expected cycle
- **On Track** (green) — under 60%

Alert banner when stuck deals exist, with "View At Risk" shortcut.

**Sortable columns** — Deal ID, Rep, Value, Stage, Product, Vertical, Age, Health. Click to sort asc/desc.

**Expandable rows** — click any deal to see: Deal Band, Expected Cycle, Win Probability, Created Date, Loss Reason (if closed lost), and a visual Cycle Progress bar.

**Pagination** — 15 deals per page.

---

## Running locally

```bash
git clone https://github.com/AntMend/pipeline-dashboard.git
cd pipeline-dashboard
npm install
npm run dev
```

Opens at `http://localhost:5173`.

## Deploying to GitHub Pages

```bash
npm run build
npm run deploy
```

---

## What I'd add in V2

These are deliberate scope cuts, not oversights:

- **CSV import.** Upload a real CRM export instead of simulating. The analytics engine already works on flat deal arrays — just needs a parser and field mapper.
- **CRM integration.** Pull live pipeline from Salesforce or HubSpot via API. The wizard would be replaced by an auth flow and field mapping step.
- **Historical comparison.** Snapshot pipeline state weekly, track how forecast accuracy evolves over time. Requires persistence (localStorage or backend).
- **Rep affinity modeling.** Sarah closes better in Healthcare, Mike in SaaS. Right now rep performance varies only by ramp. V2 would add vertical×rep affinity multipliers.
- **Deal correlation.** If one enterprise deal in Financial Services slips, related deals probably slip too. A correlation model would capture systemic risk.
- **Cohort analysis.** Compare deals created in different months to identify trends in cycle length, win rate, or loss patterns over time.
- **Export to PDF.** One-click executive summary report with the key charts and metrics for board decks.

---

## Stack

React 19 · Recharts · Vite · JavaScript

All computation runs client-side. No data leaves the browser. No backend, no external APIs, no tracking.

---

Built by [Antonio Mendoza](https://github.com/AntMend)
