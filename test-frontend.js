const assert = require('node:assert/strict');
const { dollarsToCents, formatCents, paymentDollarsToCents, validateSummary } = require('./public/app');

for (const [dollars, cents] of [
  ['0.01', 1], ['0.10', 10], ['0.29', 29], ['1', 100], ['1.2', 120],
  ['1.23', 123], ['600.00', 60000], [' 12.34 ', 1234], ['0001.05', 105],
  ['999999999.99', 99999999999]
]) assert.equal(dollarsToCents(dollars), cents, dollars);
console.log('PASS: decimal dollar text converts to exact integer cents, including one cent and the maximum');

for (const value of ['', ' ', '0', '0.00', '-1', '-0.01', '+1', '.29', '1.', '1.001',
  '0.009', '600.001', '1e2', '$1.00', '1,000.00', '1 00', 'NaN', 'Infinity', '1\n2',
  '1000000000', '1000000000.00', '999999999.999', '9007199254740991',
  600, 0.29, null, undefined, true, {}, []]) {
  assert.throws(() => dollarsToCents(value), Error, String(value));
}
console.log('PASS: zero, negative, malformed, fractional-cent, over-limit, and nonstring dollar inputs are rejected');

for (const [cents, display] of [
  [0, '$0.00'], [1, '$0.01'], [10, '$0.10'], [29, '$0.29'], [100, '$1.00'],
  [123456, '$1,234.56'], [60000, '$600.00'], [99999999999, '$999,999,999.99'],
  [Number.MAX_SAFE_INTEGER, '$90,071,992,547,409.91']
]) assert.equal(formatCents(cents), display, String(cents));
for (const value of [-1, 1.5, '100', null, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
  assert.throws(() => formatCents(value), Error, String(value));
}
console.log('PASS: integer cents format as exact U.S. dollars and invalid stored amounts are rejected');

for (const cents of [1, 29, 101, 1999, 10001, 60000, 99999999998, 99999999999]) {
  assert.equal(dollarsToCents(formatCents(cents).replace(/[$,]/g, '')), cents);
}
console.log('PASS: formatting and reparsing preserve exact cents across the supported invoice range');
for (const [dollars, balance, expected] of [
  ['0.01', 1, 1], ['0.29', 29, 29], ['200.00', 60000, 20000], ['400.00', 40000, 40000],
  ['999999999.98', 99999999999, 99999999998], ['999999999.99', 99999999999, 99999999999]
]) assert.equal(paymentDollarsToCents(dollars, balance), expected);
console.log('PASS: payment conversion accepts exact partial, one-cent, final-balance, and maximum payments');

for (const value of ['', '0', '-1', '0.001', '1.234', '1e2', '$1.00', '1,000.00', '1000000000.00', null, 200]) {
  assert.throws(() => paymentDollarsToCents(value, 60000), Error, String(value));
}
for (const balance of [0, -1, 1.5, '100', null, undefined, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
  assert.throws(() => paymentDollarsToCents('0.01', balance), Error, String(balance));
}
console.log('PASS: invalid payment dollars, fully paid invoices, and invalid or unsafe displayed balances are rejected');

for (const [dollars, balance] of [['0.02', 1], ['400.01', 40000], ['999999999.99', 99999999998]]) {
  assert.throws(() => paymentDollarsToCents(dollars, balance), /cannot exceed/);
}
console.log('PASS: integer-cent comparisons reject one-cent overpayments at small, normal, and maximum balances');
for (const [invoiced, paid, outstanding] of [[0, 0, 0], [60000, 20000, 40000], [85029, 45001, 40028],
  [Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER - 1, 1], [Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER, 0]]) {
  const summary = { total_invoiced_cents: invoiced, total_paid_cents: paid, total_outstanding_cents: outstanding };
  assert.equal(validateSummary(summary), summary);
}
console.log('PASS: summary validation accepts empty, normal, small-cent, and maximum-safe integer totals');

for (const summary of [null, [], 'summary', 123, {},
  { total_invoiced_cents: 60000, total_paid_cents: 20000, total_outstanding_cents: 39999 },
  { total_invoiced_cents: 1, total_paid_cents: 2, total_outstanding_cents: 0 }]) {
  assert.throws(() => validateSummary(summary), Error);
}
for (const field of ['total_invoiced_cents', 'total_paid_cents', 'total_outstanding_cents']) {
  for (const value of [undefined, null, '0', -1, 0.1, true, {}, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => validateSummary({ total_invoiced_cents: 0, total_paid_cents: 0, total_outstanding_cents: 0, [field]: value }), Error);
  }
}
console.log('PASS: invalid, missing, negative, fractional, unsafe, and inconsistent summary values are rejected');
console.log(`All 9 frontend money/summary checks passed on ${process.version}.`);
