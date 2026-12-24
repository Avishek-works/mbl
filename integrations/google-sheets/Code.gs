/**
 * MBL website forms → Google Sheets.
 *
 * Paste this file into the sheet's Apps Script editor (Extensions → Apps Script).
 * Setup steps: README.md, "Google Sheets setup".
 *
 * - Each form writes to its own tab. Missing tabs and columns are created.
 * - Values are matched to columns by header text, so columns may be reordered
 *   and extra ones added. Do not rename the tabs or the headers listed below.
 * - After changing this code: Deploy → Manage deployments → Edit → New version.
 *   That keeps the same URL.
 *
 * @OnlyCurrentDoc
 */

var TIME_ZONE = 'Asia/Kolkata';

/** formId → tab name and form columns as [header, field name in src/lib/forms/definitions.ts]. */
var TABS = {
  'ind-claim': {
    name: 'INDmoney',
    fields: [
      ['Full name', 'fullName'],
      ['Mobile', 'mobile'],
      ['Registered mobile', 'registeredMobile'],
      ['Account ID', 'accountId'],
      ['Consent', 'consent'],
    ],
  },
  'upstox-claim': {
    name: 'Upstox',
    fields: [
      ['Full name', 'fullName'],
      ['Mobile', 'mobile'],
      ['Registered mobile', 'registeredMobile'],
      ['Account ID', 'accountId'],
      ['Consent', 'consent'],
    ],
  },
  'shark-claim': {
    name: 'Shark Exchange',
    fields: [
      ['Full name', 'fullName'],
      ['Mobile', 'mobile'],
      ['Email', 'email'],
      ['Account ID', 'accountId'],
      ['Transaction ref', 'txRef'],
      ['First trade done', 'firstTrade'],
      ['Consent', 'consent'],
    ],
  },
  contact: {
    name: 'Contact',
    fields: [
      ['Full name', 'name'],
      ['Email', 'email'],
      ['Mobile', 'mobile'],
      ['Topic', 'topic'],
      ['Message', 'message'],
      ['Consent', 'consent'],
    ],
  },
};

/** Run once from the editor to grant access and create the tabs. */
function setup() {
  Object.keys(TABS).forEach(function (formId) {
    openTab(TABS[formId]);
  });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    var body = JSON.parse(e.postData.contents);
    var secret = PropertiesService.getScriptProperties().getProperty('WEBHOOK_SECRET');
    if (!secret || body.secret !== secret) return reply({ ok: false, error: 'unauthorized' });

    var tab = Object.prototype.hasOwnProperty.call(TABS, body.formId) ? TABS[body.formId] : null;
    if (!tab) return reply({ ok: false, error: 'unknown_form' });

    // One write at a time, so simultaneous submissions cannot share a row.
    if (!lock.tryLock(10000)) return reply({ ok: false, error: 'busy' });

    var opened = openTab(tab);
    var saved = findReference(opened, body.submissionId);
    if (saved) return reply({ ok: true, reference: saved, duplicate: true });

    var record = {
      Reference: body.reference,
      'Submitted (IST)': Utilities.formatDate(new Date(body.submittedAt), TIME_ZONE, 'yyyy-MM-dd HH:mm:ss'),
      Page: body.page,
      'Submission ID': body.submissionId,
    };
    tab.fields.forEach(function (f) {
      record[f[0]] = body.values[f[1]];
    });

    var row = opened.sheet.getLastRow() + 1;
    Object.keys(record).forEach(function (header) {
      var text = toText(record[header]);
      if (text) opened.sheet.getRange(row, opened.columns[header]).setValue(text);
    });
    SpreadsheetApp.flush();
    return reply({ ok: true, reference: body.reference });
  } catch (err) {
    console.error(err);
    return reply({ ok: false, error: 'script_error' });
  } finally {
    lock.releaseLock();
  }
}

/** Returns the tab's sheet and a header → column number map, creating whatever is missing. */
function openTab(tab) {
  var book = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = book.getSheetByName(tab.name) || book.insertSheet(tab.name);
  var lastColumn = sheet.getLastColumn();
  var headers = lastColumn ? sheet.getRange(1, 1, 1, lastColumn).getValues()[0] : [];
  var wanted = ['Reference', 'Submitted (IST)']
    .concat(tab.fields.map(function (f) { return f[0]; }))
    .concat(['Status', 'Notes', 'Page', 'Submission ID']);

  var missing = wanted.filter(function (h) { return headers.indexOf(h) === -1; });
  if (missing.length) {
    var spare = sheet.getMaxColumns() - headers.length;
    if (spare < missing.length) sheet.insertColumnsAfter(sheet.getMaxColumns(), missing.length - spare);
    sheet.getRange(1, headers.length + 1, 1, missing.length).setValues([missing]).setFontWeight('bold');
    sheet.setFrozenRows(1);
    headers = headers.concat(missing);
  }

  var columns = {};
  wanted.forEach(function (h) { columns[h] = headers.indexOf(h) + 1; });
  return { sheet: sheet, columns: columns };
}

/** Reference of an already saved submission (a retry after a slow reply), or null. */
function findReference(opened, submissionId) {
  var rows = opened.sheet.getLastRow() - 1;
  if (!submissionId || rows < 1) return null;
  var hit = opened.sheet
    .getRange(2, opened.columns['Submission ID'], rows, 1)
    .createTextFinder(submissionId)
    .matchEntireCell(true)
    .findNext();
  return hit ? String(opened.sheet.getRange(hit.getRow(), opened.columns.Reference).getValue()) : null;
}

/** The leading apostrophe makes Sheets store plain text: visitors cannot inject formulas and IDs keep leading zeros. */
function toText(value) {
  if (value === true) return 'Yes';
  if (value === false) return 'No';
  return value === null || value === undefined || value === '' ? '' : "'" + value;
}

function reply(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}
