function analyzeDeck({ presentation, templatePresentation, guidance, urlResults = [] }) {
  const contentSlides = presentation.slides.filter(isContentBearingSlide);
  const estimatedMinutes = estimateDurationMinutes(contentSlides, guidance);
  const templateSignals = templatePresentation ? extractTemplateSignals(templatePresentation) : undefined;
  const findings = [
    ...analyzeDeckStructure(presentation, contentSlides, guidance),
    ...analyzeRequiredTopics(presentation, guidance),
    ...presentation.slides.flatMap((slide) => analyzeSlide(slide, guidance, templateSignals)),
    ...analyzeUrls(urlResults),
  ];

  return {
    generatedAt: new Date().toISOString(),
    deck: {
      fileName: presentation.fileName,
      templateFileName: templatePresentation?.fileName,
      slideCount: presentation.slideCount,
      contentBearingSlideCount: contentSlides.length,
      hyperlinkCount: presentation.links.length,
    },
    metrics: {
      estimatedDeliveryMinutes: estimatedMinutes,
      targetDeliveryMinutes: guidance.program.targetDurationMinutes,
      complexity: classifyComplexity(presentation, contentSlides),
      findingCount: findings.length,
      highSeverityFindingCount: findings.filter((finding) => finding.severity === "high").length,
    },
    findings,
    slides: presentation.slides.map((slide) => ({
      slideNumber: slide.slideNumber,
      title: firstLine(slide.text),
      wordCount: countWords(slide.text),
      imageCount: slide.images.length,
      linkCount: slide.links.length,
      bulletCount: slide.bulletCount,
      notesWordCount: countWords(slide.notes),
    })),
  };
}

function analyzeDeckStructure(presentation, contentSlides, guidance) {
  const findings = [];
  const recommended = guidance.program.recommendedSlideCount;

  if (presentation.slideCount > recommended.max) {
    findings.push(deckFinding({
      id: "deck-slide-count-high",
      category: "timing",
      severity: "high",
      message: `Deck has ${presentation.slideCount} slides, above the recommended maximum of ${recommended.max}.`,
      recommendation: "Reduce slide count, split the program into modules, or increase the planned delivery duration.",
    }));
  } else if (presentation.slideCount < recommended.min) {
    findings.push(deckFinding({
      id: "deck-slide-count-low",
      category: "structure",
      severity: "medium",
      message: `Deck has ${presentation.slideCount} slides, below the recommended minimum of ${recommended.min}.`,
      recommendation: "Confirm the deck has enough learning objectives, exercises, summary material, and resources.",
    }));
  }

  const estimatedMinutes = estimateDurationMinutes(contentSlides, guidance);
  if (estimatedMinutes > guidance.program.targetDurationMinutes) {
    findings.push(deckFinding({
      id: "deck-duration-over-target",
      category: "timing",
      severity: "high",
      message: `Estimated delivery is ${estimatedMinutes} minutes against a ${guidance.program.targetDurationMinutes}-minute target.`,
      recommendation: "Shorten dense sections, convert details into handouts, or increase the delivery window.",
    }));
  }

  return findings;
}

function analyzeRequiredTopics(presentation, guidance) {
  const fullText = presentation.slides.map((slide) => slide.text).join("\n").toLowerCase();
  return guidance.content.requiredTopics
    .filter((topic) => !fullText.includes(topic.toLowerCase()))
    .map((topic) => deckFinding({
      id: `missing-topic-${slug(topic)}`,
      category: "content",
      severity: "medium",
      message: `Required topic appears to be missing: ${topic}.`,
      recommendation: `Add or revise a slide so the program explicitly covers "${topic}".`,
    }));
}

function analyzeSlide(slide, guidance, templateSignals) {
  const findings = [];
  const wordCount = countWords(slide.text);
  const maxWords = guidance.accessibility.maxWordsPerSlide;
  const maxBullets = guidance.accessibility.maxBulletsPerSlide;

  if (wordCount > maxWords) {
    findings.push(slideFinding(slide, {
      id: `slide-${slide.slideNumber}-word-density`,
      category: "accessibility",
      severity: "medium",
      message: `Slide has ${wordCount} words, above the recommended maximum of ${maxWords}.`,
      recommendation: "Split this slide, reduce body copy, or move detail into speaker notes.",
    }));
  }

  if (slide.bulletCount > maxBullets) {
    findings.push(slideFinding(slide, {
      id: `slide-${slide.slideNumber}-bullet-density`,
      category: "accessibility",
      severity: "medium",
      message: `Slide has ${slide.bulletCount} bullet markers, above the recommended maximum of ${maxBullets}.`,
      recommendation: "Group related bullets into fewer points or convert the content into a process/grid layout.",
    }));
  }

  const undersizedRuns = slide.fonts.filter(
    (run) => run.sizePt && run.sizePt < guidance.style.bodyFontMinPt,
  );
  if (undersizedRuns.length > 0) {
    findings.push(slideFinding(slide, {
      id: `slide-${slide.slideNumber}-small-font`,
      category: "style",
      severity: "medium",
      message: `${undersizedRuns.length} text runs are below ${guidance.style.bodyFontMinPt}pt.`,
      recommendation: "Increase body text size or reduce content density so all readable text meets the guidance.",
      autoFixAvailable: true,
    }));
  }

  const nonPreferredFonts = slide.fonts
    .map((run) => run.typeface)
    .filter(Boolean)
    .filter((font) => guidance.style.preferredFonts.length > 0 && !guidance.style.preferredFonts.includes(font));
  if (nonPreferredFonts.length > 0) {
    findings.push(slideFinding(slide, {
      id: `slide-${slide.slideNumber}-font-family`,
      category: "template",
      severity: "low",
      message: `Slide uses fonts outside the preferred set: ${[...new Set(nonPreferredFonts)].join(", ")}.`,
      recommendation: `Use preferred fonts: ${guidance.style.preferredFonts.join(", ")}.`,
      autoFixAvailable: true,
    }));
  }

  const nonTemplateFonts = slide.fonts
    .map((run) => run.typeface)
    .filter(Boolean)
    .filter((font) => templateSignals?.fonts.size && !templateSignals.fonts.has(font));
  if (nonTemplateFonts.length > 0) {
    findings.push(slideFinding(slide, {
      id: `slide-${slide.slideNumber}-template-font-drift`,
      category: "template",
      severity: "low",
      message: `Slide uses fonts not observed in the template: ${[...new Set(nonTemplateFonts)].join(", ")}.`,
      recommendation: "Replace off-template fonts with a font already present in the approved template deck.",
      autoFixAvailable: true,
    }));
  }

  const offPaletteColors = slide.colors.filter(
    (color) => guidance.style.allowedColors.length > 0 && !guidance.style.allowedColors.includes(color),
  );
  if (offPaletteColors.length > 0) {
    findings.push(slideFinding(slide, {
      id: `slide-${slide.slideNumber}-color-palette`,
      category: "template",
      severity: "low",
      message: `Slide uses colors outside the allowed palette: ${offPaletteColors.join(", ")}.`,
      recommendation: "Map non-template colors to the closest approved theme color.",
      autoFixAvailable: true,
    }));
  }

  const nonTemplateColors = slide.colors.filter(
    (color) => templateSignals?.colors.size && !templateSignals.colors.has(color),
  );
  if (nonTemplateColors.length > 0) {
    findings.push(slideFinding(slide, {
      id: `slide-${slide.slideNumber}-template-color-drift`,
      category: "template",
      severity: "low",
      message: `Slide uses colors not observed in the template: ${nonTemplateColors.join(", ")}.`,
      recommendation: "Map these colors to the nearest color from the provided template deck.",
      autoFixAvailable: true,
    }));
  }

  if (guidance.accessibility.requireAltTextForImages && slide.images.length > 0) {
    findings.push(slideFinding(slide, {
      id: `slide-${slide.slideNumber}-image-alt-text-review`,
      category: "accessibility",
      severity: "info",
      message: `Slide contains ${slide.images.length} image relationship(s). Alt text requires manual verification in this MVP.`,
      recommendation: "Verify each meaningful image has descriptive alt text and decorative images are marked decorative.",
    }));
  }

  return findings;
}

function extractTemplateSignals(templatePresentation) {
  return {
    fonts: new Set(
      templatePresentation.slides
        .flatMap((slide) => slide.fonts)
        .map((run) => run.typeface)
        .filter(Boolean),
    ),
    colors: new Set(templatePresentation.slides.flatMap((slide) => slide.colors)),
  };
}

function analyzeUrls(urlResults) {
  return urlResults
    .filter((result) => !result.ok)
    .map((result, index) => deckFinding({
      id: `url-${index + 1}-unhealthy`,
      category: "url-health",
      severity: "medium",
      message: `URL did not validate: ${result.url} (${result.status || result.error}).`,
      recommendation: "Replace, remove, or verify this link before delivery.",
    }));
}

function estimateDurationMinutes(contentSlides, guidance) {
  return Math.round(contentSlides.length * guidance.timing.minutesPerContentSlide);
}

function classifyComplexity(presentation, contentSlides) {
  const avgWords = contentSlides.length
    ? contentSlides.reduce((sum, slide) => sum + countWords(slide.text), 0) / contentSlides.length
    : 0;
  const visualDensity = presentation.slides.reduce((sum, slide) => sum + slide.images.length + slide.shapeCount, 0);

  if (presentation.slideCount > 40 || avgWords > 100 || visualDensity > presentation.slideCount * 8) {
    return "high";
  }
  if (presentation.slideCount > 25 || avgWords > 65 || visualDensity > presentation.slideCount * 4) {
    return "medium";
  }
  return "low";
}

function isContentBearingSlide(slide) {
  return countWords(slide.text) > 5 || slide.images.length > 0;
}

function countWords(text) {
  return (text || "").split(/\s+/).filter(Boolean).length;
}

function firstLine(text) {
  return (text || "").split(/\r?\n/).find(Boolean) || "Untitled slide";
}

function deckFinding(fields) {
  return {
    scope: "deck",
    autoFixAvailable: false,
    ...fields,
  };
}

function slideFinding(slide, fields) {
  return {
    scope: "slide",
    slideNumber: slide.slideNumber,
    autoFixAvailable: false,
    ...fields,
  };
}

function slug(value) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

module.exports = { analyzeDeck, countWords, estimateDurationMinutes };

