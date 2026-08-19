const { readFileSync } = require("fs");
const YAML = require("yaml");

const DEFAULT_GUIDANCE = {
  program: {
    name: "Training Deck",
    targetDurationMinutes: 45,
    recommendedSlideCount: { min: 18, ideal: 24, max: 30 },
  },
  timing: {
    minutesPerContentSlide: 2,
    minutesPerSectionDivider: 0.5,
    minutesPerExerciseSlide: 5,
  },
  style: {
    titleFontMinPt: 28,
    bodyFontMinPt: 14,
    captionFontMinPt: 10,
    preferredFonts: [],
    allowedColors: [],
  },
  accessibility: {
    minimumContrastRatio: 4.5,
    requireAltTextForImages: true,
    maxWordsPerSlide: 90,
    maxBulletsPerSlide: 6,
  },
  content: {
    requiredTopics: [],
  },
};

// Guidance files are the portable control plane for this project. Teams should
// tune YAML rather than editing analyzer logic for every training program.
function readGuidance(path) {
  const parsed = YAML.parse(readFileSync(path, "utf8")) || {};
  return mergeDefaults(DEFAULT_GUIDANCE, parsed);
}

// Deep merging keeps small guidance files useful while still giving every analyzer
// a complete set of thresholds to evaluate against.
function mergeDefaults(defaults, overrides) {
  if (Array.isArray(defaults)) {
    return Array.isArray(overrides) ? overrides : defaults;
  }

  if (!isPlainObject(defaults)) {
    return overrides ?? defaults;
  }

  const merged = { ...defaults };
  for (const [key, value] of Object.entries(overrides || {})) {
    merged[key] = mergeDefaults(defaults[key], value);
  }
  return merged;
}

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

module.exports = { DEFAULT_GUIDANCE, readGuidance, mergeDefaults };

