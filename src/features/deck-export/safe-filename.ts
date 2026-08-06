import type { ExportFormat } from "@/domain/entities";

const WINDOWS_RESERVED_NAME = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i;
const UNSAFE_FILENAME_CHARACTERS = /[<>:"/\\|?*]/g;

function replaceControlCharacters(value: string): string {
  return Array.from(value, (character) => {
    const codePoint = character.codePointAt(0) ?? 0;
    return codePoint <= 31 || codePoint === 127 ? "-" : character;
  }).join("");
}

export function safeFilenameBase(value: string, fallback = "presentation"): string {
  const normalized = replaceControlCharacters(value.normalize("NFKC"))
    .replace(UNSAFE_FILENAME_CHARACTERS, "-")
    .replace(/\s+/g, " ")
    .replace(/-+/g, "-")
    .replace(/^[\s.-]+|[\s.]+$/g, "")
    .trim()
    .slice(0, 120)
    .replace(/[\s.]+$/g, "");
  const safe = normalized || fallback;
  return WINDOWS_RESERVED_NAME.test(safe) ? `_${safe}` : safe;
}

export function exportFilename(title: string, format: ExportFormat, archive = false): string {
  const extension = archive ? "zip" : format;
  return `${safeFilenameBase(title)}.${extension}`;
}
