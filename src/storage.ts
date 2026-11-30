const STORAGE_KEY = "fi-flashcards-progress-v1"

/** Finnish phrases that were renamed. Marks stay attached to the current text. */
const RENAMES: Record<string, string> = {
  "Mikä sinun nimesi on?": "Mikä nimesi on?",
}

const META_KEYS = new Set(["known", "learned", "marks", "ruFirst", "hideKnown", "cat", "autoSpeak", "savedAt"])

export type SavedProgress = {
  known: string[]
  ruFirst: boolean
  hideKnown: boolean
  cat: string
  autoSpeak: boolean
}

function fallbackProgress(): SavedProgress {
  return { known: [], ruFirst: false, hideKnown: false, cat: "all", autoSpeak: false }
}

function asStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  const seen = new Set<string>()
  const known: string[] = []
  for (const item of value) {
    if (typeof item !== "string") continue
    const text = item.trim()
    if (!text) continue
    const current = RENAMES[text] ?? text
    if (seen.has(current)) continue
    seen.add(current)
    known.push(current)
  }
  return known
}

/** Accept the current object, a bare string array, or an older { learned } / fi→true map. */
export function migrateProgress(parsed: unknown, validCats: readonly string[]): SavedProgress {
  const fallback = fallbackProgress()
  if (Array.isArray(parsed)) {
    return { ...fallback, known: asStringList(parsed) }
  }
  if (typeof parsed !== "object" || parsed === null) return fallback
  const rec = parsed as Record<string, unknown>
  let known = asStringList(rec.known)
  if (known.length === 0) known = asStringList(rec.learned ?? rec.marks)
  if (known.length === 0) {
    const flagged = Object.keys(rec).filter((key) => rec[key] === true && !META_KEYS.has(key))
    known = asStringList(flagged)
  }
  const cat = typeof rec.cat === "string" && (rec.cat === "all" || validCats.includes(rec.cat)) ? rec.cat : "all"
  return {
    known,
    ruFirst: rec.ruFirst === true,
    hideKnown: rec.hideKnown === true,
    cat,
    autoSpeak: rec.autoSpeak === true,
  }
}

export function loadProgress(validCats: readonly string[]): SavedProgress {
  try {
    if (typeof localStorage === "undefined") return fallbackProgress()
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return fallbackProgress()
    return migrateProgress(JSON.parse(raw), validCats)
  } catch {
    return fallbackProgress()
  }
}

export function saveProgress(progress: SavedProgress): void {
  try {
    if (typeof localStorage === "undefined") return
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress))
  } catch (error) {
    console.error("progress save failed", error)
  }
}

export function requestPersistentStorage(): void {
  try {
    const storage = navigator.storage
    if (!storage?.persist) return
    storage.persist().catch(() => {})
  } catch {
    // Persistence is optional. localStorage writes still happen.
  }
}
