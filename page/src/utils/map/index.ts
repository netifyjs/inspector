import type { ProbedWorld } from '@netifyjs/protocol'

import type { InspectedPlayer } from '../../../../src/report/index.ts'

import { MapCamera } from '../camera/index.ts'
import { MapMotion } from '../motion/index.ts'
import { MapShape } from '../shape/index.ts'
import { Surface } from '../surface/index.ts'

/**
 * What to point out on the map
 */
export type MapMarks = {
  /**
   * Picked entity, or null
   */
  readonly picked: number | null

  /**
   * Entity under the pointer, or null
   */
  readonly hovered: number | null

  /**
   * Picked player's name, or null
   */
  readonly player: string | null

  /**
   * Players by the entity they follow
   */
  readonly owners: ReadonlyMap<number, InspectedPlayer>

  /**
   * Classes to leave out
   */
  readonly hidden: ReadonlySet<number>

  /**
   * Names an entity
   */
  readonly name: (id: number, kind: number) => string
}

/**
 * Room a name takes up
 */
type Label = readonly [left: number, top: number, right: number, bottom: number]

/**
 * Draws where everything stands
 * @class
 */
export class WorldMap {
  /**
   * Pixels a click may be off by
   */
  private static readonly slack: number = 16

  /**
   * Pixels on the left for the numbers
   */
  private static readonly side: number = 52

  /**
   * Pixels at the bottom for the numbers
   */
  private static readonly foot: number = 28

  /**
   * Most pixels between two numbers
   */
  private static readonly gap: number = 150

  /**
   * What it's drawn on
   */
  private readonly surface: Surface

  /**
   * Which part of the world is on show
   */
  private readonly camera: MapCamera

  /**
   * Moves the entities
   */
  private readonly motion: MapMotion

  /**
   * Place of each class by number
   */
  private shapes: ReadonlyMap<number, number>

  /**
   * World right now, or null
   */
  private world: ProbedWorld | null

  /**
   * Ids the picked player sees
   */
  private visible: ReadonlySet<number>

  /**
   * Classes left out
   */
  private hidden: ReadonlySet<number>

  /**
   * How far along the movement is, up to 1
   */
  private progress: number

  /**
   * Names written so far
   */
  private labels: Label[]

  /**
   * @param canvas where to draw
   */
  public constructor(canvas: HTMLCanvasElement) {
    this.surface = new Surface(canvas)
    this.camera = new MapCamera()
    this.motion = new MapMotion()
    this.shapes = new Map<number, number>()
    this.world = null
    this.visible = new Set<number>()
    this.hidden = new Set<number>()
    this.progress = 1
    this.labels = []
  }

  /**
   * Width without the numbers
   */
  private get width(): number {
    return this.surface.width - WorldMap.side
  }

  /**
   * Height without the numbers
   */
  private get height(): number {
    return this.surface.height - WorldMap.foot
  }

  /**
   * Whether it has to be drawn again on the next frame
   */
  public get isMoving(): boolean {
    return this.motion.isMoving(performance.now())
  }

  /**
   * Starts on another world
   * @param kinds numbers of its classes
   */
  public start(kinds: Iterable<number>): void {
    this.shapes = new Map<number, number>(
      [...kinds].map((kind, index): [number, number] => [kind, index]),
    )

    this.world = null
    this.motion.clear()
    this.camera.reset()
  }

  /**
   * Takes in the world right now
   * @param world the world
   */
  public show(world: ProbedWorld): void {
    this.world = world
    this.visible = new Set<number>(world.visible)
    this.motion.add(world.places, performance.now())
  }

  /**
   * Shows all of it again
   */
  public reset(): void {
    this.camera.reset()
  }

  /**
   * Moves by some pixels
   * @param across pixels on the first axis
   * @param down pixels on the second axis
   */
  public drag(across: number, down: number): void {
    this.camera.drag(across, down)
  }

  /**
   * Gets closer to the middle
   * @param factor how much closer
   */
  public zoom(factor: number): void {
    this.camera.zoom(factor)
  }

  /**
   * Gets closer to a point
   * @param factor how much closer
   * @param across the point on the first axis
   * @param down the point on the second axis
   */
  public zoomAt(factor: number, across: number, down: number): void {
    this.camera.zoom(
      factor,
      across - WorldMap.side - this.width / 2,
      down - this.height / 2,
    )
  }

  /**
   * Draws a picture
   * @param marks what to point out
   */
  public draw(marks: MapMarks): void {
    this.surface.measure()

    const { surface, camera, world, width, height } = this
    const { context } = surface
    surface.clear()
    if (world === null) return

    camera.fit(world.places, width, height)
    this.progress = this.motion.progress(performance.now())
    this.hidden = marks.hidden
    this.labels = []

    context.save()
    context.translate(WorldMap.side, 0)
    context.beginPath()
    context.rect(0, 0, width, height)
    context.clip()
    this.drawView(world, marks.player)
    this.drawEntities(world, marks.owners)
    if (marks.hovered !== marks.picked) this.point(marks.hovered, marks, false)
    this.point(marks.picked, marks, true)
    this.drawNames(world, marks.owners)
    context.restore()

    this.drawNumbers()
  }

  /**
   * Id of the closest entity, or null
   * @param across pointer on the first axis
   * @param down pointer on the second axis
   */
  public closest(across: number, down: number): number | null {
    let best = WorldMap.slack
    let found: number | null = null
    for (const [id, { kind, points }] of this.motion.tracks) {
      if (this.hidden.has(kind)) continue

      const [x, y] = this.place(points)
      const distance = Math.hypot(x + WorldMap.side - across, y - down)
      if (distance >= best) continue

      best = distance
      found = id
    }

    return found
  }

  /**
   * Draws every entity, with players filled in
   * @param world the world
   * @param owners players by the entity they follow
   */
  private drawEntities(
    world: ProbedWorld,
    owners: ReadonlyMap<number, InspectedPlayer>,
  ): void {
    const { surface, camera, progress, width, height } = this
    const { context } = surface
    const things = { near: new Path2D(), far: new Path2D() }
    const players = { near: new Path2D(), far: new Path2D() }

    for (const [id, { kind, points }] of this.motion.tracks) {
      if (this.hidden.has(kind)) continue

      const x = camera.across(MapMotion.between(points, 0, progress), width)
      const y = camera.down(MapMotion.between(points, 1, progress), height)
      if (x < -20 || y < -20 || x > width + 20 || y > height + 20) continue

      const isPlayer = owners.has(id)
      const paths = isPlayer ? players : things
      const isNear = world.view === null || this.visible.has(id)
      MapShape.trace(
        isNear ? paths.near : paths.far,
        this.shapes.get(kind) ?? 0,
        x,
        y,
        isPlayer ? 5 : 3.5,
      )
    }

    context.lineWidth = 1
    context.strokeStyle = surface.colour('edge')
    context.stroke(things.far)
    context.strokeStyle = surface.colour(
      world.view === null ? 'faint' : 'muted',
    )

    context.stroke(things.near)
    context.fillStyle = surface.colour('edge')
    context.fill(players.far)
    context.fillStyle = surface.colour('fg')
    context.fill(players.near)
  }

  /**
   * Writes the players' names where there's room
   * @param world the world
   * @param owners players by the entity they follow
   */
  private drawNames(
    world: ProbedWorld,
    owners: ReadonlyMap<number, InspectedPlayer>,
  ): void {
    for (const [id, { name }] of owners) {
      const track = this.motion.tracks.get(id)
      if (track === undefined || this.hidden.has(track.kind)) continue
      if (world.view !== null && !this.visible.has(id)) continue

      const [x, y] = this.place(track.points)
      this.write(name, x, y - 14, 'muted')
    }
  }

  /**
   * Draws how far the picked player sees
   * @param world the world
   * @param name what to call them, or null
   */
  private drawView(world: ProbedWorld, name: string | null): void {
    const { view } = world
    if (view === null || name === null) return

    const { surface, camera } = this
    const { context } = surface
    const x = camera.across(view.x, this.width)
    const y = camera.down(view.y, this.height)
    const radius = view.range * camera.scale
    context.beginPath()
    context.arc(x, y, radius, 0, Math.PI * 2)
    context.lineWidth = 1
    context.strokeStyle = surface.colour('fg')
    context.stroke()
    this.write(`What ${name} sees`, x, Math.max(12, y - radius - 14), 'fg')
  }

  /**
   * Points an entity out
   * @param id its id, or null
   * @param marks how to name it
   * @param isPicked whether it's the picked one
   */
  private point(id: number | null, marks: MapMarks, isPicked: boolean): void {
    const track = id === null ? undefined : this.motion.tracks.get(id)
    if (id === null || track === undefined) return

    const { surface } = this
    const { context } = surface
    const [x, y] = this.place(track.points)
    context.beginPath()
    for (let index = 0; index < track.points.length - 2; index += 2) {
      const [across, down] = this.spot(track.points, index)
      if (index === 0) context.moveTo(across, down)
      else context.lineTo(across, down)
    }

    context.lineTo(x, y)
    context.lineWidth = 1
    context.strokeStyle = surface.colour('muted')
    context.stroke()

    context.beginPath()
    context.rect(x - 10, y - 10, 20, 20)
    context.strokeStyle = surface.colour(isPicked ? 'fg' : 'muted')
    context.stroke()
    this.write(marks.name(id, track.kind), x, y - 20, 'fg')
  }

  /**
   * Writes positions along the edges
   */
  private drawNumbers(): void {
    const { surface, camera, width, height } = this
    const { context } = surface
    const { side } = WorldMap
    const step = camera.ruler(WorldMap.gap)
    context.beginPath()
    context.moveTo(side - 0.5, 0)
    context.lineTo(side - 0.5, height + 0.5)
    context.lineTo(side + width, height + 0.5)

    context.font = '11px "Geist Mono Variable", monospace'
    context.fillStyle = surface.colour('faint')
    context.textBaseline = 'middle'
    context.textAlign = 'center'
    for (const [value, x] of camera.marks(step, width, 0)) {
      context.moveTo(side + x, height)
      context.lineTo(side + x, height + 5)
      if (x > 20 && x < width - 20) {
        context.fillText(String(value), side + x, height + 16)
      }
    }

    context.textAlign = 'right'
    for (const [value, y] of camera.marks(step, height, 1)) {
      context.moveTo(side - 5, y)
      context.lineTo(side, y)
      if (y > 10) context.fillText(String(value), side - 10, y)
    }

    context.lineWidth = 1
    context.strokeStyle = surface.colour('edge')
    context.stroke()
  }

  /**
   * Writes a name unless another is in the way
   * @param text the name
   * @param x its middle across the map
   * @param y its middle down the map
   * @param colour colour of the text
   */
  private write(
    text: string,
    x: number,
    y: number,
    colour: 'fg' | 'muted',
  ): void {
    const { surface } = this
    const { context } = surface
    context.font = '12px "Geist Variable", sans-serif'
    const half = context.measureText(text).width / 2 + 3
    const label: Label = [x - half, y - 8, x + half, y + 8]
    const isTaken = this.labels.some(
      ([left, top, right, bottom]): boolean =>
        label[0] < right &&
        label[2] > left &&
        label[1] < bottom &&
        label[3] > top,
    )
    if (isTaken) return

    this.labels.push(label)
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.lineWidth = 4
    context.lineJoin = 'round'
    context.strokeStyle = surface.colour('surface')
    context.strokeText(text, x, y)
    context.fillStyle = surface.colour(colour)
    context.fillText(text, x, y)
  }

  /**
   * Where an entity is on the map right now
   * @param points its positions
   */
  private place(points: readonly number[]): readonly [x: number, y: number] {
    const { camera, progress } = this
    return [
      camera.across(MapMotion.between(points, 0, progress), this.width),
      camera.down(MapMotion.between(points, 1, progress), this.height),
    ]
  }

  /**
   * Where an entity was on the map
   * @param points its positions
   * @param index which one
   */
  private spot(
    points: readonly number[],
    index: number,
  ): readonly [x: number, y: number] {
    return [
      this.camera.across(points[index] ?? 0, this.width),
      this.camera.down(points[index + 1] ?? 0, this.height),
    ]
  }
}
