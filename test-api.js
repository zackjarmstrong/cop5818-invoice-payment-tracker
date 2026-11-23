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
      assert.deepEqual(db.prepare('SELECT * FROM invoices WHERE id = 1').get(), expected);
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
      assert.deepEqual(result.data, expected);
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
