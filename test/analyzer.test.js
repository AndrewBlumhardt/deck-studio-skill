const assert = require("node:assert/strict");
const test = require("node:test");
const { DEFAULT_GUIDANCE } = require("../src/guidance");
const { analyzeDeck } = require("../src/analyzer");

test("flags decks that exceed the target delivery duration", () => {
  const presentation = {
    fileName: "sample.pptx",
    slideCount: 4,
    links: [],
    slides: Array.from({ length: 4 }, (_, index) => ({
      slideNumber: index + 1,
      text: "This is a content bearing slide with enough words to count.",
      notes: "",
      links: [],
      images: [],
      fonts: [],
      colors: [],
      bulletCount: 0,
      shapeCount: 1,
    })),
  };

  const guidance = {
    ...DEFAULT_GUIDANCE,
    program: {
      ...DEFAULT_GUIDANCE.program,
      targetDurationMinutes: 3,
      recommendedSlideCount: { min: 1, ideal: 2, max: 10 },
    },
  };

  const analysis = analyzeDeck({ presentation, guidance });
  assert.equal(analysis.metrics.estimatedDeliveryMinutes, 8);
  assert.ok(analysis.findings.some((finding) => finding.id === "deck-duration-over-target"));
});

test("flags missing required topics", () => {
  const presentation = {
    fileName: "sample.pptx",
    slideCount: 1,
    links: [],
    slides: [{
      slideNumber: 1,
      text: "Welcome to the session",
      notes: "",
      links: [],
      images: [],
      fonts: [],
      colors: [],
      bulletCount: 0,
      shapeCount: 1,
    }],
  };

  const guidance = {
    ...DEFAULT_GUIDANCE,
    content: { requiredTopics: ["learning objectives"] },
  };

  const analysis = analyzeDeck({ presentation, guidance });
  assert.ok(analysis.findings.some((finding) => finding.id === "missing-topic-learning-objectives"));
});

