/**
 * Where a process finds the inspector
 */
export type AgentOptions = {
  /**
   * Host it listens on
   */
  readonly hostname: string

  /**
   * Port it listens on
   */
  readonly port: number

  /**
   * What processes have to know
   */
  readonly secret: string
}

/**
 * Tells the server's processes where the inspector is
 * @class
 */
export class AgentSettings {
  /**
   * Environment variable they travel in
   */
  public static readonly variable: string = 'NETIFY_INSPECTOR'

  /**
   * Static helpers only
   */
  private constructor() {
    return
  }

  /**
   * Writes them down
   * @param options the options
   */
  public static write(options: AgentOptions): string {
    return JSON.stringify(options)
  }

  /**
   * Reads them back
   * @param environment variables of the process
   */
  public static read(
    environment: Readonly<Record<string, string | undefined>>,
  ): AgentOptions {
    const text = environment[AgentSettings.variable]
    if (text === undefined) throw new Error('Inspector was not started')

    return JSON.parse(text) as AgentOptions
  }
}
