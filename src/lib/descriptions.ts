export function normalizeDescription(value: string | null | undefined): string {
  return value
    ?.normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase('el') ?? '';
}

export function getClassSpecificDescription(
  classDescription: string | null | undefined,
  schoolDescription: string | null | undefined,
): string | null {
  const classText = classDescription?.trim().replace(/\s+/g, ' ') ?? '';
  if (!classText || normalizeDescription(classText) === normalizeDescription(schoolDescription)) return null;
  return classText;
}
