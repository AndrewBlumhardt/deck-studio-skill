# Deck Studio Skill

Deck Studio Skill is a repeatable Scout/Copilot workflow for reviewing training presentations against a sample template and a written guidance file. The first version is intentionally local-first: each reviewer runs the tooling in their own Scout or GitHub Copilot environment, so the analysis consumes the user-facing assistant entitlement rather than requiring a centrally hosted Azure OpenAI or AI Foundry service.

## What this repository contains

This repository has three narrative containers:

| Container | Narrative purpose |
|---|---|
| `skills/` | The repeatable Scout skill instructions. This is the operator playbook that tells Scout how to analyze a deck, when to use deterministic scripts, and how to present recommendations. |
| `src/` | The local deck-processing CLI. It extracts PowerPoint structure, checks timing/style/accessibility signals, validates URLs when requested, and writes machine-readable findings plus a human-readable report. |
| `examples/` and `schemas/` | The reusable contract for guidance files and outputs. Teams can tune these files for different programs without changing code. |

## Current MVP

The current implementation focuses on the fastest useful milestone:

1. Read a `.pptx` file directly from its Open XML package.
2. Extract slide text, notes text, hyperlinks, image counts, font sizes, font faces, and colors.
3. Compare the deck against a guidance file and, when provided, observed fonts/colors from a template deck.
4. Estimate delivery duration and slide density.
5. Flag style, accessibility, URL, template-drift, and structure recommendations.
6. Generate `analysis.json` and `deck-report.md`.

PowerPoint rewriting is deliberately not the first feature. The reliable path is to make the assessment useful first, then add safe deterministic fixes.

## Quick start

```powershell
npm install
npm test
node .\src\cli.js analyze .\path\to\deck.pptx --template .\path\to\template.pptx --guidance .\examples\guidance.yaml --out .\out --check-urls
```

The command writes:

```text
out/
  analysis.json
  deck-report.md
```

## Example guidance file

See [`examples/guidance.yaml`](examples/guidance.yaml). A guidance file describes the expected program shape, timing assumptions, typography minimums, required topics, and accessibility thresholds.

## Why this uses code plus Scout

LLMs are strong at interpreting findings, drafting recommendations, and helping reviewers decide how to improve a talk track. They are weak at consistently honoring PowerPoint coordinates, font sizes, theme colors, and layout constraints. This repo therefore uses deterministic scripts for extraction and scoring, then lets Scout reason over the generated evidence.

## Roadmap

1. Add thumbnail rendering for visual QA.
2. Add template comparison using slide masters and layouts.
3. Add safe deck rewrite operations such as speaker-note insertion, font normalization, and appendix report generation.
4. Add slide-by-slide accept/reject workflows.
5. Add new-program generation from public documentation using a structured slide schema.

