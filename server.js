const express = require('express');
const path = require('path');
const db = require('./db');

const app = express();
const port = 3000;

const allInvoices = db.prepare('SELECT * FROM invoices ORDER BY id');
const oneInvoice = db.prepare('SELECT * FROM invoices WHERE id = ?');
const insertInvoice = db.prepare(`INSERT INTO invoices
  (customer_name, invoice_number, invoice_date, due_date, amount_cents)
  VALUES (?, ?, ?, ?, ?)`);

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
  res.json(allInvoices.all());
});

app.get('/api/invoices/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!/^\d+$/.test(req.params.id) || !Number.isSafeInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invoice ID must be a positive safe integer.' });
  }
  const invoice = oneInvoice.get(id);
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
  const invoice = oneInvoice.get(Number(info.lastInsertRowid));
  res.location(`/api/invoices/${invoice.id}`).status(201).json(invoice);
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
    return res.status(400).json({ error: 'Invoice violates a database rule.' });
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
