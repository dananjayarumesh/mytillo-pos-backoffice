export const config = {
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL || 'http://localhost:8092/v1',
  turnstileSiteKey: import.meta.env.VITE_TURNSTILE_SITE_KEY || '',
  displayTimezone: 'Asia/Colombo',
  // Restaurants sign up for mytillo resto; the signup page points them to its landing page.
  restaurantsUrl: import.meta.env.VITE_RESTAURANTS_URL || 'https://mytillo.lk/restaurants',
  // The till app's Windows installer: a fixed link that publish-update keeps on the newest version
  // (../mytillo-pos-terminal README → Releasing an update).
  tillDownloadUrl:
    import.meta.env.VITE_TILL_DOWNLOAD_URL || 'https://updates.mytillo.lk/terminal/mytillo-Setup.exe',
}
