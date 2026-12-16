// Application and framework configuration
export default defineNuxtConfig({
  compatibilityDate: '2025-01-01',
  ssr: false, // SPA prototype: all data lives in Pinia memory (refresh resets it)
  devtools: { enabled: false },
  modules: ['@pinia/nuxt'],
  css: ['~/assets/css/main.css'],
  runtimeConfig: {
    public: {
      // Overridden by NUXT_PUBLIC_API_BASE when the backend is ready
      apiBase: ''
    }
  },
  experimental: { appManifest: false },
  typescript: { strict: true },
  app: {
    head: {
      htmlAttrs: { lang: 'en' },
      title: 'CliniQ – Clinic Appointment and Patient Records System',
      meta: [{ name: 'viewport', content: 'width=device-width, initial-scale=1' }],
      link: [
        { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
        { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' },
        {
          rel: 'stylesheet',
          href: 'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap'
        }
      ]
    }
  }
})
