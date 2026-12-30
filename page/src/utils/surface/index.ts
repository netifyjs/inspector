import { Theme, type ThemeName } from '../theme/index.ts'

/**
 * A colour in the stylesheet
 */
export type ColourName =
  'fg' | 'muted' | 'faint' | 'line' | 'edge' | 'bar' | 'surface'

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
   * Width in pixels
   */
  public width: number

  /**
   * Height in pixels
   */
  public height: number

  /**
   * Colours read so far
   */
  private readonly colours: Map<ColourName, string>

  /**
   * Theme they're from, or null
   */
  private theme: ThemeName | null

  /**
   * @param canvas the element
   */
  public constructor(canvas: HTMLCanvasElement) {
    const context = canvas.getContext('2d')
    if (context === null) throw new Error('Canvas is unavailable')

    this.canvas = canvas
    this.context = context
    this.width = canvas.clientWidth
    this.height = canvas.clientHeight
    this.colours = new Map<ColourName, string>()
    this.theme = null
  }

  /**
   * Looks up its size and theme again
   */
  public measure(): void {
    this.width = this.canvas.clientWidth
    this.height = this.canvas.clientHeight

    const { current } = Theme
    if (this.theme !== current) this.colours.clear()
    this.theme = current
  }

  /**
   * Wipes it clean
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
  public colour(name: ColourName): string {
    const known = this.colours.get(name)
    if (known !== undefined) return known

    const { canvas } = this
    canvas.style.color = `var(--${name})`
    const { color } = getComputedStyle(canvas)
    this.colours.set(name, color)
    return color
  }
}
