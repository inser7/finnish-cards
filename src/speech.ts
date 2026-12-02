const FINNISH = "fi-FI"
const RATE = 0.9

const heldUtterances: SpeechSynthesisUtterance[] = []

export function speechSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined"
}

/** Keep the main Finnish phrase. Drop slash-alternatives, parenthetical notes, and a trailing ellipsis. */
export function mainFinnishPhrase(text: string): string {
  let phrase = text.trim().replace(/\s*\([^)]*\)\s*/g, " ")
  phrase = phrase.split(/\s*\/\s*/)[0]?.trim() ?? phrase
  phrase = phrase.replace(/…+\s*\??$/u, (match) => (match.includes("?") ? "?" : ""))
  phrase = phrase.replace(/\.{3,}\s*\??$/g, (match) => (match.includes("?") ? "?" : ""))
  return phrase.replace(/\s+/g, " ").trim()
}

function isFinnishVoice(voice: SpeechSynthesisVoice): boolean {
  return voice.lang.toLowerCase().replace("_", "-").startsWith("fi")
}

export function pickFinnishVoice(voices: readonly SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  const finnish = voices.filter(isFinnishVoice)
  return finnish.find((voice) => voice.name.toLowerCase().includes("satu")) ?? finnish[0] ?? null
}

function hold(utterance: SpeechSynthesisUtterance): void {
  heldUtterances.push(utterance)
  const release = () => {
    const index = heldUtterances.indexOf(utterance)
    if (index >= 0) heldUtterances.splice(index, 1)
  }
  const previousEnd = utterance.onend
  utterance.onend = (event) => {
    release()
    if (typeof previousEnd === "function") previousEnd.call(utterance, event)
  }
}

function notifySilent(): void {
  window.dispatchEvent(new CustomEvent("fi-speech-silent"))
}

/** Prime the voice list. Never block speaking on this. */
export function watchVoices(): () => void {
  if (!speechSupported()) return () => {}
  const synth = window.speechSynthesis
  const prime = () => {
    synth.getVoices()
  }
  try {
    prime()
    synth.addEventListener("voiceschanged", prime)
  } catch (error) {
    console.error("speechSynthesis voices", error)
  }
  return () => {
    try {
      synth.removeEventListener("voiceschanged", prime)
    } catch {
      // ignore
    }
  }
}

/**
 * Silent utterance inside the first user gesture so iOS unlocks speech.
 * Do not call this from the speak button itself.
 */
export function unlockSpeech(): void {
  if (!speechSupported()) return
  try {
    const synth = window.speechSynthesis
    const utterance = new SpeechSynthesisUtterance(" ")
    utterance.lang = FINNISH
    utterance.volume = 0
    utterance.rate = 1
    hold(utterance)
    try {
      if (synth.paused) synth.resume()
    } catch {
      // resume() throws if the engine was never started.
    }
    synth.speak(utterance)
  } catch (error) {
    console.error("speechSynthesis unlock", error)
  }
}

/** Must run synchronously inside the tap handler. No await before speak(). */
export function speakFinnish(text: string): void {
  if (!speechSupported()) return
  const phrase = mainFinnishPhrase(text)
  if (!phrase) return
  try {
    const synth = window.speechSynthesis
    const voices = synth.getVoices()
    const utterance = new SpeechSynthesisUtterance(phrase)
    utterance.lang = FINNISH
    utterance.rate = RATE
    if (voices.length > 0) {
      const voice = pickFinnishVoice(voices)
      if (voice) {
        try {
          utterance.voice = voice
        } catch (error) {
          console.error("speechSynthesis voice", error)
        }
      }
    }
    let started = false
    utterance.onstart = () => {
      started = true
    }
    utterance.onerror = (event) => {
      console.error("speechSynthesis error", event.error)
      notifySilent()
    }
    hold(utterance)
    try {
      if (synth.paused) synth.resume()
    } catch {
      // ignore
    }
    if (synth.speaking || synth.pending) synth.cancel()
    synth.speak(utterance)
    window.setTimeout(() => {
      if (!started) notifySilent()
    }, 1500)
  } catch (error) {
    console.error("speechSynthesis speak", error)
    notifySilent()
  }
}
