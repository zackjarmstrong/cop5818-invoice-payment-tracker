const express = require('express');
const path = require('path');
const db = require('./db');

const app = express();
const port = 3000;

const invoiceSelect = `SELECT invoices.*,
  COALESCE((SELECT SUM(amount_cents) FROM payments WHERE invoice_id = invoices.id), 0) AS total_paid_cents
  FROM invoices`;
// Keep SQLite integers exact until their JSON number range has been checked.
const allInvoices = db.prepare(invoiceSelect + ' ORDER BY invoices.id').safeIntegers(true);
const oneInvoice = db.prepare(invoiceSelect + ' WHERE invoices.id = ?').safeIntegers(true);
const invoicePayments = db.prepare('SELECT * FROM payments WHERE invoice_id = ? ORDER BY payment_date, id').safeIntegers(true);
const insertInvoice = db.prepare(`INSERT INTO invoices
  (customer_name, invoice_number, invoice_date, due_date, amount_cents)
  VALUES (?, ?, ?, ?, ?)`);
const insertPayment = db.prepare('INSERT INTO payments (invoice_id, payment_date, amount_cents) VALUES (?, ?, ?)').safeIntegers(true);
// Independent sums avoid multiplying invoice amounts by the number of payments.
// A single statement reads all totals and integrity checks from one snapshot.
const financialSummary = db.prepare(`SELECT
  (SELECT COALESCE(SUM(amount_cents), 0) FROM invoices) AS total_invoiced_cents,
  (SELECT COALESCE(SUM(amount_cents), 0) FROM payments) AS total_paid_cents,
  EXISTS(SELECT 1 FROM invoices WHERE amount_cents <
    (SELECT COALESCE(SUM(amount_cents), 0) FROM payments WHERE invoice_id = invoices.id)) AS has_overpaid_invoice,
  EXISTS(SELECT 1 FROM payments LEFT JOIN invoices ON invoices.id = payments.invoice_id
    WHERE invoices.id IS NULL) AS has_orphan_payment`).safeIntegers(true);

function safeNumber(value) {
  if (value < BigInt(Number.MIN_SAFE_INTEGER) || value > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error('Stored integer is outside the safe JSON number range.');
  }
  return Number(value);
}

function toInvoice(row) {
  const balance = row.amount_cents - row.total_paid_cents;
  if (balance < 0n) throw new Error('Stored payments exceed the invoice amount.');
  return {
    ...row,
    id: safeNumber(row.id),
    amount_cents: safeNumber(row.amount_cents),
    total_paid_cents: safeNumber(row.total_paid_cents),
    balance_cents: safeNumber(balance),
    status: row.total_paid_cents === 0n ? 'unpaid' : balance === 0n ? 'paid' : 'partially paid'
  };
}

function toPayment(row) {
  return { ...row, id: safeNumber(row.id), invoice_id: safeNumber(row.invoice_id), amount_cents: safeNumber(row.amount_cents) };
}

function validInvoiceId(value) {
  return /^\d+$/.test(value) && Number.isSafeInteger(Number(value)) && Number(value) > 0;
}

// A read transaction keeps the invoice totals and history in the same snapshot.
const readInvoiceDetails = db.transaction((id) => {
  const row = oneInvoice.get(id);
  if (!row) return undefined;
  return { ...toInvoice(row), payments: invoicePayments.all(id).map(toPayment) };
});

const recordPayment = db.transaction((id, payment_date, amount_cents) => {
  const row = oneInvoice.get(id);
  if (!row) return { status: 404, error: 'Invoice not found.' };
  const invoice = toInvoice(row);
  if (payment_date < invoice.invoice_date) {
    return { status: 400, error: 'Payment date cannot be earlier than invoice date.' };
  }
  if (amount_cents > invoice.balance_cents) {
    return { status: 400, error: 'Payment amount cannot exceed the remaining invoice balance.' };
  }
  const info = insertPayment.run(id, payment_date, amount_cents);
  return { payment: {
    id: safeNumber(info.lastInsertRowid), invoice_id: id, payment_date, amount_cents
  } };
});

app.use(express.json({ limit: '10kb' }));
app.use(express.static(path.join(__dirname, 'public')));

function isCalendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) {
    return false;
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

app.get('/api/invoices', (req, res) => {
  res.json(allInvoices.all().map(toInvoice));
});

app.get('/api/summary', (req, res) => {
  const totals = financialSummary.get();
  if (totals.has_overpaid_invoice !== 0n || totals.has_orphan_payment !== 0n) {
    throw new Error('Stored payments are inconsistent with invoices.');
  }
  const outstanding = totals.total_invoiced_cents - totals.total_paid_cents;
  res.json({
    total_invoiced_cents: safeNumber(totals.total_invoiced_cents),
    total_paid_cents: safeNumber(totals.total_paid_cents),
    total_outstanding_cents: safeNumber(outstanding)
  });
});

app.get('/api/invoices/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!validInvoiceId(req.params.id)) {
    return res.status(400).json({ error: 'Invoice ID must be a positive safe integer.' });
  }
  const invoice = readInvoiceDetails(id);
  if (!invoice) return res.status(404).json({ error: 'Invoice not found.' });
  res.json(invoice);
});

app.post('/api/invoices', (req, res) => {
  if (!req.is('application/json')) {
    return res.status(415).json({ error: 'Use Content-Type: application/json.' });
  }
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return res.status(400).json({ error: 'Send a JSON object.' });
  }
  const { customer_name, invoice_number, invoice_date, due_date, amount_cents } = body;
  if (typeof customer_name !== 'string' || customer_name.trim() === '') {
    return res.status(400).json({ error: 'Customer name must be a nonblank string.' });
  }
  if (typeof invoice_number !== 'string' || invoice_number.trim() === '') {
    return res.status(400).json({ error: 'Invoice number must be a nonblank string.' });
  }
  if (!isCalendarDate(invoice_date) || !isCalendarDate(due_date)) {
    return res.status(400).json({ error: 'Invoice date and due date must be real YYYY-MM-DD calendar dates.' });
  }
  if (due_date < invoice_date) {
    return res.status(400).json({ error: 'Due date cannot be earlier than invoice date.' });
  }
  // P1 convention: JSON amounts are integer cents, not floating-point dollars.
  if (!Number.isSafeInteger(amount_cents) || amount_cents < 1 || amount_cents > 99999999999) {
    return res.status(400).json({ error: 'amount_cents must be an integer from 1 to 99999999999 U.S. cents ($999,999,999.99 maximum).' });
  }
  const info = insertInvoice.run(customer_name.trim(), invoice_number.trim(), invoice_date, due_date, amount_cents);
  const invoice = toInvoice(oneInvoice.get(Number(info.lastInsertRowid)));
  res.location(`/api/invoices/${invoice.id}`).status(201).json(invoice);
});

app.post('/api/invoices/:id/payments', (req, res) => {
  if (!validInvoiceId(req.params.id)) {
    return res.status(400).json({ error: 'Invoice ID must be a positive safe integer.' });
  }
  const id = Number(req.params.id);
  if (!oneInvoice.get(id)) return res.status(404).json({ error: 'Invoice not found.' });
  if (!req.is('application/json')) {
    return res.status(415).json({ error: 'Use Content-Type: application/json.' });
  }
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return res.status(400).json({ error: 'Send a JSON object.' });
  }
  const { payment_date, amount_cents } = body;
  if (!isCalendarDate(payment_date)) {
    return res.status(400).json({ error: 'Payment date must be a real YYYY-MM-DD calendar date.' });
  }
  if (!Number.isSafeInteger(amount_cents) || amount_cents < 1) {
    return res.status(400).json({ error: 'Payment amount_cents must be a positive safe integer in U.S. cents.' });
  }
  // Acquire the write lock before reading the balance; check and insert commit together.
  const result = recordPayment.immediate(id, payment_date, amount_cents);
  if (result.error) return res.status(result.status).json({ error: result.error });
  res.location(`/api/invoices/${id}`).status(201).json(result.payment);
});

app.use('/api', (req, res) => {
  res.status(404).json({ error: 'API route not found.' });
});

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON syntax.' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request body is too large (maximum 10 KB).' });
  }
  if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
    return res.status(409).json({ error: 'Invoice number already exists.' });
  }
  if (String(err.code || '').startsWith('SQLITE_CONSTRAINT')) {
    return res.status(400).json({ error: 'Record violates a database rule.' });
  }
  console.error(err);
  res.status(500).json({ error: 'Server error.' });
});

if (require.main === module) {
  app.listen(port, '127.0.0.1', () => {
    console.log(`Invoice Payment Tracker is running at http://127.0.0.1:${port}`);
  });
}

module.exports = app;
