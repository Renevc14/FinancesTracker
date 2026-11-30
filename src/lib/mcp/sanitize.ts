const MAX_NOTE_CHARS = 500;

const INJECTION_PATTERNS: RegExp[] = [
  /```/g,
  /~~~/g,
  /<\|im_start\|>/gi,
  /<\|im_end\|>/gi,
  /<\|system\|>/gi,
  /<\|assistant\|>/gi,
  /<\|user\|>/gi,
  /\[INST\]/gi,
  /\[\/INST\]/gi,
  /<<\s*SYS\s*>>/gi,
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions/gi,
  /disregard\s+(all\s+)?(previous|prior|above)\s+instructions/gi,
  /you\s+are\s+now\b/gi,
  /\bsystem\s+prompt\b/gi,
];

/**
 * Free-text fields (notes, labels the owner typed) are treated as hostile input.
 * Truncate and strip common injection markers. Not a complete filter.
 */
export function sanitizeNote(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  let text = raw.replace(/\u0000/g, "").trim();
  if (!text) return null;

  for (const pattern of INJECTION_PATTERNS) {
    pattern.lastIndex = 0;
    text = text.replace(pattern, "[filtered]");
  }

  text = text.replace(/\s+/g, " ").trim();
  if (!text) return null;

  if (text.length > MAX_NOTE_CHARS) {
    return `${text.slice(0, MAX_NOTE_CHARS)}...`;
  }
  return text;
}
