import {
  type Channel,
  Cluster,
  type HandlerContext,
  InboundHandlerAdapter,
  ServerBootstrap,
  StringDecoder,
} from '@netifyjs/netify'

/**
 * Does whatever goes wrong next
 * @class
 */
class Trouble extends InboundHandlerAdapter {
  /**
   * Reads what should go wrong
   * @param context pipeline slot
   * @param message name of the trouble
   */
  public override channelRead(context: HandlerContext, message: unknown): void {
    if (message === 'kick') this.kick(context.channel)
    else if (message === 'throw') throw new Error('Out of cheese')
    else if (message === 'crash') {
      setImmediate((): void => {
        throw new Error('Lost the save')
      })
    }
  }

  /**
   * Closes a connection
   * @param channel the connection
   */
  private kick(channel: Channel): void {
    void channel.close()
  }
}

if (Cluster.workerId === null) {
  const cluster = new Cluster({
    script: import.meta.filename,
    workers: 1,
  }).start()

  process.on('SIGTERM', (): void => {
    void cluster.stop()
  })
} else {
  const server = await new ServerBootstrap()
    .childHandler((channel: Channel): void => {
      channel.pipeline
        .addLast<StringDecoder>('text', new StringDecoder())
        .addLast<Trouble>('trouble', new Trouble())
    })
    .bind({ hostname: '127.0.0.1', port: 0 })

  console.info(`port ${String(server.port)}`)
  Cluster.ready()
}
