# Invoice Payment Tracker

**Course:** COP5818 - Full Stack Development for FinTech  
**Student:** Zachary Armstrong  
**Team:** Group 6 - Individual Project

## Project Purpose

Invoice Payment Tracker is a small web application that helps a small-business owner record invoices, track payments, and see how much customers still owe. The application will use fictional financial data in U.S. dollars.

## Essential Features

1. Create invoices with a customer name, invoice number, invoice date, due date, and amount.
2. View invoices with their outstanding balances and calculated payment status: unpaid, partially paid, or paid.
3. Record simulated payments against an invoice and view its payment history.
4. View summary totals for invoice amounts, payments received, and outstanding balances.

## Main Workflow

The user creates an invoice, records a payment, and sees the updated balance and payment status.

For example, an invoice for $600.00 with a recorded payment of $200.00 will show an outstanding balance of $400.00 and a status of partially paid.

## Planned Technology

- Frontend: HTML, CSS, and JavaScript
- Backend: Node.js and Express
- Database: File-backed SQLite using better-sqlite3

The browser will communicate with the Express API, which will validate requests and read or write SQLite records. The database will contain related invoices and payments tables. Monetary amounts will be stored as integer cents, and balances will be calculated from saved records.

## Responsibilities and Development Workflow

As the sole member, I am responsible for planning, frontend development, backend development, database design, integration, testing, and documentation.

I will track tasks with GitHub Issues, pull the latest main branch before starting work, use short feature branches, make meaningful commits, and open pull requests. Before merging, I will review my changes and test the affected workflow.

## Testing Plan

Testing will check financial calculations, invalid inputs, the complete browser-API-database workflow, and persistence after restarting the application. Payments must be positive and cannot exceed the remaining invoice balance.

## Scope and Current Status

The project serves a static homepage, initializes SQLite, and provides invoice creation/retrieval, simulated payment recording, and calculated invoice balances/statuses with dated payment history. Forms, real payment processing, and financial summary endpoints are not implemented yet.

The project will run locally and will not process real payments. Bank connections, user authentication, multiple currencies, and public deployment are outside the planned scope.

Fictional sample data, source acknowledgments, and further testing instructions will be added as implementation progresses.

## Local Setup and Run

With Node.js 22 or later and npm installed (required by the installed better-sqlite3 package), run these commands from the repository folder:

```sh
npm install
npm start
```

Open http://localhost:3000 to view the Invoice Payment Tracker heading. Stop the server with Ctrl+C in the terminal where it is running.

If PowerShell blocks `npm.ps1`, use `npm.cmd install` and `npm.cmd start` instead.

## SQLite Database Foundation

Starting the server loads `db.js`, which opens `invoice-payment-tracker.db` in the repository folder, enables `PRAGMA foreign_keys = ON`, and runs `schema.sql` inside a transaction. The database file is created automatically on first use and is excluded from Git by the existing `*.db` rule. No sample records are inserted.

Both tables use `CREATE TABLE IF NOT EXISTS`, so initialization can be repeated without deleting existing data. This initializes missing tables; it does not migrate existing table definitions. To initialize the database without starting the server, run:

```sh
node -e "require('./db').close()"
```

The `invoices` table stores an integer primary key, required nonblank customer name, required unique nonblank invoice number, invoice and due dates, and a positive integer amount in cents. The `payments` table stores an integer primary key, required invoice reference, payment date, and a positive integer amount in cents. Each payment belongs to one invoice; an invoice can have multiple payments. Foreign keys prevent orphan payments and prevent deleting a referenced invoice.

Dates use `YYYY-MM-DD` text. SQL checks enforce the digit-and-hyphen format only; they do not establish that a date exists on the calendar. For example, direct SQL can still store `2026-02-30` or `2026-13-01`. The invoice API validates real calendar dates, including leap years. Database tests separately verify the SQL limitation.

The API validates request types, safe integer amounts and IDs, trimmed text, real calendar dates, and date ordering. SQLite applies type affinity before constraints, so an integer-like string may be stored as an integer through direct SQL; the API rejects strings for `amount_cents`. Payment recording checks invoice existence and prevents payments exceeding the remaining balance in one SQLite transaction.

Run just the database tests with:

```sh
npm run test:db
```

Use `npm.cmd run test:db` if necessary in PowerShell. Tests use a separate temporary file-backed database, close and reopen it to check persistence, and remove it afterward. They never insert fictional records into the application database. The course Week 7 `COP5818_Week7_Expense_Tracker_Project.zip` was inspected for its `db.js`, `schema.sql`, package configuration, and server initialization patterns. This project follows the exported connection, explicit foreign-key pragma, schema-file loading, and transaction-based initialization patterns without course sample seeding.

## Invoice REST API

The course Week 6 and Week 7 server, API test, and README examples were inspected. The implementation follows their Express JSON handling, exported app for testing, prepared SQL, validation, JSON errors, and `201` response with a `Location` header. The database schema is unchanged.

| Method | Endpoint | Success |
| --- | --- | --- |
| GET | `/api/invoices` | `200` and an array with calculated balances/statuses, ordered by ID; `[]` when empty |
| POST | `/api/invoices` | `201`, saved invoice with calculated fields, and `Location: /api/invoices/<id>` |
| GET | `/api/invoices/:id` | `200`, invoice with calculated fields and a `payments` history array |
| POST | `/api/invoices/:id/payments` | `201`, saved payment object, and `Location: /api/invoices/<id>` pointing to the updated invoice |

POST `/api/invoices` requires `Content-Type: application/json` and all five fields:

```json
{
  "customer_name": "Fictional Customer",
  "invoice_number": "INV-1001",
  "invoice_date": "2026-11-01",
  "due_date": "2026-11-30",
  "amount_cents": 60000
}
```

`amount_cents` is a JSON number containing an integer from `1` through `99999999999` U.S. cents, inclusive: `60000` represents $600.00, `29` represents $0.29, and `1` represents $0.01. The maximum is `99,999,999,999` cents ($999,999,999.99). One cent above the maximum (`100000000000`) is rejected with HTTP `400` without creating a record. Dollar values, numeric strings, fractional cents, and unsafe integers are not accepted. This follows the approved P1 proposal: the future browser form converts two-decimal dollar text to integer cents before sending JSON. There is no dollar-to-cent multiplication or rounding in this API; the frontend conversion is outside this milestone. API and database amounts remain integer cents.

The creation response and list entries include calculated fields. For the first invoice before any payments:

```json
{
  "id": 1,
  "customer_name": "Fictional Customer",
  "invoice_number": "INV-1001",
  "invoice_date": "2026-11-01",
  "due_date": "2026-11-30",
  "amount_cents": 60000,
  "total_paid_cents": 0,
  "balance_cents": 60000,
  "status": "unpaid"
}
```

Customer name and invoice number must be strings with nonblank trimmed values. Both are stored trimmed, including removal of JavaScript whitespace such as tabs and nonbreaking spaces. Invoice numbers are unique after trimming and remain case-sensitive (`INV-1` and `inv-1` are distinct). Dates must be real calendar dates from years `0001` through `9999`; due date must be on or after invoice date. IDs must be positive safe integers. Only the five approved input fields are saved; additional properties, including a client-supplied ID, are ignored.

Errors use a JSON object such as `{"error":"Invoice number already exists."}`:

| Status | Meaning |
| --- | --- |
| 400 | Invalid fields, types, amount, ID, date, date order, JSON syntax, or database constraint |
| 404 | Invoice or API route not found |
| 409 | Duplicate trimmed invoice number |
| 413 | JSON body exceeds 10 KB |
| 415 | POST does not use `application/json` |
| 500 | Unexpected server/database error; internal details are not returned |

No invoice editing/deletion, summary endpoint, real payment processing, or invoice/payment forms are included. Direct SQL still bypasses the API's calendar and request-type checks. JavaScript JSON parsing happens before validation; clients must send integer-cent JSON values rather than fractional dollar values or numeric literals that already lost precision in their client.

## Simulated Payments and Invoice Balances

POST `/api/invoices/1/payments` requires `Content-Type: application/json` and these fields:

```json
{
  "payment_date": "2026-11-03",
  "amount_cents": 20000
}
```

A successful request returns HTTP `201` with the saved payment:

```json
{
  "id": 1,
  "invoice_id": 1,
  "payment_date": "2026-11-03",
  "amount_cents": 20000
}
```

The URL selects the invoice; client-supplied IDs and additional fields are ignored. The invoice ID must be a positive safe integer (`400` otherwise), and the invoice must exist (`404` otherwise). Both payment fields are required. Amount must be a positive safe integer number of cents and cannot exceed the remaining invoice balance, including by one cent. An exact remaining-balance payment is allowed. The invoice creation limit remains 99,999,999,999 cents; payments against API-created invoices are bounded by their remaining balance.

Payment date must be a real `YYYY-MM-DD` calendar date on or after the invoice date. Payments may be entered out of chronological order, on the invoice date, or after the due date. There is no restriction relative to today's date because this local academic application uses fictional data. Invalid payment fields, dates, date order, and overpayments return `400` with a JSON `error`. The existing `413` body-size limit and `415` media-type checks apply. Rejected payments leave invoice and payment records unchanged.

GET `/api/invoices/1` after that payment returns:

```json
{
  "id": 1,
  "customer_name": "Fictional Customer",
  "invoice_number": "INV-1001",
  "invoice_date": "2026-11-01",
  "due_date": "2026-11-30",
  "amount_cents": 60000,
  "total_paid_cents": 20000,
  "balance_cents": 40000,
  "status": "partially paid",
  "payments": [
    {
      "id": 1,
      "invoice_id": 1,
      "payment_date": "2026-11-03",
      "amount_cents": 20000
    }
  ]
}
```

List entries contain the same calculated fields but omit the payment history array. Detail history is ordered by `payment_date`, then `id`, and is `[]` for an unpaid invoice. A read transaction keeps detail totals and history in one database snapshot.

Each invoice's `total_paid_cents` is SQLite's integer `SUM` of its payment records, or zero when there are none. `balance_cents` is invoice amount minus total paid. Status is `unpaid` when total paid is zero, `paid` when balance is zero, and `partially paid` otherwise. No balance or status columns are stored. For example, 60,000 cents minus payments of 20,000 and 15,000 leaves 25,000 cents; an exact final 25,000-cent payment leaves zero.

The balance check and payment insert execute inside a `better-sqlite3` immediate transaction, acquiring the SQLite write lock before reading the balance. The balance is rechecked inside that transaction even though the route first checks invoice existence. Requests against an already-paid invoice are rejected. The transaction protects against competing writes; it does not provide idempotency for client retries.

Aggregate reads use `safeIntegers(true)` so SQLite integers arrive as BigInt. Arithmetic stays exact until each output integer is checked against JavaScript's safe-number range and converted to a JSON number. API-created invoice totals remain bounded by the invoice limit. Unsafe stored integers, inconsistent overpaid data inserted outside the API, or SQLite's signed 64-bit `SUM` overflow produce a generic JSON `500` instead of rounded results. Direct database writes can bypass application limits and date/overpayment checks.

For this increment, the following actual entries were inspected in the preferred local course folder `C:\Users\zackj\Documents\SCHOOL\COP5818\COP5818 LECTURE MATERIAL`:

- `WEEK 6\COP5818_Week6_Expense_Tracker_App.zip`: `Week6_Expense_Tracker/server.js` and `test-api.js`.
- `WEEK 7\COP5818_Week7_Expense_Tracker_Project.zip`: `Week7_Expense_Tracker/db.js`, `server.js`, and `test-api.js`.

The implementation follows their Express validation/errors, prepared SQL, `db.transaction` callbacks, temporary-database testing, and separate-process persistence checks. Immediate transaction locking and exact aggregate reads extend those patterns to enforce payment integrity; no schema changes were needed.

## Automated API and Database Tests

```sh
npm test
npm run test:db
npm run test:api
```

`npm test` runs both suites; the other commands run one suite. Use `npm.cmd` if PowerShell blocks `npm.ps1`. API tests use Node's built-in assert/fetch tools, a loopback server on a temporary port, and a separate temporary SQLite file selected through `DB_FILE`. They verify invoice behavior and SQLite rows, rejected requests without mutation, duplicate numbers, date/type/amount validation, exact cent boundaries, parameterized SQL, unpaid/partial/paid transitions, accumulated payments, one-cent overpayments, dated history, competing requests, and persistence by reopening the file and API in a separate Node process. Deliberately unsafe direct-SQL test records verify that precision errors fail without rounded balances. Both suites close and remove their temporary databases. No test records are added to the application database.

## Planning Sources and Assistance

The project plan follows the COP5818 P1 Project Proposal instructions and the course Expense Tracker materials. ChatGPT assisted with organizing the initial project scope and drafting this README. Any use of AI for submitted work must follow the course syllabus policy.

Codex also assisted with the Express foundation, SQLite foundation, invoice/payment APIs, and calculated invoice balances, including validation, schema constraints, database setup, documentation, and automated verification.
