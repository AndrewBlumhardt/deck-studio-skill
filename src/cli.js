#!/usr/bin/env node

const { Command } = require("commander");
const { mkdirSync, writeFileSync } = require("fs");
const { resolve } = require("path");
const { readGuidance } = require("./guidance");
const { readPresentation } = require("./pptx-reader");
const { analyzeDeck } = require("./analyzer");
const { renderMarkdownReport } = require("./report");
const { checkUrls } = require("./url-checker");

const program = new Command();

program
  .name("deck-studio")
  .description("Analyze training decks against timing, template, accessibility, and content guidance.")
  .version("0.1.0");

program
  .command("analyze")
  .argument("<deck>", "PowerPoint deck to analyze")
  .option("-g, --guidance <file>", "YAML guidance file", "examples/guidance.yaml")
  .option("-t, --template <file>", "Optional PowerPoint template deck to compare against")
  .option("-o, --out <dir>", "Output directory", "out")
  .option("--check-urls", "Check external hyperlinks and include URL health findings")
  .action(async (deck, options) => {
    const deckPath = resolve(deck);
    const outDir = resolve(options.out);
    const guidance = readGuidance(resolve(options.guidance));
    const presentation = readPresentation(deckPath);
    const templatePresentation = options.template
      ? readPresentation(resolve(options.template))
      : undefined;

    const urlResults = options.checkUrls
      ? await checkUrls(presentation.links.map((link) => link.url))
      : [];

    const analysis = analyzeDeck({ presentation, templatePresentation, guidance, urlResults });
    const report = renderMarkdownReport(analysis);

    mkdirSync(outDir, { recursive: true });
    writeFileSync(resolve(outDir, "analysis.json"), `${JSON.stringify(analysis, null, 2)}\n`);
    writeFileSync(resolve(outDir, "deck-report.md"), report);

    console.log(`Wrote ${resolve(outDir, "analysis.json")}`);
    console.log(`Wrote ${resolve(outDir, "deck-report.md")}`);
  });

program.parseAsync(process.argv).catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});

