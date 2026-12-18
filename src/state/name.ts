// The player's display name: 1–20 characters, trimmed, remembered in localStorage.

export const NAME_KEY = 'shithead.name';
export const MAX_NAME = 20;

/** Trimmed and with inner runs of whitespace collapsed; null if empty or too long. */
export function cleanName(input: string): string | null {
  const name = input.trim().replace(/\s+/g, ' ');
  return name.length >= 1 && name.length <= MAX_NAME ? name : null;
}

export function storedName(): string {
  try {
    return cleanName(localStorage.getItem(NAME_KEY) ?? '') ?? '';
  } catch {
    return '';
  }
}

export function storeName(name: string): void {
  try {
    localStorage.setItem(NAME_KEY, name);
  } catch {
    // Private browsing: the name just isn't remembered.
  }
}
