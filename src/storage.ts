const STORAGE_KEY = "fi-flashcards-progress-v1"

export type SavedProgress = {
  known: string[]
  ruFirst: boolean
  hideKnown: boolean
  cat: string
  autoSpeak: boolean
}

export function loadProgress(validCats: readonly string[]): SavedProgress {
  const fallback: SavedProgress = { known: [], ruFirst: false, hideKnown: false, cat: "all", autoSpeak: false }
  try {
    if (typeof localStorage === "undefined") return fallback
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return fallback
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return fallback
    const rec = parsed as Record<string, unknown>
    const knownRaw = rec.known
    const known = Array.isArray(knownRaw) ? knownRaw.filter((item): item is string => typeof item === "string") : []
    const cat = typeof rec.cat === "string" && (rec.cat === "all" || validCats.includes(rec.cat)) ? rec.cat : "all"
    return {
      known,
      ruFirst: rec.ruFirst === true,
      hideKnown: rec.hideKnown === true,
      cat,
      autoSpeak: rec.autoSpeak === true,
    }
  } catch {
    return fallback
  }
}

export function saveProgress(progress: SavedProgress): void {
  try {
    if (typeof localStorage === "undefined") return
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress))
  } catch {
    return
  }
}
