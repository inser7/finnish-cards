const STORAGE_KEY = "fi-flashcards-progress-v1"
const IDB_NAME = "fi-flashcards"
const IDB_STORE = "progress"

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

export type LoadInfo = {
  progress: SavedProgress
  /** Words actually read from a working store at startup. */
  savedCount: number
  backend: "localStorage" | "indexedDB" | "none"
  localFailed: boolean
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

export function loadProgress(validCats: readonly string[]): LoadInfo {
  const empty: LoadInfo = { progress: fallbackProgress(), savedCount: 0, backend: "none", localFailed: false }
  try {
    if (typeof localStorage === "undefined") return { ...empty, localFailed: true }
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return empty
    const progress = migrateProgress(JSON.parse(raw), validCats)
    return { progress, savedCount: progress.known.length, backend: "localStorage", localFailed: false }
  } catch {
    return { ...empty, localFailed: true }
  }
}

function writeLocal(progress: SavedProgress): boolean {
  try {
    if (typeof localStorage === "undefined") return false
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress))
    return true
  } catch (error) {
    console.error("localStorage save failed", error)
    return false
  }
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(IDB_NAME, 1)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error("indexedDB open failed"))
  })
}

export async function loadProgressFromIndexedDB(validCats: readonly string[]): Promise<SavedProgress | null> {
  try {
    if (typeof indexedDB === "undefined") return null
    const db = await openDb()
    const stored = await new Promise<unknown>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readonly")
      const request = tx.objectStore(IDB_STORE).get(STORAGE_KEY)
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error ?? new Error("indexedDB read failed"))
    })
    db.close()
    if (stored == null) return null
    return migrateProgress(stored, validCats)
  } catch (error) {
    console.error("indexedDB read failed", error)
    return null
  }
}

async function writeIndexedDB(progress: SavedProgress): Promise<boolean> {
  try {
    if (typeof indexedDB === "undefined") return false
    const db = await openDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readwrite")
      tx.objectStore(IDB_STORE).put(progress, STORAGE_KEY)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error ?? new Error("indexedDB write failed"))
    })
    db.close()
    return true
  } catch (error) {
    console.error("indexedDB save failed", error)
    return false
  }
}

/** Save without throwing. localStorage first, IndexedDB always as a backup. */
export async function saveProgress(progress: SavedProgress): Promise<"ok" | "failed"> {
  const local = writeLocal(progress)
  const idb = await writeIndexedDB(progress)
  return local || idb ? "ok" : "failed"
}

export function flushProgress(progress: SavedProgress): void {
  writeLocal(progress)
  void writeIndexedDB(progress)
}
