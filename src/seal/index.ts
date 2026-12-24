import { createHash } from 'node:crypto'
import type { ConnectionOptions, TlsOptions } from 'node:tls'

/**
 * Encrypts what processes and the inspector say with a secret both know
 * @class
 */
export class Seal {
  /**
   * Fresh keys for each connection, signed with the secret
   */
  private static readonly cipher: string = 'ECDHE-PSK-CHACHA20-POLY1305'

  /**
   * TLS version that Bun and Node both speak without certificates
   */
  private static readonly version = 'TLSv1.2'

  /**
   * Milliseconds a stranger has to prove they know the secret
   */
  private static readonly patience: number = 5000

  /**
   * Made from the secret
   */
  private readonly key: Buffer

  /**
   * @param secret what both ends know
   */
  public constructor(secret: string) {
    this.key = createHash('sha256').update(secret).digest()
  }

  /**
   * Settings for the inspector's end
   */
  public get listener(): TlsOptions {
    return {
      ciphers: Seal.cipher,
      minVersion: Seal.version,
      maxVersion: Seal.version,
      handshakeTimeout: Seal.patience,
      pskCallback: (): Buffer => this.key,
    }
  }

  /**
   * Settings for a process's end
   */
  public get dialler(): ConnectionOptions {
    return {
      ciphers: Seal.cipher,
      minVersion: Seal.version,
      maxVersion: Seal.version,
      checkServerIdentity: (): undefined => undefined,
      pskCallback: (): { psk: Buffer; identity: string } => ({
        psk: this.key,
        identity: 'netify',
      }),
    }
  }
}
