import { Surface } from '../surface/index.ts'

/**
 * Draws how long each tick took
 * @class
 */
export class TickBars {
  /**
   * Pixels each tick gets
   */
  private static readonly pitch: number = 5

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
   * Looks up its size and theme again
   */
  public measure(): void {
    this.surface.measure()
  }

  /**
   * Ticks that fit
   */
  public get room(): number {
    return Math.floor(this.surface.width / TickBars.pitch)
  }

  /**
   * Place of the tick under the pointer, counted back from the newest
   * @param across where the pointer is
   */
  public placeOf(across: number): number {
    return Math.floor((this.surface.width - across) / TickBars.pitch)
  }

  /**
   * Draws the bars
   * @param ticks how long each took in ms, oldest first
   * @param top time at the top in ms
   * @param hovered place of the one to point out, or null
   */
  public draw(
    ticks: readonly number[],
    top: number,
    hovered: number | null,
  ): void {
    const { surface, room } = this
    const { context, width, height } = surface
    surface.clear()

    const [strong, quiet, empty] = [
      surface.colour('fg'),
      surface.colour('bar'),
      surface.colour('line'),
    ]

    for (let back = 0; back < room; back++) {
      const tick = ticks.at(-1 - back)
      const size =
        tick === undefined ? 1 : Math.max(2, (tick / top) * (height - 1))

      const isStrong = hovered === null || hovered === back
      context.fillStyle = tick === undefined ? empty : isStrong ? strong : quiet
      context.fillRect(
        width - (back + 1) * TickBars.pitch + 2,
        height - size,
        TickBars.pitch - 2,
        size,
      )
    }
  }
}
