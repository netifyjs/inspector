/**
 * Outlines that tell classes apart on the map
 * @class
 */
export class MapShape {
  /**
   * Corners of each shape around its middle
   */
  private static readonly corners: readonly (readonly (readonly [
    x: number,
    y: number,
  ])[])[] = [
    [
      [-0.9, -0.9],
      [0.9, -0.9],
      [0.9, 0.9],
      [-0.9, 0.9],
    ],
    [],
    [
      [0, -1.2],
      [1.1, 0.9],
      [-1.1, 0.9],
    ],
    [
      [0, -1.3],
      [1.3, 0],
      [0, 1.3],
      [-1.3, 0],
    ],
  ]

  /**
   * Static helpers only
   */
  private constructor() {
    return
  }

  /**
   * Adds one to the path
   * @param path what's being drawn
   * @param index place of the class
   * @param x middle on the first axis
   * @param y middle on the second axis
   * @param radius how large it is
   */
  public static trace(
    path: Path2D,
    index: number,
    x: number,
    y: number,
    radius: number,
  ): void {
    const corners = MapShape.corners[index % MapShape.corners.length] ?? []
    if (corners.length === 0) {
      path.moveTo(x + radius, y)
      path.arc(x, y, radius, 0, Math.PI * 2)
      return
    }

    for (const [place, [across, down]] of corners.entries()) {
      if (place === 0) path.moveTo(x + across * radius, y + down * radius)
      else path.lineTo(x + across * radius, y + down * radius)
    }

    path.closePath()
  }

  /**
   * Corners as an SVG polygon, or null for a circle
   * @param index place of the class
   */
  public static points(index: number): string | null {
    const corners = MapShape.corners[index % MapShape.corners.length] ?? []
    return corners.length === 0 ? null : corners.flat().join(' ')
  }
}
