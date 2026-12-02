import { useEffect, useMemo, useRef, useState } from "react"
import { CATS, CATEGORIES, WORDS, type Word } from "./loadWords.ts"
import { mainFinnishPhrase, speakFinnish, speechSupported, unlockSpeech, watchVoices } from "./speech.ts"
import {
  flushProgress,
  loadProgress,
  loadProgressFromIndexedDB,
  saveProgress,
  type SavedProgress,
} from "./storage.ts"

function filterVisible(list: readonly Word[], category: string, hide: boolean, knownSet: ReadonlySet<string>): Word[] {
  return list.filter((item) => (category === "all" || item.cat === category) && (!hide || !knownSet.has(item.fi)))
}

type Counts = {
  total: number
  learned: number
  left: number
  percent: number
}

function countsFor(words: readonly Word[], knownSet: ReadonlySet<string>): Counts {
  let learned = 0
  for (const word of words) {
    if (knownSet.has(word.fi)) learned += 1
  }
  const total = words.length
  const left = total - learned
  const percent = total ? Math.round((learned / total) * 100) : 0
  return { total, learned, left, percent }
}

function SlimStat({ id, title, counts }: { id: string; title: string; counts: Counts }) {
  const width = counts.total ? (counts.learned / counts.total) * 100 : 0
  const label = `${title} ${counts.learned}/${counts.total} · ост. ${counts.left} · ${counts.percent}%`
  return (
    <div className="slim" id={id} data-total={counts.total} data-learned={counts.learned} data-left={counts.left} data-percent={counts.percent}>
      <div className="slim-label">{label}</div>
      <div
        className="meter"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={counts.percent}
        aria-label={label}
      >
        <span style={{ width: `${width}%` }} />
      </div>
    </div>
  )
}

function shuffled<T>(list: readonly T[]): T[] {
  const copy = list.slice()
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const current = copy[i]
    copy[i] = copy[j]
    copy[j] = current
  }
  return copy
}

function SpeakButton({ fi, quiet, inline }: { fi: string; quiet?: boolean; inline?: boolean }) {
  return (
    <button
      type="button"
      className={inline ? "speak speak-inline" : "speak"}
      tabIndex={quiet ? -1 : 0}
      aria-hidden={quiet ? true : undefined}
      aria-label="Произнести"
      data-phrase={mainFinnishPhrase(fi)}
      onClick={(event) => {
        event.stopPropagation()
        try {
          unlockSpeech()
        } catch (error) {
          console.error("speechSynthesis unlock", error)
        }
        speakFinnish(fi)
      }}
    >
      <span aria-hidden="true">🔊</span>
    </button>
  )
}

function Face({ showFi, word, action, quiet }: { showFi: boolean; word: Word; action: string; quiet?: boolean }) {
  const canSpeak = speechSupported()
  return (
    <>
      <span className="face-kicker">{showFi ? "Suomi" : "Русский"}</span>
      <span className="word-row">
        <span className="face-word" lang={showFi ? "fi" : "ru"}>
          {showFi ? word.fi : word.ru}
        </span>
        {canSpeak ? <SpeakButton fi={word.fi} quiet={quiet} /> : null}
      </span>
      {showFi && word.hint ? <span className="face-hint">[{word.hint}]</span> : null}
      <span className="face-action">{action}</span>
    </>
  )
}

function FlashCard({
  word,
  flipped,
  ruFirst,
  onFlip,
}: {
  word: Word
  flipped: boolean
  ruFirst: boolean
  onFlip: () => void
}) {
  const showingFi = ruFirst ? flipped : !flipped
  return (
    <div
      id="card"
      className={flipped ? "card flipped" : "card"}
      data-fi={word.fi}
      data-showing={showingFi ? "fi" : "ru"}
      data-shown={showingFi ? word.fi : word.ru}
      role="button"
      tabIndex={0}
      aria-pressed={flipped}
      onClick={onFlip}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault()
          onFlip()
        }
      }}
    >
      <span className="card-inner">
        <span className="card-face card-front" aria-hidden={flipped}>
          <Face showFi={!ruFirst} word={word} action="Нажми, чтобы перевернуть" quiet={flipped} />
        </span>
        <span className="card-face card-back" aria-hidden={!flipped}>
          <Face showFi={ruFirst} word={word} action="Нажми, чтобы скрыть" quiet={!flipped} />
        </span>
      </span>
    </div>
  )
}

function isStandalone(): boolean {
  try {
    const nav = navigator as Navigator & { standalone?: boolean }
    return window.matchMedia("(display-mode: standalone)").matches || nav.standalone === true
  } catch {
    return false
  }
}

export default function App() {
  const [boot] = useState(() => loadProgress(CATEGORIES.map((item) => item.value)))
  const progressRef = useRef<SavedProgress>(boot.progress)
  const [cat, setCat] = useState(boot.progress.cat)
  const [ruFirst, setRuFirst] = useState(boot.progress.ruFirst)
  const [deck, setDeck] = useState<Word[]>(() => WORDS.slice())
  const [idx, setIdx] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const [known, setKnown] = useState<string[]>(boot.progress.known)
  const [hideKnown, setHideKnown] = useState(boot.progress.hideKnown)
  const [autoSpeak, setAutoSpeak] = useState(boot.progress.autoSpeak)
  const [menuOpen, setMenuOpen] = useState(false)
  const [speechHint, setSpeechHint] = useState(false)
  const [storageFailed, setStorageFailed] = useState(boot.localFailed)
  const [savedOnStart, setSavedOnStart] = useState(boot.savedCount)
  const [storageLabel, setStorageLabel] = useState(boot.localFailed ? "failed" : boot.backend === "localStorage" ? "ok" : "empty")
  const [buttonHit, setButtonHit] = useState("hit ?")

  const remember = (partial: Partial<SavedProgress>) => {
    const knownList = partial.known !== undefined ? partial.known.slice() : progressRef.current.known.slice()
    const next: SavedProgress = { ...progressRef.current, ...partial, known: knownList }
    progressRef.current = next
    if (partial.known !== undefined) setKnown(() => knownList.slice())
    if ("ruFirst" in partial) setRuFirst(next.ruFirst)
    if ("hideKnown" in partial) setHideKnown(next.hideKnown)
    if ("cat" in partial && partial.cat !== undefined) setCat(partial.cat)
    if ("autoSpeak" in partial) setAutoSpeak(next.autoSpeak)
    void saveProgress(next).then((result) => {
      if (result === "failed") {
        setStorageFailed(true)
        setStorageLabel("failed")
      } else if (storageFailed) {
        setStorageFailed(false)
        setStorageLabel("ok")
      }
    })
  }

  useEffect(() => {
    const flush = () => {
      try {
        flushProgress(progressRef.current)
      } catch (error) {
        console.error("progress flush failed", error)
      }
    }
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush()
    }
    window.addEventListener("pagehide", flush)
    document.addEventListener("visibilitychange", onVisibility)
    return () => {
      window.removeEventListener("pagehide", flush)
      document.removeEventListener("visibilitychange", onVisibility)
    }
  }, [])

  useEffect(() => {
    let cancel = false
    if (!boot.localFailed && boot.backend === "localStorage") return
    void loadProgressFromIndexedDB(CATEGORIES.map((item) => item.value)).then((stored) => {
      if (cancel || !stored || stored.known.length === 0) {
        if (!cancel && boot.localFailed) {
          setStorageFailed(true)
          setStorageLabel("failed")
        }
        return
      }
      const merged = stored.known.slice()
      progressRef.current = { ...progressRef.current, ...stored, known: merged }
      setKnown(() => merged.slice())
      setRuFirst(stored.ruFirst)
      setHideKnown(stored.hideKnown)
      setCat(stored.cat)
      setAutoSpeak(stored.autoSpeak)
      setSavedOnStart(merged.length)
      setStorageFailed(false)
      setStorageLabel("ok")
      void saveProgress(progressRef.current)
    })
    return () => {
      cancel = true
    }
  }, [boot.backend, boot.localFailed])

  useEffect(() => watchVoices(), [])

  useEffect(() => {
    const check = () => {
      const button = document.getElementById("know")
      if (!button) return
      const rect = button.getBoundingClientRect()
      const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2)
      const name = hit === button || button.contains(hit)
        ? "hit #know"
        : `hit ${hit?.id ? "#" + hit.id : hit ? hit.tagName.toLowerCase() + (hit.className ? "." + String(hit.className).split(" ")[0] : "") : "none"}`
      setButtonHit(name)
    }
    const frame = window.requestAnimationFrame(check)
    window.addEventListener("resize", check)
    return () => {
      window.cancelAnimationFrame(frame)
      window.removeEventListener("resize", check)
    }
  }, [])

  useEffect(() => {
    let timer = 0
    const onSilent = () => {
      setSpeechHint(true)
      window.clearTimeout(timer)
      timer = window.setTimeout(() => setSpeechHint(false), 4500)
    }
    window.addEventListener("fi-speech-silent", onSilent)
    return () => {
      window.removeEventListener("fi-speech-silent", onSilent)
      window.clearTimeout(timer)
    }
  }, [])

  useEffect(() => {
    if (!menuOpen) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [menuOpen])

  const knownSet = useMemo(() => new Set(known), [known])
  const visible = useMemo(
    () => filterVisible(deck, cat, hideKnown, knownSet),
    [deck, cat, hideKnown, knownSet],
  )
  const safeIdx = visible.length ? idx % visible.length : 0
  const word = visible[safeIdx]
  const catTotal = useMemo(() => WORDS.filter((item) => cat === "all" || item.cat === cat), [cat])
  const overall = useMemo(() => countsFor(WORDS, knownSet), [knownSet])
  const topic = useMemo(() => countsFor(catTotal, knownSet), [catTotal, knownSet])
  const chipCounts = useMemo(() => {
    const totals = new Map<string, number>()
    const learned = new Map<string, number>()
    for (const item of WORDS) {
      totals.set(item.cat, (totals.get(item.cat) ?? 0) + 1)
      if (knownSet.has(item.fi)) learned.set(item.cat, (learned.get(item.cat) ?? 0) + 1)
    }
    return { totals, learned }
  }, [knownSet])
  const topicLabel = CATS.find((item) => item.value === cat)?.label ?? "Тема"

  const go = (delta: number) => {
    if (!visible.length) return
    const next = (safeIdx + delta + visible.length) % visible.length
    setFlipped(false)
    setIdx(next)
    if (autoSpeak) speakFinnish(visible[next]?.fi ?? "")
  }

  const mark = (learned: boolean) => {
    if (!word) return
    const currentFi = word.fi
    const length = visible.length
    const prev = progressRef.current.known
    const nextKnown = learned
      ? prev.includes(currentFi) ? prev.concat() : prev.concat(currentFi)
      : prev.filter((item) => item !== currentFi)
    remember({ known: nextKnown })
    setFlipped(false)
    let nextFi = ""
    if (learned && hideKnown) {
      const remaining = visible.filter((item) => item.fi !== currentFi)
      nextFi = remaining.length ? (remaining[safeIdx % remaining.length]?.fi ?? "") : ""
    } else {
      const next = (safeIdx + 1) % Math.max(length, 1)
      setIdx(next)
      nextFi = visible[next]?.fi ?? ""
    }
    if (autoSpeak && nextFi) {
      try {
        speakFinnish(nextFi)
      } catch (error) {
        console.error("speechSynthesis speak", error)
      }
    }
  }

  const progress = word ? `Карточка ${safeIdx + 1} из ${visible.length}.` : ""

  return (
    <main className="page">
      <div className="study">
      <header className="hero">
        <div className="hero-row">
          <h1>Финский</h1>
          <button
            type="button"
            id="menu-btn"
            className="menu-btn"
            aria-expanded={menuOpen}
            aria-controls="menu-panel"
            onClick={() => setMenuOpen((open) => !open)}
          >
            Ещё
          </button>
        </div>
      </header>

      <section className="train" aria-labelledby="train-heading">
        <h2 id="train-heading" className="visually-hidden">Тренировка</h2>

        <div className="cats" role="group" aria-label="Тема">
          {CATS.map((item) => {
            const total = item.value === "all" ? overall.total : (chipCounts.totals.get(item.value) ?? 0)
            const learned = item.value === "all" ? overall.learned : (chipCounts.learned.get(item.value) ?? 0)
            return (
              <button
                type="button"
                key={item.value}
                className="cat"
                data-cat={item.value}
                data-count={`${learned}/${total}`}
                aria-label={`${item.label} ${learned}/${total}`}
                aria-pressed={item.value === cat}
                onClick={() => {
                  remember({ cat: item.value })
                  setIdx(0)
                  setFlipped(false)
                  if (autoSpeak) {
                    const next = filterVisible(deck, item.value, hideKnown, knownSet)[0]
                    if (next) speakFinnish(next.fi)
                  }
                }}
              >
                <span className="cat-label">{item.label}</span>
                <span className="cat-count">
                  {learned}/{total}
                </span>
              </button>
            )
          })}
        </div>

        <div id="stage">
          {word ? (
            <FlashCard
              key={`${word.fi}|${ruFirst}`}
              word={word}
              flipped={flipped}
              ruFirst={ruFirst}
              onFlip={() => setFlipped((value) => !value)}
            />
          ) : (
            <div className="empty" id="empty">
              Hienoa! Все слова в этой теме отмечены как выученные.
            </div>
          )}
        </div>
      </section>

      <div className="dock">
        <p className="progress" id="progress">
          {progress}
        </p>
        <section className="stats" id="stats" aria-label="Статистика" aria-live="polite">
          <SlimStat id="stats-all" title="Всего" counts={overall} />
          {cat === "all" ? null : <SlimStat id="stats-cat" title={topicLabel} counts={topic} />}
        </section>

        {storageFailed ? (
          <p className="storage-warn" id="storage-warn" role="status">
            Прогресс не сохраняется
          </p>
        ) : null}
        <div className="actions">
          <button type="button" id="prev" onClick={() => go(-1)} disabled={!word}>
            ← Назад
          </button>
          <button
            type="button"
            id="know"
            className={word && known.includes(word.fi) ? "primary is-on" : "primary"}
            onClick={() => mark(true)}
            disabled={!word}
          >
            ✓ Знаю
          </button>
          <button type="button" id="learn" onClick={() => mark(false)} disabled={!word}>
            Ещё учу
          </button>
          <button type="button" id="next" onClick={() => go(1)} disabled={!word}>
            Вперёд →
          </button>
        </div>
      </div>
      </div>

      {menuOpen ? (
        <button type="button" className="backdrop" aria-label="Закрыть меню" onClick={() => setMenuOpen(false)} />
      ) : null}
      <div id="menu-panel" className="menu-panel" role="dialog" aria-label="Настройки" hidden={!menuOpen}>
        <p className="lead">
          Слова и фразы из уроков 1 и 2 плюс базовая лексика на каждый день. Переворачивай карточку, отмечай, что уже
          знаешь, и повторяй остальное.
        </p>
        <div className="toggles">
          <label className="toggle">
            <input
              type="checkbox"
              id="ru-first"
              checked={ruFirst}
              onChange={(event) => {
                remember({ ruFirst: event.target.checked })
                setFlipped(false)
              }}
            />
            <span className="track" aria-hidden="true">
              <span className="thumb" />
            </span>
            <span>Сначала по-русски</span>
          </label>
          <label className="toggle">
            <input
              type="checkbox"
              id="hide-known"
              checked={hideKnown}
              onChange={(event) => {
                remember({ hideKnown: event.target.checked })
                setIdx(0)
                setFlipped(false)
              }}
            />
            <span className="track" aria-hidden="true">
              <span className="thumb" />
            </span>
            <span>Скрыть выученные</span>
          </label>
          <label className="toggle">
            <input
              type="checkbox"
              id="auto-speak"
              checked={autoSpeak}
              onChange={(event) => remember({ autoSpeak: event.target.checked })}
            />
            <span className="track" aria-hidden="true">
              <span className="thumb" />
            </span>
            <span>Автопроизношение</span>
          </label>
        </div>
        <div className="menu-actions">
          <button
            type="button"
            id="shuffle"
            onClick={() => {
              const nextDeck = shuffled(WORDS)
              setDeck(nextDeck)
              setIdx(0)
              setFlipped(false)
              setMenuOpen(false)
              if (autoSpeak) {
                const next = filterVisible(nextDeck, cat, hideKnown, knownSet)[0]
                if (next) speakFinnish(next.fi)
              }
            }}
          >
            Перемешать
          </button>
          <button
            type="button"
            id="reset"
            onClick={() => {
              const nextDeck = WORDS.slice()
              remember({ known: [] })
              setDeck(nextDeck)
              setIdx(0)
              setFlipped(false)
              setMenuOpen(false)
              if (autoSpeak) {
                const next = filterVisible(nextDeck, cat, hideKnown, new Set())[0]
                if (next) speakFinnish(next.fi)
              }
            }}
          >
            Сбросить
          </button>
        </div>
        <p className="note">
          Отметки «Знаю», выбранная тема и положения переключателей сохраняются в этом браузере и остаются после
          обновления страницы. На другом устройстве или в другом браузере прогресс сам не появится. В транскрипции
          ударная гласная отмечена, ударение в финском всегда на первом слоге.
        </p>
        <p className="diag" id="build-label">{__BUILD_LABEL__}</p>
        <p className="diag" id="diag">
          {isStandalone() ? "standalone" : "browser"} · storage {storageLabel} · saved {savedOnStart} · {buttonHit}
        </p>
      </div>

      {speechHint ? (
        <p className="speech-hint" role="status">
          Нет звука? Выключите беззвучный режим и проверьте громкость
        </p>
      ) : null}

      <details className="word-list" id="all-words">
        <summary>Все слова</summary>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Suomi</th>
                <th scope="col">Русский</th>
                <th scope="col">Произношение</th>
              </tr>
            </thead>
            <tbody id="word-table">
              {catTotal.map((item) => (
                <tr key={item.fi}>
                  <td lang="fi">
                    <span className="fi-cell">
                      {speechSupported() ? <SpeakButton fi={item.fi} inline /> : null}
                      <span>{item.fi}</span>
                    </span>
                  </td>
                  <td>{item.ru}</td>
                  <td>{item.hint ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </main>
  )
}
