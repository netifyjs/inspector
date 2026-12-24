declare module '*.vue' {
  import type { DefineComponent } from 'vue'

  /**
   * Any component, for tools that can't read them
   */
  const component: DefineComponent
  export default component
}
