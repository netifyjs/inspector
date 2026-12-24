import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

/**
 * Builds the page
 */
export default defineConfig({
  /**
   * Where its source is
   */
  root: 'page',
  /**
   * Vue components
   */
  plugins: [vue()],
  /**
   * What comes out
   */
  build: {
    /**
     * Next to the server's files
     */
    outDir: '../dist/page',
    /**
     * It's outside the page's folder
     */
    emptyOutDir: true,
    /**
     * Browsers it's for
     */
    target: 'es2024',
    /**
     * Keeps light-dark() for the theme button
     */
    cssTarget: ['chrome123', 'firefox120', 'safari17.5'],
    /**
     * Keeps fonts out of the stylesheet
     */
    assetsInlineLimit: 0,
    /**
     * Every browser it's for has this already
     */
    modulePreload: { polyfill: false },
  },
  /**
   * Inspector to talk to in development
   */
  server: {
    /**
     * Where the numbers come from
     */
    proxy: {
      '/live': { target: 'http://127.0.0.1:7100', ws: true },
    },
  },
})
