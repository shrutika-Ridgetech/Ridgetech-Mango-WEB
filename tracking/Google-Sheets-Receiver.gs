// Paste this file into the Apps Script project opened from your Google Sheet.
// Deploy as a Web app: Execute as Me; access Anyone (anonymous).
// Keep the spreadsheet itself private. This endpoint does not return its rows.
const TRACKING_SPREADSHEET_ID = '1rwRZX1vuG60Uudv7xXqrkRlU4ky3rTEndj5RXapNAak';
const TRACKING_HEADERS = [
  'Started (UTC)', 'Tool', 'Status', 'Duration (ms)', 'Page',
  'Browser session', 'Call ID', 'Finished (UTC)', 'Evidence',
  'Agent identity', 'Received (UTC)', 'Response kind'
];
const TRACKING_TOOLS = [
  'read_services', 'read_integrations', 'read_industries',
  'get_contact_options', 'get_booking_options', 'book_appointment'
];
const TRACKING_STATUSES = ['running', 'completed', 'tool_error', 'error', 'cancelled'];

function trackingReply_(value) {
  return ContentService.createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}

function trackingIso_(value, optional) {
  if (optional && (value === null || value === undefined)) return '';
  if (typeof value !== 'string' || value.length > 40 || !Number.isFinite(Date.parse(value))) {
    throw new Error('Invalid timestamp');
  }
  return new Date(value).toISOString();
}

function trackingPayload_(event) {
  const body = event && event.postData && event.postData.contents;
  if (typeof body !== 'string' || body.length > 6000) throw new Error('Invalid request');
  const value = JSON.parse(body);
  if (!value || value.version !== 1 || !TRACKING_TOOLS.includes(value.tool) ||
      !TRACKING_STATUSES.includes(value.status)) throw new Error('Invalid event');
  for (const key of ['id', 'sessionId']) {
    if (typeof value[key] !== 'string' || !/^[a-zA-Z0-9._-]{8,120}$/.test(value[key])) {
      throw new Error('Invalid identifier');
    }
  }
  // This validates a reported URL; it does not authenticate the sending agent.
  if (typeof value.pageUrl !== 'string' || value.pageUrl.length > 1000 ||
      !/^https:\/\/shrutika-ridgetech\.github\.io\/Ridgetech-Mango-WEB\/(?:[^?#]*)$/.test(value.pageUrl)) {
    throw new Error('Invalid page');
  }
  const running = value.status === 'running';
  const duration = running ? '' : value.durationMs;
  if (!running && (typeof duration !== 'number' || !Number.isFinite(duration) ||
      duration < 0 || duration > 86400000)) throw new Error('Invalid duration');
  const responseKinds = ['none', 'null', 'object', 'array', 'string', 'number', 'boolean', 'undefined'];
  if (!responseKinds.includes(value.responseKind)) throw new Error('Invalid response kind');
  return {
    id: value.id, sessionId: value.sessionId, tool: value.tool, status: value.status,
    startedAt: trackingIso_(value.startedAt, false),
    finishedAt: running ? '' : trackingIso_(value.finishedAt, false),
    durationMs: duration, pageUrl: value.pageUrl, responseKind: value.responseKind
  };
}

function doGet() {
  // A health check only. Never publish spreadsheet contents through this route.
  return trackingReply_({ service: 'Ridgetech tool activity', ready: true });
}

function doPost(event) {
  let value;
  try {
    value = trackingPayload_(event);
  } catch (_) {
    return trackingReply_({ ok: false, error: 'Invalid tracking event' });
  }
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return trackingReply_({ ok: false, error: 'Busy' });
  try {
    const workbook = SpreadsheetApp.openById(TRACKING_SPREADSHEET_ID);
    const activity = workbook.getSheetByName('Activity');
    if (!activity || JSON.stringify(activity.getRange(1, 1, 1, TRACKING_HEADERS.length).getValues()[0]) !==
        JSON.stringify(TRACKING_HEADERS)) {
      return trackingReply_({ ok: false, error: 'Activity headers need setup' });
    }
    const lastRow = activity.getLastRow();
    const found = lastRow > 1
      ? activity.getRange(2, 7, lastRow - 1, 1).createTextFinder(value.id).matchEntireCell(true).findNext()
      : null;
    if (found) {
      const old = activity.getRange(found.getRow(), 1, 1, TRACKING_HEADERS.length).getValues()[0];
      if (old[5] !== value.sessionId || old[1] !== value.tool) {
        return trackingReply_({ ok: false, error: 'Conflicting call ID' });
      }
      // Network requests can arrive out of order. Never replace a terminal state
      // with a late running report, or duplicate an already-finished call.
      if (old[2] !== 'running') return trackingReply_({ ok: true, duplicate: true });
    } else if (lastRow >= 10001) {
      // Small prototype cap, not authentication or a complete abuse defense.
      return trackingReply_({ ok: false, error: 'Prototype row limit reached' });
    }
    const row = [
      value.startedAt, value.tool, value.status, value.durationMs, value.pageUrl,
      value.sessionId, value.id, value.finishedAt, 'Client-reported tool callback',
      'Unknown', new Date().toISOString(), value.responseKind
    ];
    // All text fields are either fixed labels or constrained above. No raw
    // arguments, outputs, error messages, or arbitrary formulas are written.
    if (found) activity.getRange(found.getRow(), 1, 1, row.length).setValues([row]);
    else activity.appendRow(row);
    const summary = workbook.getSheetByName('Summary');
    if (summary) summary.getRange('B2').setValue('RECEIVING — client-reported tool activity; best effort');
    SpreadsheetApp.flush();
    return trackingReply_({ ok: true });
  } catch (_) {
    return trackingReply_({ ok: false, error: 'Could not save tracking event' });
  } finally {
    lock.releaseLock();
  }
}
