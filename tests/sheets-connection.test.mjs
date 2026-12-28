import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import vm from 'node:vm';
import { JSDOM } from 'jsdom';

const root = new URL('../', import.meta.url);
const html = await readFile(new URL('index.html', root), 'utf8');
const client = await readFile(new URL('webmcp-tools.js', root), 'utf8');
const receiver = await readFile(new URL('tracking/Google-Sheets-Receiver.gs', root), 'utf8');
const headers = ['Started (UTC)', 'Tool', 'Status', 'Duration (ms)', 'Page', 'Browser session', 'Call ID', 'Finished (UTC)', 'Evidence', 'Agent identity', 'Received (UTC)', 'Response kind'];

async function browser(endpoint = '', fetchFailure = false) {
  const dom = new JSDOM(html, { url: 'https://shrutika-ridgetech.github.io/Ridgetech-Mango-WEB/?private=secret', runScripts: 'outside-only' });
  const calls = [], tools = new Map();
  dom.window.console.info = () => {};
  dom.window.fetch = (url, options) => {
    calls.push({ url, options, payload: JSON.parse(options.body) });
    if (fetchFailure) throw new Error('network unavailable');
    return Promise.resolve({ type: 'opaque' });
  };
  dom.window.document.modelContext = { async registerTool(tool) { tools.set(tool.name, tool); } };
  const source = client.replace(/const sheetLoggerEndpoint = "[^"]*";/, `const sheetLoggerEndpoint = ${JSON.stringify(endpoint)};`);
  const module = new vm.SourceTextModule(source, { context: dom.getInternalVMContext() });
  await module.link(() => assert.fail('unexpected dependency'));
  await module.evaluate();
  return { dom, calls, tools };
}

test('unconfigured collection makes no network requests', async () => {
  const site = await browser();
  try { await site.tools.get('read_services').execute({}); assert.equal(site.calls.length, 0); }
  finally { site.dom.window.close(); }
});

test('configured collection sends start and finish without private inputs or outputs', async () => {
  const site = await browser('https://script.google.com/macros/s/TEST_DEPLOYMENT/exec');
  try {
    const output = await site.tools.get('read_services').execute({ privateValue: 'do-not-send' });
    assert.equal(output.services.length, 6);
    assert.equal(site.calls.length, 2);
    const [start, finish] = site.calls.map(x => x.payload);
    assert.equal(start.status, 'running');
    assert.equal(finish.status, 'completed');
    assert.equal(start.id, finish.id);
    assert.equal(start.sessionId, finish.sessionId);
    assert.equal(finish.pageUrl, 'https://shrutika-ridgetech.github.io/Ridgetech-Mango-WEB/');
    assert.equal('input' in finish, false);
    assert.equal('output' in finish, false);
    assert.doesNotMatch(JSON.stringify(site.calls), /do-not-send|private=secret/);
    assert.equal(site.calls[0].options.mode, 'no-cors');
    assert.equal(site.calls[0].options.credentials, 'omit');
  } finally { site.dom.window.close(); }
});

test('network failure and invalid endpoint cannot change a tool result', async () => {
  for (const [endpoint, failure] of [['https://script.google.com/macros/s/TEST/exec', true], ['https://example.com/collect', false]]) {
    const site = await browser(endpoint, failure);
    try { assert.equal((await site.tools.get('read_services').execute({})).services.length, 6); }
    finally { site.dom.window.close(); }
  }
});

function receiverHarness() {
  const rows = [headers], summary = [], state = { released: 0 };
  const activity = {
    getLastRow: () => rows.length,
    getRange(row, col, rowCount = 1, colCount = 1) {
      return {
        getValues: () => rows.slice(row - 1, row - 1 + rowCount).map(r => r.slice(col - 1, col - 1 + colCount)),
        setValues(values) { values.forEach((r, i) => { rows[row - 1 + i] = [...r]; }); },
        createTextFinder(id) {
          return { matchEntireCell() { return this; }, findNext() {
            const index = rows.findIndex((r, i) => i > 0 && r[6] === id);
            return index < 0 ? null : { getRow: () => index + 1 };
          } };
        }
      };
    },
    appendRow: row => rows.push(row)
  };
  const context = vm.createContext({
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: value => ({ value, setMimeType() { return this; } }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => state.released++ }) },
    SpreadsheetApp: {
      openById: id => {
        assert.equal(id, '1rwRZX1vuG60Uudv7xXqrkRlU4ky3rTEndj5RXapNAak');
        return { getSheetByName: name => name === 'Activity' ? activity : { getRange: () => ({ setValue: value => summary.push(value) }) } };
      },
      flush() {}
    }
  });
  vm.runInContext(receiver, context);
  return { rows, state, context, post: payload => JSON.parse(context.doPost({ postData: { contents: JSON.stringify(payload) } }).value) };
}

function report(status = 'running') {
  return { version: 1, id: 'call-12345678', sessionId: 'session-12345678', tool: 'read_services', status,
    startedAt: '2026-12-28T15:00:00.000Z', finishedAt: status === 'running' ? null : '2026-12-28T15:00:00.100Z',
    durationMs: status === 'running' ? null : 100,
    pageUrl: 'https://shrutika-ridgetech.github.io/Ridgetech-Mango-WEB/', responseKind: status === 'running' ? 'none' : 'object' };
}

test('receiver updates one row per call and keeps provider attribution unknown', () => {
  const h = receiverHarness();
  assert.equal(h.post(report()).ok, true);
  assert.equal(h.post(report('completed')).ok, true);
  assert.equal(h.rows.length, 2);
  assert.equal(h.rows[1][2], 'completed');
  assert.equal(h.rows[1][3], 100);
  assert.equal(h.rows[1][9], 'Unknown');
  assert.equal(h.state.released, 2);
});

test('out-of-order and duplicate delivery cannot regress final status or inflate counts', () => {
  const h = receiverHarness();
  assert.equal(h.post(report('completed')).ok, true);
  assert.equal(h.post(report()).duplicate, true);
  assert.equal(h.post(report('completed')).duplicate, true);
  assert.equal(h.rows.length, 2);
  assert.equal(h.rows[1][2], 'completed');
});

test('receiver rejects malformed, oversized and formula-injection fields', () => {
  const h = receiverHarness();
  for (const payload of [
    { ...report(), tool: '=IMPORTXML("https://example.com","//x")' },
    { ...report(), id: '=1+1' },
    { ...report(), pageUrl: 'https://example.com/' },
    { ...report(), startedAt: 'not-a-date' },
    { ...report('completed'), durationMs: -1 },
    { ...report(), status: 'verified-agent' },
    { ...report(), padding: 'x'.repeat(7000) }
  ]) assert.equal(h.post(payload).ok, false);
  assert.equal(h.rows.length, 1);
});

test('health check never exposes spreadsheet rows', () => {
  const h = receiverHarness();
  h.post(report('completed'));
  const response = JSON.parse(h.context.doGet().value);
  assert.equal(response.ready, true);
  assert.doesNotMatch(JSON.stringify(response), /call-12345678|session-12345678|read_services/);
});
