import { useEffect, useMemo, useState } from "react"
import { CATS, CATEGORIES, WORDS, type Word } from "./loadWords.ts"
import { loadProgress, saveProgress } from "./storage.ts"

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

function Face({ showFi, word, action }: { showFi: boolean; word: Word; action: string }) {
  return (
    <>
      <span className="face-kicker">{showFi ? "Suomi" : "Русский"}</span>
      <span className="face-word" lang={showFi ? "fi" : "ru"}>
        {showFi ? word.fi : word.ru}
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
    <button
      type="button"
      id="card"
      className={flipped ? "card flipped" : "card"}
      data-fi={word.fi}
      data-showing={showingFi ? "fi" : "ru"}
      data-shown={showingFi ? word.fi : word.ru}
      aria-pressed={flipped}
      onClick={onFlip}
    >
      <span className="card-inner">
        <span className="card-face card-front" aria-hidden={flipped}>
          <Face showFi={!ruFirst} word={word} action="Нажми, чтобы перевернуть" />
        </span>
        <span className="card-face card-back" aria-hidden={!flipped}>
          <Face showFi={ruFirst} word={word} action="Нажми, чтобы скрыть" />
        </span>
      </span>
    </button>
  )
}

export default function App() {
  const [boot] = useState(() => loadProgress(CATEGORIES.map((item) => item.value)))
  const [cat, setCat] = useState(boot.cat)
  const [ruFirst, setRuFirst] = useState(boot.ruFirst)
  const [deck, setDeck] = useState<Word[]>(() => WORDS.slice())
  const [idx, setIdx] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const [known, setKnown] = useState<string[]>(boot.known)
  const [hideKnown, setHideKnown] = useState(boot.hideKnown)

  useEffect(() => {
    saveProgress({ known, ruFirst, hideKnown, cat })
  }, [known, ruFirst, hideKnown, cat])

  const visible = useMemo(
    () => deck.filter((word) => (cat === "all" || word.cat === cat) && (!hideKnown || !known.includes(word.fi))),
    [deck, cat, hideKnown, known],
  )
  const safeIdx = visible.length ? idx % visible.length : 0
  const word = visible[safeIdx]
  const catTotal = WORDS.filter((item) => cat === "all" || item.cat === cat)
  const catKnown = catTotal.filter((item) => known.includes(item.fi)).length

  const go = (delta: number) => {
    if (!visible.length) return
    setFlipped(false)
    setIdx((safeIdx + delta + visible.length) % visible.length)
  }

  const mark = (learned: boolean) => {
    if (!word) return
    const currentFi = word.fi
    const length = visible.length
    setKnown((prev) => {
      if (learned && !prev.includes(currentFi)) return prev.concat(currentFi)
      if (!learned) return prev.filter((item) => item !== currentFi)
      return prev
    })
    setFlipped(false)
    if (!(learned && hideKnown)) setIdx((safeIdx + 1) % Math.max(length, 1))
  }

  const progress = `${word ? `Карточка ${safeIdx + 1} из ${visible.length}. ` : ""}Выучено в этой теме: ${catKnown} из ${catTotal.length}.`
  const ratio = catTotal.length ? (catKnown / catTotal.length) * 100 : 0

  return (
    <main className="page">
      <header className="hero">
        <p className="eyebrow">Suomi · Русский</p>
        <h1>Финский: карточки слов</h1>
        <p className="lead">
          Слова и фразы из уроков 1 и 2 плюс базовая лексика на каждый день. Переворачивай карточку, отмечай, что уже
          знаешь, и повторяй остальное.
        </p>
      </header>

      <section className="train" aria-labelledby="train-heading">
        <h2 id="train-heading">Тренировка</h2>

        <div className="cats" role="group" aria-label="Тема">
          {CATS.map((item) => (
            <button
              type="button"
              key={item.value}
              className="cat"
              data-cat={item.value}
              aria-pressed={item.value === cat}
              onClick={() => {
                setCat(item.value)
                setIdx(0)
                setFlipped(false)
              }}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="toggles">
          <label className="toggle">
            <input
              type="checkbox"
              id="ru-first"
              checked={ruFirst}
              onChange={(event) => {
                setRuFirst(event.target.checked)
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
                setHideKnown(event.target.checked)
                setIdx(0)
                setFlipped(false)
              }}
            />
            <span className="track" aria-hidden="true">
              <span className="thumb" />
            </span>
            <span>Скрыть выученные</span>
          </label>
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

        <p className="progress" id="progress" aria-live="polite">
          {progress}
        </p>
        <div className="meter" aria-hidden="true">
          <span id="meter-bar" style={{ width: `${ratio}%` }} />
        </div>

        <div className="actions">
          <button type="button" id="prev" onClick={() => go(-1)} disabled={!word}>
            ← Назад
          </button>
          <button type="button" id="next" onClick={() => go(1)} disabled={!word}>
            Вперёд →
          </button>
          <button
            type="button"
            id="know"
            className={word && known.includes(word.fi) ? "primary is-on" : "primary"}
            onClick={() => mark(true)}
            disabled={!word}
          >
            Знаю ✓
          </button>
          <button type="button" id="learn" onClick={() => mark(false)} disabled={!word}>
            Ещё учу
          </button>
          <button
            type="button"
            id="shuffle"
            onClick={() => {
              setDeck(shuffled(WORDS))
              setIdx(0)
              setFlipped(false)
            }}
          >
            Перемешать
          </button>
          <button
            type="button"
            id="reset"
            onClick={() => {
              setKnown([])
              setDeck(WORDS.slice())
              setIdx(0)
              setFlipped(false)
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
      </section>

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
                  <td lang="fi">{item.fi}</td>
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
