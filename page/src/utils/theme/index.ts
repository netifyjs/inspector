/**
 * Light or dark
 */
export type ThemeName = 'light' | 'dark'

/**
 * Remembers whether the page is light or dark
 * @class
 */
export class Theme {
  /**
   * Where the choice is kept
   */
  private static readonly key: string = 'netify-inspector-theme'

  /**
   * Static helpers only
   */
  private constructor() {
    return
  }

  /**
   * What's on show
   */
  public static get current(): ThemeName {
    const { colorScheme } = document.documentElement.style
    if (colorScheme === 'light' || colorScheme === 'dark') return colorScheme

    return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  }

  /**
   * Goes back to the last choice
   */
  public static restore(): void {
    const name = localStorage.getItem(Theme.key)
    if (name === 'light' || name === 'dark') {
      document.documentElement.style.colorScheme = name
    }
  }

  /**
   * Switches over
   * @param name light or dark
   */
  public static choose(name: ThemeName): void {
    localStorage.setItem(Theme.key, name)
    document.documentElement.style.colorScheme = name
  }
}
