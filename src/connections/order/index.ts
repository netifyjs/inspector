import type {
  ConnectionColumn,
  InspectedConnection,
} from '../../report/index.ts'

/**
 * Finds and sorts connections
 * @class
 */
export class ConnectionOrder {
  /**
   * Sorts names with numbers in them
   */
  private static readonly collator: Intl.Collator = new Intl.Collator('en-GB', {
    numeric: true,
  })

  /**
   * Static helpers only
   */
  private constructor() {
    return
  }

  /**
   * Those that fit a search
   * @param rows the connections
   * @param search part of a name, address, server or world
   */
  public static find<R extends InspectedConnection>(
    rows: readonly R[],
    search: string,
  ): readonly R[] {
    const wanted = search.trim().toLowerCase()
    if (wanted === '') return rows

    return rows.filter(({ name, address, server, world }: R): boolean =>
      [name, address, server, world ?? ''].some((text: string): boolean =>
        text.toLowerCase().includes(wanted),
      ),
    )
  }

  /**
   * How to sort them
   * @param column what they're sorted by
   */
  public static by(
    column: ConnectionColumn,
  ): (left: InspectedConnection, right: InspectedConnection) => number {
    if (column === 'name') {
      return (left, right): number =>
        Number(right.isNamed) - Number(left.isNamed) ||
        ConnectionOrder.compare(left.name, right.name) ||
        left.id - right.id
    }

    if (column === 'server' || column === 'world') {
      return (left, right): number =>
        ConnectionOrder.compare(left[column], right[column]) ||
        left.id - right.id
    }

    return (left, right): number =>
      ConnectionOrder.amount(right, column) -
        ConnectionOrder.amount(left, column) || left.id - right.id
  }

  /**
   * Compares two texts with nothing at the end
   * @param left one of them, or null
   * @param right the other, or null
   */
  private static compare(left: string | null, right: string | null): number {
    if (left === null || right === null) {
      return Number(left === null) - Number(right === null)
    }

    return ConnectionOrder.collator.compare(left, right)
  }

  /**
   * Number of a connection to sort by
   * @param row the connection
   * @param column which number
   */
  private static amount(
    row: InspectedConnection,
    column: Exclude<ConnectionColumn, 'name' | 'server' | 'world'>,
  ): number {
    return column === 'traffic' ? row.received + row.sent : (row[column] ?? -1)
  }
}
