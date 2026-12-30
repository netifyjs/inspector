/**
 * Draws a canvas again after its size or colours change
 * @class
 */
export class Repaint {
  /**
   * Draws it
   */
  private readonly draw: () => void

  /**
   * Notices another size
   */
  private readonly sizes: ResizeObserver

  /**
   * Notices the theme button
   */
  private readonly theme: MutationObserver

  /**
   * Notices the system's theme
   */
  private readonly scheme: MediaQueryList

  /**
   * @param canvas the canvas
   * @param draw draws it
   */
  public constructor(canvas: HTMLCanvasElement, draw: () => void) {
    this.draw = draw
    this.sizes = new ResizeObserver(draw)
    this.theme = new MutationObserver(draw)
    this.scheme = matchMedia('(prefers-color-scheme: dark)')
    this.sizes.observe(canvas)
    this.theme.observe(document.documentElement, { attributeFilter: ['style'] })
    this.scheme.addEventListener('change', draw)
  }

  /**
   * Stops looking out for changes
   */
  public end(): void {
    this.sizes.disconnect()
    this.theme.disconnect()
    this.scheme.removeEventListener('change', this.draw)
  }
}
