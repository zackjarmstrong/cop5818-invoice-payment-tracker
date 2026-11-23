const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'invoice-tracker-test-'));
const filename = path.join(directory, 'test.db');
const previousFilename = process.env.DB_FILE;
process.env.DB_FILE = filename;
let db;
let checks = 0;

function check(name, run) {
  run();
  checks += 1;
  console.log(`PASS: ${name}`);
}

function openDatabase() {
  delete require.cache[require.resolve('./db')];
  return require('./db');
}

// Test/setup validation only. The future API must perform equivalent checks.
function isCalendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) {
    return false;
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

const invoice = {
  customer_name: 'Fictional Customer',
  invoice_number: 'TEST-001',
  invoice_date: '2026-11-01',
  due_date: '2026-11-30',
  amount_cents: 60000
};
const payment = { invoice_id: 1, payment_date: '2026-11-02', amount_cents: 20000 };

function insertInvoice(values = {}) {
  return db.prepare(`INSERT INTO invoices
    (customer_name, invoice_number, invoice_date, due_date, amount_cents)
    VALUES (@customer_name, @invoice_number, @invoice_date, @due_date, @amount_cents)`)
    .run({ ...invoice, ...values });
}

function insertPayment(values = {}) {
  return db.prepare(`INSERT INTO payments (invoice_id, payment_date, amount_cents)
    VALUES (@invoice_id, @payment_date, @amount_cents)`)
    .run({ ...payment, ...values });
}

function rejects(run, code) {
  assert.throws(run, (error) => error.code === code);
}

try {
  db = openDatabase();
  check('A: schema initializes with exactly two tables and foreign keys enabled', () => {
    assert.deepEqual(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all(),
      [{ name: 'invoices' }, { name: 'payments' }]);
    assert.equal(db.pragma('foreign_keys', { simple: true }), 1);
    assert.equal(db.prepare('SELECT count(*) AS count FROM invoices').get().count, 0);
    assert.equal(db.prepare('SELECT count(*) AS count FROM payments').get().count, 0);
  });

  check('Calendar validation accepts real ISO dates and rejects invalid dates', () => {
    for (const value of [invoice.invoice_date, invoice.due_date, payment.payment_date, '2024-02-29']) {
      assert.equal(isCalendarDate(value), true, value);
    }
    for (const value of ['2026-02-30', '2026-02-29', '2026-13-01', '2026-04-31', '2026-00-01',
      '2026-01-00', '2026-1-01', '11/01/2026', '', null, '0000-01-01']) {
      assert.equal(isCalendarDate(value), false, String(value));
    }
  });

  check('C: valid invoice and related payment insert', () => {
    assert.equal(Number(insertInvoice().lastInsertRowid), 1);
    assert.equal(Number(insertPayment().lastInsertRowid), 1);
  });

  check('D: duplicate invoice number rejected', () => {
    rejects(() => insertInvoice(), 'SQLITE_CONSTRAINT_UNIQUE');
  });

  check('E: zero and negative amounts rejected for both tables', () => {
    for (const amount_cents of [0, -1]) {
      rejects(() => insertInvoice({ invoice_number: 'INVALID', amount_cents }), 'SQLITE_CONSTRAINT_CHECK');
      rejects(() => insertPayment({ amount_cents }), 'SQLITE_CONSTRAINT_CHECK');
    }
  });

  check('F: all required fields reject NULL and omitted values', () => {
    for (const field of Object.keys(invoice)) {
      rejects(() => insertInvoice({ invoice_number: 'INVALID', [field]: null }), 'SQLITE_CONSTRAINT_NOTNULL');
      const remaining = Object.keys(invoice).filter((key) => key !== field);
      rejects(() => db.prepare(`INSERT INTO invoices (${remaining.join(', ')})
        VALUES (${remaining.map((key) => `@${key}`).join(', ')})`)
        .run({ ...invoice, invoice_number: 'INVALID' }), 'SQLITE_CONSTRAINT_NOTNULL');
    }
    for (const field of Object.keys(payment)) {
      rejects(() => insertPayment({ [field]: null }), 'SQLITE_CONSTRAINT_NOTNULL');
      const remaining = Object.keys(payment).filter((key) => key !== field);
      rejects(() => db.prepare(`INSERT INTO payments (${remaining.join(', ')})
        VALUES (${remaining.map((key) => `@${key}`).join(', ')})`)
        .run(payment), 'SQLITE_CONSTRAINT_NOTNULL');
    }
  });

  check('F: blank customer names and invoice numbers rejected', () => {
    for (const value of ['', '   ', '\t\r\n ']) {
      rejects(() => insertInvoice({ invoice_number: 'INVALID', customer_name: value }), 'SQLITE_CONSTRAINT_CHECK');
      rejects(() => insertInvoice({ invoice_number: value }), 'SQLITE_CONSTRAINT_CHECK');
    }
  });

  check('G: nonexistent invoice reference rejected', () => {
    rejects(() => insertPayment({ invoice_id: 999 }), 'SQLITE_CONSTRAINT_FOREIGNKEY');
  });

  check('Deleting an invoice with a payment is rejected and both records remain unchanged', () => {
    const beforeInvoice = db.prepare('SELECT * FROM invoices WHERE id = 1').get();
    const beforePayment = db.prepare('SELECT * FROM payments WHERE id = 1').get();
    assert.ok(beforeInvoice);
    assert.ok(beforePayment);
    assert.equal(beforePayment.invoice_id, beforeInvoice.id);
    rejects(() => db.prepare('DELETE FROM invoices WHERE id = ?').run(beforeInvoice.id),
      'SQLITE_CONSTRAINT_FOREIGNKEY');
    assert.deepEqual(db.prepare('SELECT * FROM invoices WHERE id = 1').get(), beforeInvoice);
    assert.deepEqual(db.prepare('SELECT * FROM payments WHERE id = 1').get(), beforePayment);
  });

  check('I: fractional and nonnumeric monetary values rejected for both tables', () => {
    for (const amount_cents of [1.5, '1.5', 'invalid']) {
      rejects(() => insertInvoice({ invoice_number: 'INVALID', amount_cents }), 'SQLITE_CONSTRAINT_CHECK');
      rejects(() => insertPayment({ amount_cents }), 'SQLITE_CONSTRAINT_CHECK');
    }
  });

  check('SQL date checks reject incorrect formatting in all date columns', () => {
    for (const value of ['', '11/01/2026', '2026-1-01', '2026-11-01extra']) {
      rejects(() => insertInvoice({ invoice_number: 'INVALID', invoice_date: value }), 'SQLITE_CONSTRAINT_CHECK');
      rejects(() => insertInvoice({ invoice_number: 'INVALID', due_date: value }), 'SQLITE_CONSTRAINT_CHECK');
      rejects(() => insertPayment({ payment_date: value }), 'SQLITE_CONSTRAINT_CHECK');
    }
  });

  check('Documented gap: SQL format checks allow impossible calendar dates', () => {
    const result = insertInvoice({ invoice_number: 'DATE-GAP', invoice_date: '2026-02-30', due_date: '2026-13-01' });
    const resultPayment = insertPayment({ invoice_id: Number(result.lastInsertRowid), payment_date: '2026-04-31' });
    db.prepare('DELETE FROM payments WHERE id = ?').run(resultPayment.lastInsertRowid);
    db.prepare('DELETE FROM invoices WHERE id = ?').run(result.lastInsertRowid);
  });

  const savedInvoice = db.prepare('SELECT * FROM invoices WHERE id = 1').get();
  const savedPayment = db.prepare('SELECT * FROM payments WHERE id = 1').get();
  check('B: repeated schema initialization preserves existing data', () => {
    db.exec(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
    assert.deepEqual(db.prepare('SELECT * FROM invoices').all(), [savedInvoice]);
    assert.deepEqual(db.prepare('SELECT * FROM payments').all(), [savedPayment]);
  });

  check('H: records persist after closing, reopening, and initializing again', () => {
    db.close();
    db = openDatabase();
    assert.deepEqual(db.prepare('SELECT * FROM invoices').all(), [savedInvoice]);
    assert.deepEqual(db.prepare('SELECT * FROM payments').all(), [savedPayment]);
    assert.equal(db.pragma('foreign_keys', { simple: true }), 1);
    rejects(() => insertPayment({ invoice_id: 999 }), 'SQLITE_CONSTRAINT_FOREIGNKEY');
  });

  console.log(`All ${checks} database checks passed on ${process.version}.`);
} finally {
  if (db && db.open) db.close();
  if (previousFilename === undefined) delete process.env.DB_FILE;
  else process.env.DB_FILE = previousFilename;
  if (fs.existsSync(filename)) fs.unlinkSync(filename);
  fs.rmdirSync(directory);
}
