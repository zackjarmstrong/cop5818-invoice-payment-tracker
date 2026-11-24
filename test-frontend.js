const assert = require('node:assert/strict');
const { dollarsToCents, formatCents } = require('./public/app');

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
console.log(`All 4 frontend money checks passed on ${process.version}.`);
