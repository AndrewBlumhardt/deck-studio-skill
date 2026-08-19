# Deck Studio

Use this skill when a user wants to assess, improve, or create a training deck from a PowerPoint template and written guidance.

## Operating model

Deck Studio separates judgment from rendering. Scout should reason over the extracted evidence and recommendations, but deterministic scripts should read PowerPoint files, validate URLs, score style rules, and create output artifacts. This avoids the common failure mode where an LLM invents slide geometry or claims a deck follows a template without actually inspecting it.

## Standard workflow

1. Ask the user for the source deck, optional template deck, and guidance file.
2. Run the analyzer:

   ```powershell
   node .\src\cli.js analyze .\path\to\deck.pptx --template .\path\to\template.pptx --guidance .\examples\guidance.yaml --out .\out --check-urls
   ```

3. Read `out\analysis.json` and `out\deck-report.md`.
4. Summarize the highest-impact findings first:
   - duration mismatch
   - slide density
   - required topic gaps
   - broken or risky URLs
   - font and color deviations
   - accessibility concerns
5. Offer two review modes:
   - slide-by-slide review
   - auto-accept safe recommendations
6. Never claim a deck has been corrected unless a revised PPTX has actually been generated and checked.

## Review style

Recommendations should be practical and author-friendly. Prefer language such as "split this slide into two slides" or "raise body text to at least 14pt" instead of vague criticism. When a finding is uncertain because the source PowerPoint does not expose enough metadata, say so plainly.

## Future rewrite workflow

When deck rewriting is implemented, Scout should request confirmation before applying broad changes. The first safe fix category should be additive: create a copy of the deck, add/update speaker notes, and generate an appendix report. More invasive template remapping should remain a separate explicit step.

