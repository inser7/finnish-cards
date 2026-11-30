declare module "virtual:pwa-register" {
  export function registerSW(options?: {
    immediate?: boolean
    onNeedReload?: () => void
    onRegisteredSW?: (swUrl: string, registration: ServiceWorkerRegistration | undefined) => void
  }): (reloadPage?: boolean) => Promise<void>
}
