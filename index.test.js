const process = require('process');
const cp = require('child_process');
const path = require('path');
const os = require('os');
const fs = require('fs');

test('resolves latest version when no version supplied', () => {
  const ip = path.join(__dirname, 'index.js');
  const out = cp
    .execSync(`node ${ip}`, { env: { ...process.env, RUNNER_TEMP: os.tmpdir(), RUNNER_TOOL_CACHE: fs.mkdtempSync(path.join(os.tmpdir(), 'tc-')) } })
    .toString();
  expect(out).toEqual(expect.stringContaining('Resolved latest Phrase CLI version'));
}, 120000);
