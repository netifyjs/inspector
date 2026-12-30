/**
 * Which part of the world the map shows
 * @class
 */
export class MapCamera {
  /**
   * Pixels kept free around the edge
   */
  private static readonly edge: number = 40

  /**
   * Lengths the scale may show, before the zeros
   */
  private static readonly lengths: readonly number[] = [5, 2, 1]

  /**
   * Pixels for each unit of the world
   */
  public scale: number

  /**
   * Middle of the view on the first axis
   */
  private x: number

  /**
   * Middle of the view on the second axis
   */
  private y: number

  /**
   * Whether it shows the whole world
   */
  private fits: boolean

  /**
   * Smallest and largest position on each axis so far
   */
  private bounds: [left: number, right: number, top: number, bottom: number]

  /**
   * Starts on the whole world
   */
  public constructor() {
    this.scale = 1
    this.x = 0
    this.y = 0
    this.fits = true
    this.bounds = [Infinity, -Infinity, Infinity, -Infinity]
  }

  /**
   * Goes back to the whole world
   */
  public reset(): void {
    this.fits = true
    this.bounds = [Infinity, -Infinity, Infinity, -Infinity]
  }

  /**
   * Makes room for everything
   * @param places id, class, x and y of each entity in turn
   * @param width width of the map
   * @param height height of the map
   */
  public fit(places: readonly number[], width: number, height: number): void {
    if (!this.fits || places.length === 0) return

    let [left, right, top, bottom] = this.bounds
    for (let index = 0; index < places.length; index += 4) {
      const x = places[index + 2]
      const y = places[index + 3]
      if (x == null || y == null) continue

      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
    }

    this.bounds = [left, right, top, bottom]
    if (left > right) return

    this.x = (left + right) / 2
    this.y = (top + bottom) / 2
    this.scale = Math.min(
      Math.max(1, width - MapCamera.edge * 2) / Math.max(1, right - left),
      Math.max(1, height - MapCamera.edge * 2) / Math.max(1, bottom - top),
    )
  }

  /**
   * Where something is across the map
   * @param x position on the first axis
   * @param width width of the map
   */
  public across(x: number, width: number): number {
    return (x - this.x) * this.scale + width / 2
  }

  /**
   * Where something is down the map
   * @param y position on the second axis
   * @param height height of the map
   */
  public down(y: number, height: number): number {
    return (y - this.y) * this.scale + height / 2
  }

  /**
   * Moves by some pixels
   * @param across pixels on the first axis
   * @param down pixels on the second axis
   */
  public drag(across: number, down: number): void {
    this.fits = false
    this.x -= across / this.scale
    this.y -= down / this.scale
  }

  /**
   * Gets closer around a point
   * @param factor how much closer
   * @param across pixels from the middle on the first axis
   * @param down pixels from the middle on the second axis
   */
  public zoom(factor: number, across = 0, down = 0): void {
    this.fits = false
    const before = this.scale
    this.scale = Math.min(1e4, Math.max(1e-4, before * factor))
    this.x += across / before - across / this.scale
    this.y += down / before - down / this.scale
  }

  /**
   * Round positions on show, and where each one is
   * @param step distance between them
   * @param size length of the edge in pixels
   * @param axis 0 or 1
   */
  public marks(
    step: number,
    size: number,
    axis: 0 | 1,
  ): (readonly [value: number, pixels: number])[] {
    const middle = axis === 0 ? this.x : this.y
    const reach = size / 2 / this.scale
    const marks: (readonly [value: number, pixels: number])[] = []
    const last = Math.floor((middle + reach) / step)
    for (let at = Math.ceil((middle - reach) / step); at <= last; at++) {
      marks.push([
        Number((at * step).toPrecision(12)),
        (at * step - middle) * this.scale + size / 2,
      ])
    }

    return marks
  }

  /**
   * A round length that's about this many pixels long
   * @param pixels the longest it may be
   */
  public ruler(pixels: number): number {
    const most = pixels / this.scale
    const power = 10 ** Math.floor(Math.log10(most))
    const length = MapCamera.lengths.find(
      (one: number): boolean => one * power <= most,
    )

    return (length ?? 1) * power
  }
}
