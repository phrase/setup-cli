jest.mock('@actions/core');
jest.mock('@actions/tool-cache');
jest.mock('@actions/http-client');
jest.mock('node:child_process');

const core = require('@actions/core');
const toolCache = require('@actions/tool-cache');
const httpClient = require('@actions/http-client');
const { resolveLatestVersion, run } = require('./setup');

let getJson;

beforeEach(() => {
  jest.resetAllMocks();
  getJson = jest.fn();
  httpClient.HttpClient.mockImplementation(() => ({ getJson }));
});

function mockInputs(inputs) {
  core.getInput.mockImplementation((name) => inputs[name] || '');
}

describe('resolveLatestVersion', () => {
  test('returns the tag of the latest phrase-cli release', async () => {
    getJson.mockResolvedValue({ statusCode: 200, result: { tag_name: '2.82.0' } });

    await expect(resolveLatestVersion('')).resolves.toBe('2.82.0');
    expect(getJson).toHaveBeenCalledWith(
      'https://api.github.com/repos/phrase/phrase-cli/releases/latest',
      { Accept: 'application/vnd.github+json' },
    );
  });

  test('sends the token when one is given', async () => {
    getJson.mockResolvedValue({ statusCode: 200, result: { tag_name: '2.82.0' } });

    await resolveLatestVersion('secret');
    expect(getJson.mock.calls[0][1]).toEqual({
      Accept: 'application/vnd.github+json',
      Authorization: 'Bearer secret',
    });
  });

  test('fails when the response has no tag', async () => {
    getJson.mockResolvedValue({ statusCode: 404, result: null });

    await expect(resolveLatestVersion('')).rejects.toThrow('HTTP 404');
  });
});

describe('run', () => {
  test('resolves latest version when no version supplied', async () => {
    mockInputs({ token: 'secret' });
    getJson.mockResolvedValue({ statusCode: 200, result: { tag_name: '2.82.0' } });
    toolCache.find.mockReturnValue('/cache/phrase/2.82.0');

    await run();

    expect(toolCache.find).toHaveBeenCalledWith('phrase', '2.82.0');
    expect(core.addPath).toHaveBeenCalledWith('/cache/phrase/2.82.0');
    expect(core.setFailed).not.toHaveBeenCalled();
  });

  test('uses an explicit version without looking up the latest one', async () => {
    mockInputs({ version: '2.19.0' });
    toolCache.find.mockReturnValue('');
    toolCache.downloadTool.mockResolvedValue('/tmp/download');
    toolCache.cacheFile.mockResolvedValue('/cache/phrase/2.19.0');

    await run();

    expect(httpClient.HttpClient).not.toHaveBeenCalled();
    expect(toolCache.downloadTool).toHaveBeenCalledWith(
      expect.stringContaining('/releases/download/2.19.0/phrase_'),
    );
    expect(core.setOutput).toHaveBeenCalledWith('path', '/cache/phrase/2.19.0');
  });

  test('fails the action when the latest version cannot be resolved', async () => {
    mockInputs({});
    getJson.mockResolvedValue({ statusCode: 404, result: null });

    await run();

    expect(core.setFailed).toHaveBeenCalled();
    expect(toolCache.downloadTool).not.toHaveBeenCalled();
  });
});
