import { Surface } from '../surface/index.ts'

/**
 * Draws numbers over time as a line
 * @class
 */
export class Curve {
  /**
   * What it's drawn on
   */
  private readonly surface: Surface

  /**
   * @param canvas where to draw
   */
  public constructor(canvas: HTMLCanvasElement) {
    this.surface = new Surface(canvas)
  }

  /**
   * Notes the size of the canvas
   */
  public measure(): void {
    this.surface.measure()
  }

  /**
   * How many points fit
   */
  public get room(): number {
    return Math.max(2, Math.floor(this.surface.width / 2))
  }

  /**
   * Draws the line, with gaps where there's nothing
   * @param values the numbers, oldest first
   * @param top number at the top edge
   * @param picked place of the number pointed at, or null
   */
  public draw(
    values: readonly (number | null)[],
    top: number,
    picked: number | null,
  ): void {
    const { surface } = this
    const { context, width, height } = surface
    const step = width / Math.max(1, values.length - 1)
    const high = (value: number): number =>
      height - 1 - (value / top) * (height - 3)

    surface.clear()
    context.strokeStyle = surface.colour('fg')
    context.fillStyle = surface.colour('fg')
    context.lineWidth = 1.5
    context.lineJoin = 'round'
    context.beginPath()
    let isDown = false
    values.forEach((value: number | null, index: number): void => {
      if (value === null) {
        isDown = false
        return
      }

      if (isDown) context.lineTo(index * step, high(value))
      else context.moveTo(index * step, high(value))
      isDown = true
    })

    context.stroke()

    const value = picked === null ? null : (values[picked] ?? null)
    if (picked === null) return

    context.fillStyle = surface.colour('bar')
    context.fillRect(Math.round(picked * step), 0, 1, height)
    if (value === null) return

    context.fillStyle = surface.colour('fg')
    context.beginPath()
    context.arc(picked * step, high(value), 3.5, 0, Math.PI * 2)
    context.fill()
  }
}
