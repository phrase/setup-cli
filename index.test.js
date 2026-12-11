jest.mock('@actions/core');
jest.mock('@actions/tool-cache');
jest.mock('@actions/http-client');
jest.mock('node:child_process');

const core = require('@actions/core');
const toolCache = require('@actions/tool-cache');
const httpClient = require('@actions/http-client');
const { resolveLatestVersion, run } = require('./setup');

let head;

beforeEach(() => {
  jest.resetAllMocks();
  head = jest.fn();
  httpClient.HttpClient.mockImplementation(() => ({ head }));
});

function mockRedirect(statusCode, location) {
  head.mockResolvedValue({
    message: { statusCode, headers: location ? { location } : {} },
    readBody: jest.fn().mockResolvedValue(''),
  });
}

const LATEST_TAG_URL = 'https://github.com/phrase/phrase-cli/releases/tag/2.82.0';

function mockInputs(inputs) {
  core.getInput.mockImplementation((name) => inputs[name] || '');
}

describe('resolveLatestVersion', () => {
  test('reads the tag from the releases/latest redirect', async () => {
    mockRedirect(302, LATEST_TAG_URL);

    await expect(resolveLatestVersion()).resolves.toBe('2.82.0');
    expect(httpClient.HttpClient).toHaveBeenCalledWith(
      'phrase-setup-cli', [], { allowRedirects: false },
    );
    expect(head).toHaveBeenCalledWith('https://github.com/phrase/phrase-cli/releases/latest');
  });

  test('fails when there is no redirect to a tag', async () => {
    mockRedirect(404);

    await expect(resolveLatestVersion()).rejects.toThrow('HTTP 404');
  });

  test('fails when the redirect does not point at a release tag', async () => {
    mockRedirect(302, 'https://github.com/phrase/phrase-cli/releases');

    await expect(resolveLatestVersion()).rejects.toThrow('Unable to determine');
  });
});

describe('run', () => {
  test('resolves latest version when no version supplied', async () => {
    mockInputs({});
    mockRedirect(302, LATEST_TAG_URL);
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
    mockRedirect(404);

    await run();

    expect(core.setFailed).toHaveBeenCalled();
    expect(toolCache.downloadTool).not.toHaveBeenCalled();
  });
});
