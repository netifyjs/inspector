import '@fontsource-variable/geist'
import '@fontsource-variable/geist-mono'
import { createPinia } from 'pinia'
import { createApp } from 'vue'

import App from '../app/index.vue'
import '../styles/index.css'
import { Theme } from '../utils/theme/index.ts'

Theme.restore()
createApp(App).use(createPinia()).mount('#app')
