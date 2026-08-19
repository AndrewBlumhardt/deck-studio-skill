const { closeSync, existsSync, openSync, readSync } = require("fs");
const { basename } = require("path");
const AdmZip = require("adm-zip");
const { XMLParser } = require("fast-xml-parser");

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  textNodeName: "#text",
});

// PowerPoint files are ZIP packages containing XML parts. The reader intentionally
// extracts only durable signals that are useful for review and safe to summarize.
function readPresentation(path) {
  if (!existsSync(path)) {
    throw new Error(`Deck not found: ${path}`);
  }

  assertOpenXmlPackage(path);
  const zip = new AdmZip(path);
  const entries = new Map(zip.getEntries().map((entry) => [entry.entryName, entry]));
  const slideNames = [...entries.keys()]
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
    .sort((a, b) => slideNumberFromPath(a) - slideNumberFromPath(b));

  const slides = slideNames.map((slidePath) => {
    const slideNumber = slideNumberFromPath(slidePath);
    const slideXml = readZipText(entries, slidePath);
    const relsPath = `ppt/slides/_rels/slide${slideNumber}.xml.rels`;
    const notesPath = `ppt/notesSlides/notesSlide${slideNumber}.xml`;

    return {
      slideNumber,
      text: extractText(slideXml),
      notes: entries.has(notesPath) ? extractText(readZipText(entries, notesPath)) : "",
      links: extractLinks(readZipText(entries, relsPath, "")),
      images: extractImageRelationships(readZipText(entries, relsPath, "")),
      fonts: extractFontRuns(slideXml),
      colors: extractColors(slideXml),
      bulletCount: countBulletLikeText(slideXml),
      shapeCount: countMatches(slideXml, /<p:sp\b/g),
    };
  });

  return {
    fileName: basename(path),
    path,
    slideCount: slides.length,
    slides,
    links: slides.flatMap((slide) =>
      slide.links.map((link) => ({ ...link, slideNumber: slide.slideNumber })),
    ),
  };
}

function assertOpenXmlPackage(path) {
  const fileDescriptor = openSync(path, "r");
  const header = Buffer.alloc(4);
  try {
    readSync(fileDescriptor, header, 0, header.length, 0);
  } finally {
    closeSync(fileDescriptor);
  }
  const isZipPackage = header[0] === 0x50 && header[1] === 0x4b;
  const isLegacyOfficeFile =
    header[0] === 0xd0 && header[1] === 0xcf && header[2] === 0x11 && header[3] === 0xe0;

  if (isZipPackage) return;

  if (isLegacyOfficeFile) {
    throw new Error(
      `Unsupported binary PowerPoint file: ${path}. Save or convert it as a modern .pptx file before analysis.`,
    );
  }

  throw new Error(`Unsupported presentation package: ${path}. Expected a modern .pptx Open XML ZIP package.`);
}

function readZipText(entries, name, fallback) {
  const entry = entries.get(name);
  if (!entry) {
    if (fallback !== undefined) return fallback;
    throw new Error(`Expected file missing from package: ${name}`);
  }
  return entry.getData().toString("utf8");
}

function slideNumberFromPath(path) {
  return Number(path.match(/slide(\d+)\.xml/)?.[1] || 0);
}

function extractText(xml) {
  const values = [...xml.matchAll(/<a:t[^>]*>(.*?)<\/a:t>/gs)].map((match) =>
    decodeXml(match[1]).trim(),
  );
  return values.filter(Boolean).join("\n");
}

function extractLinks(relsXml) {
  if (!relsXml) return [];
  const doc = parser.parse(relsXml);
  const relationships = toArray(doc.Relationships?.Relationship);

  return relationships
    .filter((rel) => rel["@_TargetMode"] === "External")
    .map((rel) => ({
      id: rel["@_Id"],
      url: rel["@_Target"],
      type: rel["@_Type"],
    }))
    .filter((rel) => /^https?:\/\//i.test(rel.url));
}

function extractImageRelationships(relsXml) {
  if (!relsXml) return [];
  const doc = parser.parse(relsXml);
  const relationships = toArray(doc.Relationships?.Relationship);
  return relationships
    .filter((rel) => /\/image$/i.test(rel["@_Type"] || ""))
    .map((rel) => ({ id: rel["@_Id"], target: rel["@_Target"] }));
}

function extractFontRuns(xml) {
  const runs = [];
  for (const match of xml.matchAll(/<a:rPr\b([^>]*)>(.*?)<\/a:rPr>/gs)) {
    const attributes = parseAttributes(match[1]);
    const body = match[2];
    const typeface = body.match(/<a:latin\b[^>]*typeface="([^"]+)"/)?.[1];
    runs.push({
      sizePt: attributes.sz ? Number(attributes.sz) / 100 : undefined,
      typeface,
      bold: attributes.b === "1",
    });
  }
  return runs;
}

function extractColors(xml) {
  return [...new Set([...xml.matchAll(/<a:srgbClr\b[^>]*val="([0-9A-Fa-f]{6})"/g)].map((m) => m[1].toUpperCase()))];
}

function countBulletLikeText(xml) {
  return countMatches(xml, /<a:bu(?:Char|AutoNum|Blip)\b/g);
}

function countMatches(text, regex) {
  return [...text.matchAll(regex)].length;
}

function parseAttributes(attributeText) {
  return Object.fromEntries(
    [...attributeText.matchAll(/([:\w-]+)="([^"]*)"/g)].map((match) => [match[1], match[2]]),
  );
}

function decodeXml(value) {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function toArray(value) {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
}

module.exports = { readPresentation, extractText, extractLinks };

