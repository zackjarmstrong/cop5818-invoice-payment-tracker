const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('node:child_process');

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'invoice-api-test-'));
const filename = path.join(directory, 'test.db');
const previousFilename = process.env.DB_FILE;
process.env.DB_FILE = filename;

(async function () {
  let server;
  let db;
  let checks = 0;
  async function check(name, run) {
    await run();
    checks += 1;
    console.log(`PASS: ${name}`);
  }

  try {
    const app = require('./server');
    db = require('./db');
    server = app.listen(0, '127.0.0.1');
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const base = `http://127.0.0.1:${server.address().port}`;

    async function call(route, method = 'GET', body) {
      const response = await fetch(base + route, {
        method,
        headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body)
      });
      return { status: response.status, data: await response.json(), headers: response.headers };
    }

    const input = {
      customer_name: ' Fictional Customer ',
      invoice_number: ' TEST-001 ',
      invoice_date: '2026-11-01',
      due_date: '2026-11-30',
      amount_cents: 60000
    };
    const expected = {
      id: 1,
      customer_name: 'Fictional Customer',
      invoice_number: 'TEST-001',
      invoice_date: input.invoice_date,
      due_date: input.due_date,
      amount_cents: 60000
    };
    const storedExpected = { ...expected };
    Object.assign(expected, { total_paid_cents: 0, balance_cents: 60000, status: 'unpaid' });

    async function rejectsInvoice(body, status = 400) {
      const before = db.prepare('SELECT * FROM invoices ORDER BY id').all();
      const result = await call('/api/invoices', 'POST', body);
      assert.equal(result.status, status, JSON.stringify(body));
      assert.equal(typeof result.data.error, 'string');
      assert.ok(result.data.error.length > 0);
      assert.deepEqual(db.prepare('SELECT * FROM invoices ORDER BY id').all(), before);
    }

    await check('A: empty invoice list returns HTTP 200 and []', async () => {
      const result = await call('/api/invoices');
      assert.equal(result.status, 200);
      assert.deepEqual(result.data, []);
    });

    await check('B: create returns HTTP 201, Location, trimmed fields, and exact SQLite cents', async () => {
      const result = await call('/api/invoices', 'POST', { ...input, id: 999, ignored: true });
      assert.equal(result.status, 201);
      assert.equal(result.headers.get('location'), '/api/invoices/1');
      assert.deepEqual(result.data, expected);
      assert.deepEqual(db.prepare('SELECT * FROM invoices WHERE id = 1').get(), storedExpected);
      assert.equal(db.prepare('SELECT typeof(amount_cents) AS type FROM invoices WHERE id = 1').get().type, 'integer');
    });

    await check('C: list returns the saved invoice', async () => {
      const result = await call('/api/invoices');
      assert.equal(result.status, 200);
      assert.deepEqual(result.data, [expected]);
    });

    await check('D: get by ID returns the correct invoice', async () => {
      const result = await call('/api/invoices/1');
      assert.equal(result.status, 200);
      assert.deepEqual(result.data, { ...expected, payments: [] });
    });

    await check('E: nonexistent invoice returns HTTP 404 and JSON error', async () => {
      const result = await call('/api/invoices/999');
      assert.equal(result.status, 404);
      assert.equal(result.data.error, 'Invoice not found.');
    });

    await check('F: duplicate invoice numbers including trimmed duplicates return HTTP 409 without mutation', async () => {
      await rejectsInvoice({ ...input, invoice_number: 'TEST-001' }, 409);
      await rejectsInvoice({ ...input, invoice_number: '  TEST-001  ' }, 409);
    });

    await check('G: every missing or null required field and blank text fields return HTTP 400 without mutation', async () => {
      for (const field of Object.keys(input)) {
        const missing = { ...input, invoice_number: 'INVALID' };
        delete missing[field];
        await rejectsInvoice(missing);
        await rejectsInvoice({ ...input, invoice_number: 'INVALID', [field]: null });
      }
      for (const field of ['customer_name', 'invoice_number']) {
        for (const value of ['', '   ', '\t\r\n', '\u00a0']) {
          await rejectsInvoice({ ...input, invoice_number: 'INVALID', [field]: value });
        }
      }
    });

    await check('Invalid request bodies and field types return HTTP 400 without mutation', async () => {
      for (const body of [null, [], 'invoice', 123, true]) await rejectsInvoice(body);
      for (const field of ['customer_name', 'invoice_number', 'invoice_date', 'due_date']) {
        for (const value of [123, true, [], {}]) {
          await rejectsInvoice({ ...input, invoice_number: 'INVALID', [field]: value });
        }
      }
    });

    await check('H: malformed dates, impossible dates, non-leap dates, and reversed ordering return HTTP 400', async () => {
      for (const field of ['invoice_date', 'due_date']) {
        for (const value of ['2026-02-30', '2026-02-29', '2026-04-31', '2026-13-01', '2026-00-01',
          '2026-01-00', '2026-1-01', '11/01/2026', '2026-11-01T00:00:00Z', '0000-01-01', '']) {
          await rejectsInvoice({ ...input, invoice_number: 'INVALID', [field]: value });
        }
      }
      await rejectsInvoice({ ...input, invoice_number: 'INVALID', due_date: '2026-10-31' });
    });

    await check('I: zero, negative, malformed, fractional-cent, and unsafe amounts return HTTP 400', async () => {
      for (const amount_cents of [0, -1, 0.1, 1.5, 60000.01, Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER + 1,
        1e100, '60000', '600.00', '$600.00', '1e2', '', true, [], {}, null]) {
        await rejectsInvoice({ ...input, invoice_number: 'INVALID', amount_cents });
      }
      const dollarsOnly = { ...input, invoice_number: 'INVALID', amount: 600 };
      delete dollarsOnly.amount_cents;
      await rejectsInvoice(dollarsOnly);
    });

    await check('Invalid, fractional, negative, and unsafe invoice IDs return HTTP 400', async () => {
      for (const id of ['0', '-1', '1.5', 'abc', '1x', '9007199254740992']) {
        const result = await call(`/api/invoices/${id}`);
        assert.equal(result.status, 400, id);
        assert.equal(typeof result.data.error, 'string');
      }
    });

    await check('JSON syntax, media type, and body size return HTTP 400, 415, and 413 without mutation', async () => {
      const before = db.prepare('SELECT * FROM invoices ORDER BY id').all();
      for (const [body, contentType, status] of [
        ['{broken', 'application/json', 400],
        [JSON.stringify(input), 'text/plain', 415],
        [JSON.stringify({ ...input, customer_name: 'x'.repeat(11000) }), 'application/json', 413]
      ]) {
        const response = await fetch(base + '/api/invoices', {
          method: 'POST', headers: { 'Content-Type': contentType }, body
        });
        assert.equal(response.status, status);
        assert.equal(typeof (await response.json()).error, 'string');
      }
      assert.deepEqual(db.prepare('SELECT * FROM invoices ORDER BY id').all(), before);
    });

    await check('Leap dates, equal dates, one cent, and the 99999999999-cent maximum are accepted exactly', async () => {
      for (const [invoice_number, amount_cents] of [['ONE-CENT', 1], ['MAX-CENTS', 99999999999]]) {
        const result = await call('/api/invoices', 'POST', {
          ...input, invoice_number, invoice_date: '2024-02-29', due_date: '2024-02-29', amount_cents
        });
        assert.equal(result.status, 201);
        assert.equal(result.data.amount_cents, amount_cents);
        assert.equal(db.prepare('SELECT amount_cents FROM invoices WHERE id = ?').get(result.data.id).amount_cents, amount_cents);
      }
    });

    await check('One cent above the maximum returns HTTP 400 without creating or changing a record', async () => {
      const before = db.prepare('SELECT * FROM invoices ORDER BY id').all();
      const result = await call('/api/invoices', 'POST', {
        ...input, invoice_number: 'OVER-MAX', amount_cents: 100000000000
      });
      assert.equal(result.status, 400);
      assert.equal(result.data.error,
        'amount_cents must be an integer from 1 to 99999999999 U.S. cents ($999,999,999.99 maximum).');
      assert.deepEqual(db.prepare('SELECT * FROM invoices ORDER BY id').all(), before);
    });

    await check('Parameterized SQL treats injection-like customer and invoice text as data', async () => {
      const value = "Robert'); DROP TABLE invoices;--";
      const result = await call('/api/invoices', 'POST', { ...input, customer_name: value, invoice_number: value });
      assert.equal(result.status, 201);
      assert.equal(result.data.customer_name, value);
      assert.equal(result.data.invoice_number, value);
      assert.equal(db.prepare('SELECT count(*) AS count FROM invoices').get().count, 4);
    });

    await check('J: a separate Node process reopens the database and sees exactly the saved records', async () => {
      const before = db.prepare('SELECT * FROM invoices ORDER BY id').all();
      const output = execFileSync(process.execPath, ['-e',
        "const db = require('./db'); console.log(JSON.stringify(db.prepare('SELECT * FROM invoices ORDER BY id').all())); db.close();"
      ], { cwd: __dirname, env: process.env, encoding: 'utf8' });
      assert.deepEqual(JSON.parse(output), before);
      assert.equal(db.prepare('SELECT count(*) AS count FROM payments').get().count, 0);
    });

    await check('Existing homepage and stylesheet still return HTTP 200', async () => {
      const homepage = await fetch(base + '/');
      assert.equal(homepage.status, 200);
      assert.ok((await homepage.text()).includes('<h1>Invoice Payment Tracker</h1>'));
      const stylesheet = await fetch(base + '/style.css');
      assert.equal(stylesheet.status, 200);
      assert.ok((await stylesheet.text()).includes('font-family: Arial, sans-serif'));
    });

    async function rejectsPayment(body, id = '1', status = 400) {
      const beforeInvoices = db.prepare('SELECT * FROM invoices ORDER BY id').all();
      const beforePayments = db.prepare('SELECT * FROM payments ORDER BY id').all();
      const beforeDetails = (await call('/api/invoices/1')).data;
      const result = await call(`/api/invoices/${id}/payments`, 'POST', body);
      assert.equal(result.status, status, JSON.stringify({ id, body }));
      assert.equal(typeof result.data.error, 'string');
      assert.ok(result.data.error.length > 0);
      assert.deepEqual(db.prepare('SELECT * FROM invoices ORDER BY id').all(), beforeInvoices);
      assert.deepEqual(db.prepare('SELECT * FROM payments ORDER BY id').all(), beforePayments);
      assert.deepEqual((await call('/api/invoices/1')).data, beforeDetails);
    }

    async function assertBalance(total_paid_cents, balance_cents, status) {
      const detail = await call('/api/invoices/1');
      assert.equal(detail.status, 200);
      const wanted = { total_paid_cents, balance_cents, status };
      for (const [key, value] of Object.entries(wanted)) assert.equal(detail.data[key], value, key);
      const list = await call('/api/invoices');
      for (const [key, value] of Object.entries(wanted)) assert.equal(list.data.find((row) => row.id === 1)[key], value, key);
      assert.deepEqual(db.prepare('SELECT * FROM invoices WHERE id = 1').get(), storedExpected);
      assert.equal(db.prepare('SELECT COALESCE(SUM(amount_cents), 0) AS total FROM payments WHERE invoice_id = 1').get().total,
        total_paid_cents);
      return detail.data;
    }

    await check('Payment A: an unpaid invoice has zero paid, full balance, and empty history', async () => {
      const detail = await assertBalance(0, 60000, 'unpaid');
      assert.deepEqual(detail.payments, []);
    });

    const firstPayment = { id: 1, invoice_id: 1, payment_date: '2026-11-03', amount_cents: 20000 };
    await check('Payment B: a 20000-cent partial payment leaves 40000 cents and partially paid status', async () => {
      const result = await call('/api/invoices/1/payments', 'POST', {
        payment_date: firstPayment.payment_date, amount_cents: 20000, id: 999, invoice_id: 999
      });
      assert.equal(result.status, 201);
      assert.equal(result.headers.get('location'), '/api/invoices/1');
      assert.deepEqual(result.data, firstPayment);
      assert.deepEqual(db.prepare('SELECT * FROM payments WHERE id = 1').get(), firstPayment);
      await assertBalance(20000, 40000, 'partially paid');
    });

    await check('Payment E: overpayments including one cent over leave invoices, payments, and balances unchanged', async () => {
      for (const amount_cents of [40001, 60000, 99999999999]) {
        await rejectsPayment({ payment_date: '2026-11-04', amount_cents });
      }
    });

    await check('Payment F: invalid, missing, fractional, malformed, and unsafe amounts leave stored data unchanged', async () => {
      for (const amount_cents of [0, -1, 0.1, 1.5, 20000.01, '20000', '$200.00', '1e2', '', true, [], {}, null,
        Number.MAX_SAFE_INTEGER + 1, 1e100]) {
        await rejectsPayment({ payment_date: '2026-11-04', amount_cents });
      }
      await rejectsPayment({ payment_date: '2026-11-04' });
      for (const body of [null, [], 'payment', 123, true, {}]) await rejectsPayment(body);
    });

    await check('Payment G: invalid or missing dates and dates before the invoice are rejected', async () => {
      for (const payment_date of ['2026-02-30', '2026-02-29', '2026-04-31', '2026-13-01', '2026-00-01',
        '2026-01-00', '2026-1-01', '11/04/2026', '2026-11-04T00:00:00Z', '0000-01-01', '', null, 123, true, [], {}, '2026-10-31']) {
        await rejectsPayment({ payment_date, amount_cents: 100 });
      }
      await rejectsPayment({ amount_cents: 100 });
    });

    await check('Payment G: missing invoices return 404 and invalid or unsafe IDs return 400', async () => {
      const body = { payment_date: '2026-11-04', amount_cents: 100 };
      await rejectsPayment(body, '999', 404);
      for (const id of ['0', '-1', '1.5', 'abc', '1x', '9007199254740992']) await rejectsPayment(body, id);
    });

    await check('Payment malformed JSON, wrong media type, and oversized JSON are rejected without writes', async () => {
      const beforeInvoices = db.prepare('SELECT * FROM invoices ORDER BY id').all();
      const beforePayments = db.prepare('SELECT * FROM payments ORDER BY id').all();
      for (const [body, contentType, status] of [
        ['{broken', 'application/json', 400],
        ['{"payment_date":"2026-11-04","amount_cents":100}', 'text/plain', 415],
        [JSON.stringify({ payment_date: '2026-11-04', amount_cents: 100, extra: 'x'.repeat(11000) }), 'application/json', 413]
      ]) {
        const response = await fetch(base + '/api/invoices/1/payments', {
          method: 'POST', headers: { 'Content-Type': contentType }, body
        });
        assert.equal(response.status, status);
        assert.equal(typeof (await response.json()).error, 'string');
      }
      assert.deepEqual(db.prepare('SELECT * FROM invoices ORDER BY id').all(), beforeInvoices);
      assert.deepEqual(db.prepare('SELECT * FROM payments ORDER BY id').all(), beforePayments);
    });

    const secondPayment = { id: 2, invoice_id: 1, payment_date: '2026-11-02', amount_cents: 15000 };
    await check('Payment C: another 15000 cents accumulates to 35000 paid and 25000 outstanding', async () => {
      const result = await call('/api/invoices/1/payments', 'POST', {
        payment_date: secondPayment.payment_date, amount_cents: secondPayment.amount_cents
      });
      assert.equal(result.status, 201);
      assert.deepEqual(result.data, secondPayment);
      await assertBalance(35000, 25000, 'partially paid');
    });

    const finalPayment = { id: 3, invoice_id: 1, payment_date: '2026-12-01', amount_cents: 25000 };
    await check('Payment D: an exact 25000-cent final payment after the due date leaves a paid invoice and zero balance', async () => {
      const result = await call('/api/invoices/1/payments', 'POST', {
        payment_date: finalPayment.payment_date, amount_cents: finalPayment.amount_cents
      });
      assert.equal(result.status, 201);
      assert.deepEqual(result.data, finalPayment);
      await assertBalance(60000, 0, 'paid');
      await rejectsPayment({ payment_date: '2026-12-02', amount_cents: 1 });
    });

    await check('Payment H: history contains exact dates and cents sorted by payment date then ID', async () => {
      const detail = await call('/api/invoices/1');
      assert.deepEqual(detail.data.payments, [secondPayment, firstPayment, finalPayment]);
      assert.deepEqual(db.prepare('SELECT * FROM payments WHERE invoice_id = 1 ORDER BY payment_date, id').all(),
        detail.data.payments);
      assert.equal(Object.hasOwn((await call('/api/invoices')).data[0], 'payments'), false);
    });

    await check('Payment dates equal to the invoice date and one-cent payments are allowed', async () => {
      const result = await call('/api/invoices/2/payments', 'POST', { payment_date: '2024-02-29', amount_cents: 1 });
      assert.equal(result.status, 201);
      const detail = await call('/api/invoices/2');
      assert.equal(detail.data.balance_cents, 0);
      assert.equal(detail.data.total_paid_cents, 1);
      assert.equal(detail.data.status, 'paid');
    });

    await check('Payments on the maximum invoice accumulate exactly to 99999999999 cents', async () => {
      for (const amount_cents of [1, 99999999998]) {
        const result = await call('/api/invoices/3/payments', 'POST', { payment_date: '2024-02-29', amount_cents });
        assert.equal(result.status, 201);
      }
      const detail = (await call('/api/invoices/3')).data;
      assert.equal(detail.total_paid_cents, 99999999999);
      assert.equal(detail.balance_cents, 0);
      assert.equal(detail.status, 'paid');
      await rejectsPayment({ payment_date: '2024-02-29', amount_cents: 1 }, '3');
    });

    await check('Two competing exact-balance requests create only one payment', async () => {
      const created = await call('/api/invoices', 'POST', { ...input, invoice_number: 'COMPETING', amount_cents: 100 });
      assert.equal(created.status, 201);
      const id = created.data.id;
      const body = { payment_date: '2026-11-01', amount_cents: 100 };
      const results = await Promise.all([
        call(`/api/invoices/${id}/payments`, 'POST', body),
        call(`/api/invoices/${id}/payments`, 'POST', body)
      ]);
      assert.deepEqual(results.map((result) => result.status).sort(), [201, 400]);
      assert.equal(db.prepare('SELECT count(*) AS count FROM payments WHERE invoice_id = ?').get(id).count, 1);
      assert.equal((await call(`/api/invoices/${id}`)).data.balance_cents, 0);
    });

    await check('Payment I: reopening the file in another process preserves payment rows, history, and calculated balances', async () => {
      const beforeInvoices = (await call('/api/invoices')).data;
      const beforeDetail = (await call('/api/invoices/1')).data;
      const beforePayments = db.prepare('SELECT * FROM payments ORDER BY id').all();
      const output = execFileSync(process.execPath, ['-e', `
        const app = require('./server');
        const db = require('./db');
        const server = app.listen(0, '127.0.0.1', async () => {
          try {
            const base = 'http://127.0.0.1:' + server.address().port;
            const invoices = await (await fetch(base + '/api/invoices')).json();
            const detail = await (await fetch(base + '/api/invoices/1')).json();
            const payments = db.prepare('SELECT * FROM payments ORDER BY id').all();
            console.log(JSON.stringify({ invoices, detail, payments }));
          } catch (error) { console.error(error); process.exitCode = 1; }
          finally { server.close(() => db.close()); }
        });
      `], { cwd: __dirname, env: process.env, encoding: 'utf8' });
      assert.deepEqual(JSON.parse(output), { invoices: beforeInvoices, detail: beforeDetail, payments: beforePayments });
    });

    await check('Unsafe stored integers and SQLite aggregate overflow return JSON 500 instead of rounded balances', async () => {
      const info = db.prepare(`INSERT INTO invoices (customer_name, invoice_number, invoice_date, due_date, amount_cents)
        VALUES ('Precision Test', 'PRECISION', '2026-11-01', '2026-11-30', ?)`).run(9007199254740993n);
      const id = Number(info.lastInsertRowid);
      const logError = console.error;
      const errors = [];
      console.error = (error) => errors.push(error);
      try {
        let result = await call(`/api/invoices/${id}`);
        assert.equal(result.status, 500);
        assert.deepEqual(result.data, { error: 'Server error.' });
        const insert = db.prepare('INSERT INTO payments (invoice_id, payment_date, amount_cents) VALUES (?, ?, ?)');
        insert.run(id, '2026-11-01', 9223372036854775807n);
        insert.run(id, '2026-11-01', 1);
        const before = db.prepare('SELECT count(*) AS count FROM payments WHERE invoice_id = ?').get(id).count;
        result = await call('/api/invoices');
        assert.equal(result.status, 500);
        result = await call(`/api/invoices/${id}/payments`, 'POST', { payment_date: '2026-11-01', amount_cents: 1 });
        assert.equal(result.status, 500);
        assert.equal(db.prepare('SELECT count(*) AS count FROM payments WHERE invoice_id = ?').get(id).count, before);
        assert.equal(errors.length, 3);
      } finally {
        console.error = logError;
        db.prepare('DELETE FROM payments WHERE invoice_id = ?').run(id);
        db.prepare('DELETE FROM invoices WHERE id = ?').run(id);
      }
    });

    // The earlier invoice/payment checks are complete. Reset only this temporary
    // test database to independently specified financial-summary examples.
    function clearSummaryFixtures() {
      db.prepare('DELETE FROM payments').run();
      db.prepare('DELETE FROM invoices').run();
    }

    async function assertSummary(total_invoiced_cents, total_paid_cents, total_outstanding_cents) {
      const result = await call('/api/summary');
      assert.equal(result.status, 200);
      assert.deepEqual(result.data, { total_invoiced_cents, total_paid_cents, total_outstanding_cents });
      assert.equal(result.data.total_outstanding_cents, result.data.total_invoiced_cents - result.data.total_paid_cents);
      for (const value of Object.values(result.data)) assert.ok(Number.isSafeInteger(value));
    }

    async function createSummaryInvoice(invoice_number, amount_cents) {
      const result = await call('/api/invoices', 'POST', { ...input, invoice_number, amount_cents });
      assert.equal(result.status, 201);
      return result.data.id;
    }

    async function paySummaryInvoice(id, amount_cents) {
      const result = await call(`/api/invoices/${id}/payments`, 'POST', {
        payment_date: '2026-11-03', amount_cents
      });
      assert.equal(result.status, 201);
    }

    await check('Summary A: an empty database returns exactly three zero totals', async () => {
      clearSummaryFixtures();
      await assertSummary(0, 0, 0);
    });

    let firstSummaryId;
    let secondSummaryId;
    let centSummaryId;
    await check('Summary B: one unpaid $600 invoice returns 60000 invoiced, 0 paid, 60000 outstanding', async () => {
      firstSummaryId = await createSummaryInvoice('SUMMARY-600', 60000);
      await assertSummary(60000, 0, 60000);
    });

    await check('Summary C: a $200 payment returns 60000 invoiced, 20000 paid, 40000 outstanding', async () => {
      await paySummaryInvoice(firstSummaryId, 20000);
      await assertSummary(60000, 20000, 40000);
    });

    await check('Summary D: multiple invoices/payments return 85029 invoiced, 45001 paid, 40028 outstanding', async () => {
      secondSummaryId = await createSummaryInvoice('SUMMARY-250', 25000);
      centSummaryId = await createSummaryInvoice('SUMMARY-29-CENTS', 29);
      await paySummaryInvoice(secondSummaryId, 10000);
      await paySummaryInvoice(firstSummaryId, 15000);
      await paySummaryInvoice(centSummaryId, 1);
      await assertSummary(85029, 45001, 40028);
      // Independently verify saved amounts, including multiple payments per invoice.
      assert.deepEqual(db.prepare('SELECT amount_cents FROM invoices ORDER BY id').all(),
        [{ amount_cents: 60000 }, { amount_cents: 25000 }, { amount_cents: 29 }]);
      assert.deepEqual(db.prepare('SELECT amount_cents FROM payments ORDER BY id').all(),
        [{ amount_cents: 20000 }, { amount_cents: 10000 }, { amount_cents: 15000 }, { amount_cents: 1 }]);
    });

    await check('Summary G: rejected overpayment and invalid payment leave all totals unchanged', async () => {
      await rejectsPayment({ payment_date: '2026-11-03', amount_cents: 25001 }, String(firstSummaryId));
      await assertSummary(85029, 45001, 40028);
      await rejectsPayment({ payment_date: '2026-11-03', amount_cents: 0 }, String(firstSummaryId));
      await assertSummary(85029, 45001, 40028);
    });

    await check('Summary E: a final $250 payment reduces outstanding to 15028 without changing invoiced', async () => {
      await paySummaryInvoice(firstSummaryId, 25000);
      await assertSummary(85029, 70001, 15028);
    });

    await check('Summary F: all fully paid invoices return 85029 invoiced, 85029 paid, zero outstanding', async () => {
      await paySummaryInvoice(secondSummaryId, 15000);
      await paySummaryInvoice(centSummaryId, 28);
      await assertSummary(85029, 85029, 0);
    });

    await check('Summary H: a fresh process and database connection return the same saved totals', async () => {
      const output = execFileSync(process.execPath, ['-e', `
        const app = require('./server');
        const db = require('./db');
        const server = app.listen(0, '127.0.0.1', async () => {
          try {
            const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/summary');
            if (response.status !== 200) throw new Error('Summary request failed');
            console.log(JSON.stringify(await response.json()));
          } catch (error) { console.error(error); process.exitCode = 1; }
          finally { server.close(() => db.close()); }
        });
      `], { cwd: __dirname, env: process.env, encoding: 'utf8' });
      assert.deepEqual(JSON.parse(output), {
        total_invoiced_cents: 85029, total_paid_cents: 85029, total_outstanding_cents: 0
      });
    });

    // Direct-SQL fixtures exercise limits that normal API-sized records would
    // otherwise require a very large number of invoices to reach.
    const insertSummaryInvoice = db.prepare(`INSERT INTO invoices
      (customer_name, invoice_number, invoice_date, due_date, amount_cents)
      VALUES ('Summary Boundary Test', ?, '2026-11-01', '2026-11-30', ?)`);
    const insertSummaryPayment = db.prepare('INSERT INTO payments (invoice_id, payment_date, amount_cents) VALUES (?, ?, ?)');

    async function assertSummaryError(messagePattern) {
      const invoices = db.prepare('SELECT * FROM invoices ORDER BY id').safeIntegers(true).all();
      const payments = db.prepare('SELECT * FROM payments ORDER BY id').safeIntegers(true).all();
      const logError = console.error;
      const errors = [];
      console.error = (error) => errors.push(error);
      try {
        const result = await call('/api/summary');
        assert.equal(result.status, 500);
        assert.deepEqual(result.data, { error: 'Server error.' });
        assert.equal(errors.length, 1);
        assert.match(errors[0].message, messagePattern);
        assert.deepEqual(db.prepare('SELECT * FROM invoices ORDER BY id').safeIntegers(true).all(), invoices);
        assert.deepEqual(db.prepare('SELECT * FROM payments ORDER BY id').safeIntegers(true).all(), payments);
      } finally {
        console.error = logError;
      }
    }

    await check('Summary I: exact MAX_SAFE_INTEGER aggregates are returned; one cent above is rejected without rounding', async () => {
      clearSummaryFixtures();
      insertSummaryInvoice.run('SAFE-1', 9007199254740989n);
      insertSummaryInvoice.run('SAFE-2', 2);
      await assertSummary(9007199254740991, 0, 9007199254740991);
      insertSummaryPayment.run(1, '2026-11-03', 9007199254740989n);
      insertSummaryPayment.run(2, '2026-11-03', 2);
      await assertSummary(9007199254740991, 9007199254740991, 0);
      insertSummaryInvoice.run('UNSAFE-1', 1);
      await assertSummaryError(/outside the safe JSON number range/);
      insertSummaryPayment.run(3, '2026-11-03', 1);
      await assertSummaryError(/outside the safe JSON number range/);
    });

    await check('Summary I: overpaid invoices are rejected even when the overall outstanding total would be positive', async () => {
      clearSummaryFixtures();
      insertSummaryInvoice.run('INCONSISTENT-1', 100);
      insertSummaryInvoice.run('INCONSISTENT-2', 100);
      insertSummaryPayment.run(1, '2026-11-03', 101);
      await assertSummaryError(/inconsistent with invoices/);
    });

    await check('Summary I: orphan payment data is rejected instead of producing a misleading summary', async () => {
      clearSummaryFixtures();
      db.pragma('foreign_keys = OFF');
      try {
        insertSummaryPayment.run(999, '2026-11-03', 1);
      } finally {
        db.pragma('foreign_keys = ON');
      }
      await assertSummaryError(/inconsistent with invoices/);
    });

    await check('Summary I: SQLite SUM overflow in invoices or payments returns JSON 500 without mutation', async () => {
      clearSummaryFixtures();
      insertSummaryInvoice.run('OVERFLOW-1', 9223372036854775807n);
      insertSummaryInvoice.run('OVERFLOW-2', 1);
      await assertSummaryError(/integer overflow/i);
      db.prepare('DELETE FROM invoices WHERE id = 2').run();
      insertSummaryPayment.run(1, '2026-11-03', 9223372036854775807n);
      insertSummaryPayment.run(1, '2026-11-03', 1);
      await assertSummaryError(/integer overflow/i);
      clearSummaryFixtures();
    });

    console.log(`All ${checks} API checks passed on ${process.version}.`);
  } finally {
    if (server) await new Promise((resolve) => server.close(resolve));
    if (db && db.open) db.close();
    if (previousFilename === undefined) delete process.env.DB_FILE;
    else process.env.DB_FILE = previousFilename;
    if (fs.existsSync(filename)) fs.unlinkSync(filename);
    fs.rmdirSync(directory);
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
