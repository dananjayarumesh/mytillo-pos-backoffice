/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base URL of the mytillo API, e.g. http://localhost:8092/v1 */
  readonly VITE_API_BASE_URL: string
  /** Cloudflare Turnstile site key for signup; leave empty to skip the captcha. */
  readonly VITE_TURNSTILE_SITE_KEY?: string
  readonly VITE_RESTAURANTS_URL?: string
  /** The till app installer (Pair a device); defaults to updates.mytillo.lk's fixed link. */
  readonly VITE_TILL_DOWNLOAD_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
