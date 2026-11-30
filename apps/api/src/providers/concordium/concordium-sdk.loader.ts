import { Injectable } from '@nestjs/common';

type CoreSdk = typeof import('@concordium/web-sdk', {
  with: { 'resolution-mode': 'import' },
});
type NodeSdk = typeof import('@concordium/web-sdk/nodejs', {
  with: { 'resolution-mode': 'import' },
});

export interface ConcordiumSdk {
  /** Transactions, types and signing helpers. */
  core: CoreSdk;
  /** The Node gRPC client and its credentials. */
  nodejs: NodeSdk;
}

/**
 * The only place the API loads the Concordium SDK. The SDK is ESM only and the
 * API compiles to CommonJS, so it is loaded with a dynamic import on first use.
 * Tests mock this class: Jest cannot run that import.
 */
@Injectable()
export class ConcordiumSdkLoader {
  private sdk?: Promise<ConcordiumSdk>;

  load(): Promise<ConcordiumSdk> {
    this.sdk ??= this.importSdk().catch((err: unknown) => {
      // Do not keep a failed load: the next call tries again.
      this.sdk = undefined;
      throw err;
    });
    return this.sdk;
  }

  protected async importSdk(): Promise<ConcordiumSdk> {
    const [core, nodejs] = await Promise.all([
      import('@concordium/web-sdk'),
      import('@concordium/web-sdk/nodejs'),
    ]);
    return { core, nodejs };
  }
}
