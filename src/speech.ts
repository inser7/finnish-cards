const FINNISH = "fi-FI"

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

export function watchVoices(): () => void {
  if (!speechSupported()) return () => {}
  const synth = window.speechSynthesis
  const prime = () => {
    synth.getVoices()
  }
  prime()
  synth.addEventListener("voiceschanged", prime)
  return () => synth.removeEventListener("voiceschanged", prime)
}

/** Must run inside the tap handler so iOS Safari is allowed to speak. */
export function speakFinnish(text: string): void {
  if (!speechSupported()) return
  const phrase = mainFinnishPhrase(text)
  if (!phrase) return
  const synth = window.speechSynthesis
  const voice = pickFinnishVoice(synth.getVoices())
  const utterance = new SpeechSynthesisUtterance(phrase)
  utterance.lang = FINNISH
  utterance.rate = 0.9
  if (voice) {
    try {
      utterance.voice = voice
    } catch {
      // Some engines reject a voice object that did not come from getVoices().
    }
  }
  synth.cancel()
  synth.speak(utterance)
}
