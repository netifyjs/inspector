/**
 * Tells what kind of value came in
 * @class
 */
export class Value {
  /**
   * Static helpers only
   */
  private constructor() {
    return
  }

  /**
   * Members of an object by name, or null
   * @param value what came in
   */
  public static members<T>(
    value: unknown,
  ): Partial<Record<keyof T, unknown>> | null {
    return typeof value === 'object' && value !== null ? value : null
  }

  /**
   * Whether it's a text
   * @param value what came in
   */
  public static isText(value: unknown): value is string {
    return typeof value === 'string'
  }

  /**
   * Whether it's a text or null
   * @param value what came in
   */
  public static isTextOrNull(value: unknown): value is string | null {
    return value === null || Value.isText(value)
  }

  /**
   * Whether it's a whole number
   * @param value what came in
   */
  public static isWhole(value: unknown): value is number {
    return Number.isSafeInteger(value)
  }

  /**
   * Whether it's a whole number or null
   * @param value what came in
   */
  public static isWholeOrNull(value: unknown): value is number | null {
    return value === null || Value.isWhole(value)
  }

  /**
   * Whether it's a list of objects
   * @param value anything
   */
  public static areObjects(value: unknown): value is readonly object[] {
    return (
      Array.isArray(value) &&
      value.every(
        (one: unknown): boolean => typeof one === 'object' && one !== null,
      )
    )
  }
}
