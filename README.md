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

The project serves a static homepage using Node.js and Express and initializes a SQLite database with invoices and payments tables. API endpoints, forms, payment processing, balances, and summary calculations are not implemented yet.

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

Dates use `YYYY-MM-DD` text. SQL checks enforce the digit-and-hyphen format only; they do not establish that a date exists on the calendar. For example, direct SQL can still store `2026-02-30` or `2026-13-01`. The test/setup layer validates real calendar dates, including leap years, before using normal fictional examples and separately verifies this database limitation.

The future Express API must validate real calendar dates, request types, safe integer amounts and IDs, text trimming (including Unicode whitespace), invoice-number normalization, and any required date ordering. It must also check invoice existence and prevent payments exceeding the remaining balance. SQLite applies type affinity before constraints, so an integer-like string may be stored as an integer; API input types still require validation. None of these API features are implemented in this milestone.

Run the database tests with:

```sh
npm test
```

Use `npm.cmd test` if necessary in PowerShell. Tests use a separate temporary file-backed database, close and reopen it to check persistence, and remove it afterward. They never insert fictional records into the application database. The course Week 7 `COP5818_Week7_Expense_Tracker_Project.zip` was inspected for its `db.js`, `schema.sql`, package configuration, and server initialization patterns. This project follows the exported connection, explicit foreign-key pragma, schema-file loading, and transaction-based initialization patterns without course sample seeding or API routes.

## Planning Sources and Assistance

The project plan follows the COP5818 P1 Project Proposal instructions and the course Expense Tracker materials. ChatGPT assisted with organizing the initial project scope and drafting this README. Any use of AI for submitted work must follow the course syllabus policy.

Codex also assisted with the Express foundation and this SQLite foundation, including schema constraints, database setup, documentation, and automated verification.
