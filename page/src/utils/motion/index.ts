/**
 * Where one entity has been
 */
type Track = {
  /**
   * Number of the class
   */
  kind: number

  /**
   * Positions on both axes in turn, oldest first
   */
  readonly points: number[]

  /**
   * Update it was last in
   */
  update: number
}

/**
 * Moves entities smoothly from one update to the next
 * @class
 */
export class MapMotion {
  /**
   * Milliseconds between updates
   */
  private static readonly pace: number = 100

  /**
   * Positions each entity keeps
   */
  private static readonly kept: number = 14

  /**
   * Entities by id
   */
  public readonly tracks: Map<number, Track>

  /**
   * Whether the visitor asked for less movement
   */
  private readonly still: MediaQueryList

  /**
   * Updates so far
   */
  private updates: number

  /**
   * Moment of the newest one
   */
  private since: number

  /**
   * Whether that one changed any position
   */
  private hasMoved: boolean

  /**
   * Starts with nothing
   */
  public constructor() {
    this.tracks = new Map<number, Track>()
    this.still = matchMedia('(prefers-reduced-motion: reduce)')
    this.updates = 0
    this.since = 0
    this.hasMoved = false
  }

  /**
   * Whether anything is still on its way
   * @param now current time in ms
   */
  public isMoving(now: number): boolean {
    return this.hasMoved && this.progress(now) < 1
  }

  /**
   * How far along it is from the last update to this one, up to 1
   * @param now current time in ms
   */
  public progress(now: number): number {
    if (this.still.matches) return 1

    return Math.min(1, Math.max(0, (now - this.since) / MapMotion.pace))
  }

  /**
   * Takes in the newest positions
   * @param places id, class, x and y of each entity in turn
   * @param now current time in ms
   */
  public add(places: readonly number[], now: number): void {
    this.updates += 1
    this.since = now
    this.hasMoved = false

    for (let index = 0; index < places.length; index += 4) {
      const id = places[index]
      const x = places[index + 2]
      const y = places[index + 3]
      if (id === undefined || x == null || y == null) continue

      const known = this.tracks.get(id)
      if (known === undefined) {
        const kind = places[index + 1] ?? 0
        this.tracks.set(id, {
          kind,
          points: [x, y, x, y],
          update: this.updates,
        })

        continue
      }

      const { points } = known
      if (points.at(-2) !== x || points.at(-1) !== y) this.hasMoved = true

      known.update = this.updates
      points.push(x, y)
      if (points.length > MapMotion.kept * 2) points.splice(0, 2)
    }

    for (const [id, track] of this.tracks) {
      if (track.update !== this.updates) this.tracks.delete(id)
    }
  }

  /**
   * Forgets everything
   */
  public clear(): void {
    this.tracks.clear()
  }

  /**
   * Position between the last two updates on one axis
   * @param points positions on both axes in turn
   * @param axis 0 or 1
   * @param progress how far along it is
   */
  public static between(
    points: readonly number[],
    axis: 0 | 1,
    progress: number,
  ): number {
    const to = points[points.length - 2 + axis] ?? 0
    const from = points[points.length - 4 + axis] ?? to
    return from + (to - from) * progress
  }
}
