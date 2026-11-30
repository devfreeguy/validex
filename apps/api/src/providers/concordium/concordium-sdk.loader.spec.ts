import { ConcordiumSdk, ConcordiumSdkLoader } from './concordium-sdk.loader';

const fakeSdk = {} as ConcordiumSdk;

/** Replaces the real import, which Jest cannot run. */
class StubLoader extends ConcordiumSdkLoader {
  readonly importMock = jest.fn<Promise<ConcordiumSdk>, []>();

  protected override importSdk(): Promise<ConcordiumSdk> {
    return this.importMock();
  }
}

describe('ConcordiumSdkLoader', () => {
  it('imports nothing until asked', () => {
    expect(new StubLoader().importMock).not.toHaveBeenCalled();
  });

  it('imports once and shares the promise', async () => {
    const loader = new StubLoader();
    loader.importMock.mockResolvedValue(fakeSdk);

    const first = loader.load();
    const second = loader.load();

    expect(second).toBe(first);
    await expect(first).resolves.toBe(fakeSdk);
    await loader.load();
    expect(loader.importMock).toHaveBeenCalledTimes(1);
  });

  it('retries after a failed import', async () => {
    const loader = new StubLoader();
    loader.importMock
      .mockRejectedValueOnce(new Error('load failed'))
      .mockResolvedValue(fakeSdk);

    await expect(loader.load()).rejects.toThrow('load failed');
    await expect(loader.load()).resolves.toBe(fakeSdk);
    expect(loader.importMock).toHaveBeenCalledTimes(2);
  });
});
