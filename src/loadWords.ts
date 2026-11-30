export type Word = {
  fi: string
  ru: string
  hint?: string
  cat: string
}

export type Category = {
  value: string
  label: string
}

const categoryModules = import.meta.glob("../words/*.txt", {
  eager: true,
  query: "?raw",
  import: "default",
}) as Record<string, string>

function asText(value: unknown, filePath: string): string {
  if (typeof value !== "string") {
    throw new Error(`Не удалось прочитать ${filePath} как текст`)
  }
  return value
}

function slugFromPath(filePath: string): string {
  const name = filePath.split("/").pop() ?? ""
  return name.replace(/\.txt$/, "")
}

function parseTitle(raw: string): string | undefined {
  for (const line of raw.split(/\r?\n/)) {
    const match = /^#\s*title\s*:\s*(.*?)\s*$/.exec(line)
    if (match?.[1]) return match[1]
  }
  return undefined
}

export function parseWordLines(raw: string, cat: string): Word[] {
  const words: Word[] = []
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith("#")) continue
    const parts = trimmed.split("|")
    const fi = parts[0]?.trim() ?? ""
    const ru = parts[1]?.trim() ?? ""
    const hint = parts.slice(2).join("|").trim()
    if (!fi || !ru) continue
    words.push(hint ? { fi, ru, hint, cat } : { fi, ru, cat })
  }
  return words
}

export function parseCategories(raw: string): Category[] {
  const cats: Category[] = []
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith("#")) continue
    const pipe = trimmed.indexOf("|")
    if (pipe < 0) continue
    const value = trimmed.slice(0, pipe).trim()
    const label = trimmed.slice(pipe + 1).trim()
    if (!value || !label) continue
    cats.push({ value, label })
  }
  return cats
}

function buildCatalog(): { words: Word[]; categories: Category[] } {
  const files = new Map<string, string>()
  let categoriesRaw = ""
  for (const [filePath, rawValue] of Object.entries(categoryModules)) {
    const raw = asText(rawValue, filePath)
    const slug = slugFromPath(filePath)
    if (slug === "categories") categoriesRaw = raw
    else files.set(slug, raw)
  }

  const seen = new Set<string>()
  const categories: Category[] = []
  for (const cat of parseCategories(categoriesRaw)) {
    if (seen.has(cat.value)) continue
    seen.add(cat.value)
    categories.push(cat)
  }

  const extras = [...files.keys()].filter((slug) => !seen.has(slug)).sort()
  for (const slug of extras) {
    categories.push({ value: slug, label: parseTitle(files.get(slug) ?? "") ?? slug })
  }

  const words: Word[] = []
  for (const cat of categories) {
    const raw = files.get(cat.value)
    if (!raw) continue
    words.push(...parseWordLines(raw, cat.value))
  }
  return { words, categories }
}

const catalog = buildCatalog()

export const WORDS: readonly Word[] = catalog.words
export const CATEGORIES: readonly Category[] = catalog.categories
export const CATS: readonly Category[] = [{ value: "all", label: "Все" }, ...CATEGORIES]
