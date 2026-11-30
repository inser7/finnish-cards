import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react"
import { CATS, CATEGORIES, WORDS, type Word } from "./loadWords.ts"
import { mainFinnishPhrase, speakFinnish, speechSupported, unlockSpeech, watchVoices } from "./speech.ts"
import { loadProgress, requestPersistentStorage, saveProgress, type SavedProgress } from "./storage.ts"

let touchMarked = false

function tapHandlers(action: () => void) {
  return {
    onPointerUp: (event: ReactPointerEvent<HTMLButtonElement>) => {
      if (event.pointerType === "mouse") return
      touchMarked = true
      action()
    },
    onClick: () => {
      if (touchMarked) {
        touchMarked = false
        return
      }
      action()
    },
  }
}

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
  const spokeFromTouch = useRef(false)
  const speak = (event: { stopPropagation: () => void }) => {
    event.stopPropagation()
    speakFinnish(fi)
  }
  return (
    <button
      type="button"
      className={inline ? "speak speak-inline" : "speak"}
      tabIndex={quiet ? -1 : 0}
      aria-hidden={quiet ? true : undefined}
      aria-label="Произнести"
      data-phrase={mainFinnishPhrase(fi)}
      onPointerUp={(event) => {
        event.stopPropagation()
        if (event.pointerType === "mouse") return
        spokeFromTouch.current = true
        speakFinnish(fi)
      }}
      onClick={(event) => {
        event.stopPropagation()
        if (spokeFromTouch.current) {
          spokeFromTouch.current = false
          return
        }
        speak(event)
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

export default function App() {
  const [boot] = useState(() => loadProgress(CATEGORIES.map((item) => item.value)))
  const progressRef = useRef<SavedProgress>(boot)
  const [cat, setCat] = useState(boot.cat)
  const [ruFirst, setRuFirst] = useState(boot.ruFirst)
  const [deck, setDeck] = useState<Word[]>(() => WORDS.slice())
  const [idx, setIdx] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const [known, setKnown] = useState<string[]>(boot.known)
  const [hideKnown, setHideKnown] = useState(boot.hideKnown)
  const [autoSpeak, setAutoSpeak] = useState(boot.autoSpeak)
  const [menuOpen, setMenuOpen] = useState(false)
  const [speechHint, setSpeechHint] = useState(false)

  const remember = (partial: Partial<SavedProgress>) => {
    const knownList = partial.known !== undefined ? partial.known.slice() : progressRef.current.known
    const next: SavedProgress = { ...progressRef.current, ...partial, known: knownList }
    progressRef.current = next
    if (partial.known !== undefined) setKnown(knownList)
    if ("ruFirst" in partial) setRuFirst(next.ruFirst)
    if ("hideKnown" in partial) setHideKnown(next.hideKnown)
    if ("cat" in partial && partial.cat !== undefined) setCat(partial.cat)
    if ("autoSpeak" in partial) setAutoSpeak(next.autoSpeak)
    try {
      saveProgress(next)
    } catch (error) {
      console.error("progress save failed", error)
    }
  }

  useEffect(() => {
    requestPersistentStorage()
    const flush = () => saveProgress(progressRef.current)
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

  useEffect(() => watchVoices(), [])

  useEffect(() => {
    if (!speechSupported()) return
    const unlock = () => {
      window.removeEventListener("pointerup", unlock)
      try {
        unlockSpeech()
      } catch (error) {
        console.error("speechSynthesis unlock", error)
      }
    }
    // Bubble phase, after the button handler. Capture-phase speech was cancelling the click on iOS.
    window.addEventListener("pointerup", unlock)
    return () => window.removeEventListener("pointerup", unlock)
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

  const tap = (action: () => void) => tapHandlers(action)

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

        <p className="progress" id="progress">
          {progress}
        </p>
        <section className="stats" id="stats" aria-label="Статистика" aria-live="polite">
          <SlimStat id="stats-all" title="Всего" counts={overall} />
          {cat === "all" ? null : <SlimStat id="stats-cat" title={topicLabel} counts={topic} />}
        </section>

        <div className="actions">
          <button type="button" id="prev" {...tap(() => go(-1))} disabled={!word}>
            ← Назад
          </button>
          <button
            type="button"
            id="know"
            className={word && known.includes(word.fi) ? "primary is-on" : "primary"}
            {...tap(() => mark(true))}
            disabled={!word}
          >
            ✓ Знаю
          </button>
          <button type="button" id="learn" {...tap(() => mark(false))} disabled={!word}>
            Ещё учу
          </button>
          <button type="button" id="next" {...tap(() => go(1))} disabled={!word}>
            Вперёд →
          </button>
        </div>
      </section>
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
