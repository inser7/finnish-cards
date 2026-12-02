import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { registerSW } from "virtual:pwa-register"
import App from "./App.tsx"
import "./index.css"

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  const hadController = navigator.serviceWorker.controller !== null
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadController) return
    try {
      if (sessionStorage.getItem("fi-sw-reload") === "1") return
      sessionStorage.setItem("fi-sw-reload", "1")
    } catch {
      // sessionStorage can throw in private mode; still reload once per document.
    }
    window.location.reload()
  })
  registerSW({
    immediate: true,
    onRegisteredSW(_url, registration) {
      if (!registration) return
      const update = () => {
        registration.update().catch(() => {})
      }
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") update()
      })
    },
  })
}

const root = document.getElementById("root")
if (!root) throw new Error("Не найден #root")

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
