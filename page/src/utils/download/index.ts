/**
 * Saves things from the page as files
 * @class
 */
export class Download {
  /**
   * Static helpers only
   */
  private constructor() {
    return
  }

  /**
   * Saves text as a file
   * @param name name of the file
   * @param text what's in it
   */
  public static save(name: string, text: string): void {
    const url = URL.createObjectURL(
      new Blob([text], { type: 'application/json' }),
    )

    const link = document.createElement('a')
    link.href = url
    link.download = name.replaceAll(/[^\w.-]+/g, '-')
    link.click()
    setTimeout((): void => {
      URL.revokeObjectURL(url)
    }, 1000)
  }

  /**
   * Saves a value as readable JSON
   * @param name name of the file
   * @param value what's in it
   */
  public static json(name: string, value: unknown): void {
    Download.save(name, JSON.stringify(value, null, 2))
  }
}
