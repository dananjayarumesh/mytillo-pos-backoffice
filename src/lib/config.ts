export const config = {
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL || 'http://localhost:8092/v1',
  turnstileSiteKey: import.meta.env.VITE_TURNSTILE_SITE_KEY || '',
  displayTimezone: 'Asia/Colombo',
  // Restaurants sign up for mytillo resto; the signup page points them to its landing page.
  restaurantsUrl: import.meta.env.VITE_RESTAURANTS_URL || 'https://mytillo.lk/restaurants',
}
