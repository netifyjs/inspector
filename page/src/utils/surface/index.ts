/**
 * Canvas that stays sharp at any size
 * @class
 */
export class Surface {
  /**
   * What gets drawn on
   */
  public readonly context: CanvasRenderingContext2D

  /**
   * The element
   */
  public readonly canvas: HTMLCanvasElement

  /**
   * @param canvas the element
   */
  public constructor(canvas: HTMLCanvasElement) {
    const context = canvas.getContext('2d')
    if (context === null) throw new Error('Canvas is unavailable')

    this.canvas = canvas
    this.context = context
  }

  /**
   * Width in pixels
   */
  public get width(): number {
    return this.canvas.clientWidth
  }

  /**
   * Height in pixels
   */
  public get height(): number {
    return this.canvas.clientHeight
  }

  /**
   * Wipes it clean at the size it has now
   */
  public clear(): void {
    const { canvas, context, width, height } = this
    const ratio = devicePixelRatio
    const across = Math.round(width * ratio)
    const down = Math.round(height * ratio)
    if (canvas.width !== across) canvas.width = across
    if (canvas.height !== down) canvas.height = down

    context.setTransform(ratio, 0, 0, ratio, 0, 0)
    context.clearRect(0, 0, width, height)
  }

  /**
   * A colour from the stylesheet
   * @param name name of the property
   */
  public colour(
    name: 'fg' | 'muted' | 'faint' | 'line' | 'edge' | 'bar' | 'surface',
  ): string {
    const { canvas } = this
    canvas.style.color = `var(--${name})`
    return getComputedStyle(canvas).color
  }
}
