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

The project provides browser invoice creation/listing, simulated payment entry, selected invoice balances/status, and dated payment history, backed by SQLite and the existing APIs. The financial summary dashboard reads server-calculated totals; real payment processing is not implemented.

The project will run locally and will not process real payments. Bank connections, user authentication, multiple currencies, and public deployment are outside the planned scope.

The final fictional demonstration dataset and manual reproduction steps are documented below. Course references and assistance are documented in the relevant sections and under Planning Sources and Assistance.

## Local Setup and Run

With Node.js 22 or later and npm installed (required by the installed better-sqlite3 package), run these commands from the repository folder:

```sh
npm install
npm start
```

Open http://127.0.0.1:3000 to create invoices and view the saved invoice list. Stop the server with Ctrl+C in the terminal where it is running.

If PowerShell blocks `npm.ps1`, use `npm.cmd install` and `npm.cmd start` instead.

## Final Fictional Demonstration and Manual Tests

This is the reproducible final demonstration dataset for manual testing, screenshots, and the recording. All data is fictional. The expectations below were calculated independently before execution. The eight formal manual workflows have been completed; actual results and verification limits are recorded separately below. Browser observations were reported by the user in Microsoft Edge; API requests and read-only SQLite checks were independently executed by Codex. Earlier automated/browser checks described elsewhere are separate evidence.

### Disposable database and startup (Windows PowerShell)

Stop any existing server with Ctrl+C before beginning, so port 3000 serves the intended database. Open PowerShell in this repository's root folder (the folder containing `package.json`). Install dependencies with `npm.cmd install` if needed. Then run:

```powershell
$demoDbPath = Join-Path -Path $env:TEMP -ChildPath ('cop5818-demo-' + [guid]::NewGuid().ToString('N') + '.db')
if (Test-Path -LiteralPath $demoDbPath) { throw 'Choose a new, unused demo database path.' }
$env:DB_FILE = $demoDbPath
Write-Output "Demo database path: $env:DB_FILE"
npm.cmd start
```

Save the printed absolute path in the test notes. These commands select a unique file in the existing Windows TEMP directory, outside the repository. They do not copy or delete the normal `invoice-payment-tracker.db`. The file is created only when startup loads `db.js`; the application creates its two tables and inserts no sample records. PowerShell's process environment is inherited by `npm.cmd` and Node, so the server uses this `DB_FILE` instead of the default database. Do not import `db.js` just to inspect data because importing it initializes the database.

Open http://127.0.0.1:3000. Keep the server terminal open; use a second PowerShell terminal in the repository root for the API/SQLite checks below. API commands contact the running server and do not choose its database themselves. Confirm the server was started with the printed demo path before making requests.

### Fixed inputs and browser entry

Use Create invoice to enter the following fields, then choose Save invoice. Enter amounts without dollar signs or commas. Date controls may display dates according to Windows/browser locale; select the exact calendar dates shown here.

| Invoice number | Customer name | Invoice date | Due date | Dollar amount entered |
|---|---|---|---|---:|
| INV-1001 | Sample Design Co | 2026-11-20 | 2026-12-01 | 600.00 |
| INV-1002 | Harbor Bakery | 2026-11-20 | 2026-12-05 | 250.00 |
| INV-1003 | Penny Demo Co | 2026-11-20 | 2026-12-01 | 0.01 |

Create only the first two invoices in T1. Create INV-1003 later in T6. In Simulated payments and history, select the matching invoice, enter the payment date and dollar amount, and choose Record simulated payment once. Wait for confirmation and refreshed details/history, invoice list, and summary before continuing.

| Test/stage | Selected invoice | Payment date | Dollar amount entered |
|---|---|---|---:|
| T2 | INV-1001 | 2026-11-21 | 200.00 |
| T3, first payment | INV-1001 | 2026-11-22 | 100.00 |
| T3, final payment | INV-1001 | 2026-11-23 | 300.00 |
| T6 | INV-1003 | 2026-11-24 | 0.01 |

Do not record a payment for INV-1002. If a response is lost or an error says a payment may have been recorded, reload invoice details and review history before deciding whether to retry. Do not blindly resubmit. A refresh error after a confirmed save does not undo the save; reload the affected display before recording evidence.

### Independently calculated expected stages

All summary columns below are U.S. dollars. The API/SQLite values are integer cents: for example, $600.00 is `60000`, and $0.01 is `1`.

| Stage | INV-1001 paid / balance / status | Other invoices | Total invoiced | Total paid | Total outstanding |
|---|---|---|---:|---:|---:|
| T7: empty database | Not present | None | $0.00 | $0.00 | $0.00 |
| T1: first two invoices | $0.00 / $600.00 / unpaid | INV-1002: $250.00 balance, unpaid | $850.00 | $0.00 | $850.00 |
| T2: $200 payment | $200.00 / $400.00 / partially paid | INV-1002 unchanged | $850.00 | $200.00 | $650.00 |
| T3: additional $100 | $300.00 / $300.00 / partially paid | INV-1002 unchanged | $850.00 | $300.00 | $550.00 |
| T3: final $300 | $600.00 / $0.00 / paid | INV-1002 unchanged | $850.00 | $600.00 | $250.00 |
| T4 and T5: rejected submissions | Unchanged: paid | INV-1002 unchanged | $850.00 | $600.00 | $250.00 |
| T6: create INV-1003 | Unchanged: paid | INV-1003: $0.01 balance, unpaid | $850.01 | $600.00 | $250.01 |
| T6: pay INV-1003 exactly | Unchanged: paid | INV-1003: $0.01 paid, $0.00 balance, paid | $850.01 | $600.01 | $250.00 |
| T8: stop/restart | Unchanged: paid | INV-1002 unpaid; INV-1003 paid | $850.01 | $600.01 | $250.00 |

Independent final arithmetic: invoiced = `60000 + 25000 + 1 = 85001` cents; paid = `20000 + 10000 + 30000 + 1 = 60001` cents; outstanding = `85001 - 60001 = 25000` cents. INV-1001's balance is `60000 - (20000 + 10000 + 30000) = 0`; INV-1002's is `25000`; INV-1003's is `1 - 1 = 0`.

### Eight manual tests: execute T7, T1, T2, T3, T4, T5, T6, T8

The Expected result column preserves the original test plan; it is not a claim that every planned subcheck was observed. Actual result records the completed checks and any unverified subchecks. PASS applies to the verified workflow, with the stated limits. The Planned evidence column preserves the original evidence descriptions; it does not assert that every planned recording, request capture, or Network-panel inspection exists.

| Test ID | Input/action | Expected result | Actual result | Pass/Fail | Planned evidence |
|---|---|---|---|---|---|
| T7 | On the new empty database, load the page; run the missing-invoice command below. | Empty invoice feedback, no payable selection, three $0.00 summary totals; GET of ID 999999 returns 404. No records created. | Fresh database: GET list and summary both HTTP 200; list empty, all three totals 0 cents; read-only SQLite: zero invoices/payments. User confirmed browser empty state. Missing-ID 404 was not independently verified for this final demonstration run. | PASS (empty-state checks; 404 subcheck unverified) | Recording/log: empty page and 404 |
| T1 | Create INV-1001 and INV-1002 using the exact table inputs. Inspect browser Network requests, GET results, and SQLite rows. | Two POST responses are 201; JSON amounts are 60000 and 25000 cents. Two invoices, zero payments; both unpaid; summary $850.00 / $0.00 / $850.00. | User created invoices in Edge and reported S1. Independent GET list/summary: HTTP 200; exact customer names, dates, amounts 60000/25000, paid 0, full balances, both unpaid; summary 85000/0/85000 cents. SQLite: 2 invoices, 0 payments. Creation POST statuses/payloads and browser Network activity were not independently captured. | PASS (creation and stored results; POST/Network subchecks unverified) | S1: invoices/summary; request and SQLite output |
| T2 | Select INV-1001 and record 200.00 dated 2026-11-21. | One payment saved; $200.00 paid, $400.00 balance, partially paid; dated history and summary $850.00 / $200.00 / $650.00. | User reported Edge/S2. Independent list/detail/summary GETs: HTTP 200; INV-1001 paid 20000, balance 40000, partially paid; one payment dated 2026-11-21 for 20000 cents. INV-1002 unchanged. Summary 85000/20000/65000 cents; SQLite: 2 invoices, 1 payment linked to INV-1001. | PASS | S2: selected details/history and summary |
| T3 | Add 100.00 dated 2026-11-22, then 300.00 dated 2026-11-23 to INV-1001. | Intermediate summary $850.00 / $300.00 / $550.00; final summary $850.00 / $600.00 / $250.00. INV-1001 paid with zero balance; three payments displayed in date/ID server order. | User reported Edge/S3, including disabled payment entry. Independent list/detail/summary GETs: HTTP 200; INV-1001 paid 60000, balance 0, paid; dated payments 20000/10000/30000 cents in expected order. Independent sum 60000; SQLite: 2 invoices, 3 payments, all linked to INV-1001; final summary 85000/60000/25000 cents. Intermediate summary was not independently captured. | PASS (final state/history; intermediate snapshot unverified) | S3: paid status, three history rows, summary; recording |
| T4 | Try an invoice with customer name empty, invoice number INV-REQUIRED, dates 2026-11-20 / 2026-12-01, and amount 1.00. | Browser required-field feedback blocks submission. No POST, no saved invoice; two invoices/three payments and prior summary unchanged. Clear this unsaved form afterward. | User observed Edge's native required-field warning. Independent list/summary GETs: HTTP 200; only INV-1001/INV-1002; summary 85000/60000/25000 cents. SQLite: 2 invoices, 3 payments, zero INV-REQUIRED records. Browser Network panel was not independently inspected; absence of a POST was not independently verified. | PASS (required-field warning and no saved record; Network subcheck unverified) | Recording/log and Network panel |
| T5 | Select INV-1002; try payment 250.01 dated 2026-11-24. Then run the isolated overpayment API command below. | Browser blocks the one-cent overpayment without POST; direct API returns 400 with JSON error. Two invoices/three payments remain; INV-1002 unpaid with $250.00 balance; summary unchanged. | User reported Edge/S4 rejection. After checking INV-1002's actual ID and exact balance, one independent POST of 25001 cents returned HTTP 400: Payment amount cannot exceed the remaining invoice balance. Subsequent GETs returned HTTP 200; summary 85000/60000/25000 cents. SQLite records identical before/after: 2 invoices, 3 payments, zero payments for INV-1002; still unpaid with 25000 balance. Browser Network activity was not independently inspected. | PASS (browser rejection and server/data checks; browser Network subcheck unverified) | S4: rejection and unchanged balance; API/SQLite output |
| T6 | Create INV-1003 for 0.01, then record exactly 0.01 dated 2026-11-24. | Minimum positive cent accepted. Summary after creation $850.01 / $600.00 / $250.01; after payment $850.01 / $600.01 / $250.00. INV-1003 paid, zero balance. Three invoices/four payments. | User confirmed Edge display/history and disabled payment entry. Independent list/detail/summary GETs: HTTP 200; INV-1003 amount 1, paid 1, balance 0, paid; one payment dated 2026-11-24 for 1 cent. SQLite: 3 invoices, 4 payments; invoice/payment amounts both integer 1. Independent sums 85001 invoiced, 60001 paid, 25000 outstanding cents. Pre-payment summary snapshot was not independently captured. | PASS (one-cent storage and final state; intermediate snapshot unverified) | Recording, API and SQLite output |
| T8 | Stop and restart with the same DB_FILE using the procedure below; reload the browser and reselect invoices. | Three invoices/four payments persist. INV-1001 and INV-1003 paid; INV-1002 unpaid. Dates/amounts unchanged; final summary $850.01 / $600.01 / $250.00. | Independent verification: old server PID 5076 exited, port 3000 had no listener and HTTP connection was refused; restarted PID 29972 with the same existing DB_FILE. Homepage, list, both requested invoice histories, and summary returned HTTP 200. SQLite: identical 3 invoice/4 payment records, including IDs/dates/amounts; summary 85001/60001/25000 cents. User separately confirmed Edge totals, statuses, and history after reload. | PASS | Recording: stop/restart, restored history/summary; SQLite output |

S1-S4 are user-confirmed screenshots; the browser observations above are not claims that Codex independently viewed those screenshots or inspected Edge's Network panel. The recorded API/SQLite checks establish saved state, not the HTTP status of an earlier browser POST. Summary values in actual results are invoiced/paid/outstanding cents. Missing-ID 404 remains a reproducible instruction below, but no pass is claimed for that subcheck in the final demonstration run. Planned recordings/evidence descriptions are retained without claiming a recording was produced.

For screenshots S1-S4, include the test ID in each caption/filename and capture the corresponding stage before moving on. Reuse these exact inputs and stage expectations in the final report and recorded demonstration.

### Read-only checks and rejected API requests

In the second PowerShell terminal, run this at T7. ID 999999 is absent from the new empty demo database. The catch block works with Windows PowerShell's non-success HTTP exceptions and prints the actual status and available error body; a connection failure is rethrown instead of being reported as 404.

```powershell
try {
    $response = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:3000/api/invoices/999999'
    Write-Output "Unexpected HTTP status: $($response.StatusCode)"
    Write-Output $response.Content
} catch {
    if ($null -eq $_.Exception.Response) { throw }
    Write-Output "HTTP status: $([int]$_.Exception.Response.StatusCode)"
    Write-Output $_.ErrorDetails.Message
}
```

At T5, use the actual ID retrieved by invoice number rather than assuming an ID. This guard requires the expected unpaid $250 invoice. The submitted integer amount is one cent above its entire original value and must be rejected, not recorded.

```powershell
$invoices = @(Invoke-RestMethod -Uri 'http://127.0.0.1:3000/api/invoices')
$matchesForDemo = @($invoices | Where-Object { $_.invoice_number -eq 'INV-1002' })
if ($matchesForDemo.Count -ne 1) { throw 'Expected exactly one demo INV-1002.' }
$demoInvoice = $matchesForDemo[0]
if ($demoInvoice.customer_name -ne 'Harbor Bakery' -or $demoInvoice.amount_cents -ne 25000 -or $demoInvoice.balance_cents -ne 25000) {
    throw 'Unexpected demo invoice state; stop and inspect before testing.'
}
$body = @{ payment_date = '2026-11-24'; amount_cents = 25001 } | ConvertTo-Json -Compress
try {
    $response = Invoke-WebRequest -UseBasicParsing -Uri "http://127.0.0.1:3000/api/invoices/$($demoInvoice.id)/payments" -Method Post -ContentType 'application/json' -Body $body
    Write-Output "Unexpected HTTP status: $($response.StatusCode)"
    Write-Output $response.Content
} catch {
    if ($null -eq $_.Exception.Response) { throw }
    Write-Output "HTTP status: $([int]$_.Exception.Response.StatusCode)"
    Write-Output $_.ErrorDetails.Message
}
```

Expected statuses are 404 and 400 respectively; record the actual status/body. Confirm unchanged rows and totals after T5. These read-only API commands can also be used at each stage:

```powershell
Invoke-RestMethod -Uri 'http://127.0.0.1:3000/api/invoices' | ConvertTo-Json -Depth 6
Invoke-RestMethod -Uri 'http://127.0.0.1:3000/api/summary' | ConvertTo-Json
```

For direct SQLite evidence, set `DB_FILE` in the second terminal to the **exact path printed by the server terminal**, replacing the example placeholder below. Run from the repository root so Node can find better-sqlite3. This opens an existing file read-only, does not import `db.js`, and cannot initialize a missing file. Query output includes the invoice IDs referenced by payment rows.

```powershell
$env:DB_FILE = 'PASTE THE PRINTED ABSOLUTE DEMO DATABASE PATH HERE'
if (-not (Test-Path -LiteralPath $env:DB_FILE -PathType Leaf)) { throw 'Existing demo database required.' }
node -e "const Database = require('better-sqlite3'); const db = new Database(process.env.DB_FILE, { readonly: true, fileMustExist: true }); try { console.log(JSON.stringify({ invoices: db.prepare('SELECT * FROM invoices ORDER BY id').all(), payments: db.prepare('SELECT * FROM payments ORDER BY payment_date, id').all() }, null, 2)); } finally { db.close(); }"
```

### Stop, restart, and begin another clean run

For T8, press Ctrl+C in the original server terminal. Confirm the process exits and the URL no longer responds before restarting. In that same terminal, the environment variable remains set:

```powershell
Write-Output "Restarting demo database: $env:DB_FILE"
if ([string]::IsNullOrWhiteSpace($env:DB_FILE)) { throw 'Set the saved absolute demo path before restarting.' }
if (-not (Test-Path -LiteralPath $env:DB_FILE -PathType Leaf)) { throw 'The saved demo database must already exist.' }
npm.cmd start
```

Reload the browser, select INV-1001 and INV-1003 again, and verify T8's expected history/statuses and summary. Do not re-enter invoices/payments during persistence verification. If the terminal was closed, open PowerShell in the repository root and set `$env:DB_FILE` to the saved absolute demo path before running the restart block. Do not generate a new path for T8.

To begin another clean run, stop the server and repeat the unique-path startup block at the beginning of this section. This selects a different, unused demo file; no database needs to be deleted. Repeat T7 first. Retain old demo paths with their evidence notes. To return to normal application use later, stop the demo server, run `Remove-Item Env:DB_FILE -ErrorAction SilentlyContinue` in its terminal, and then `npm.cmd start`; that explicitly selects the normal database again.

### Source ZIP exclusions

The demo database lives outside the repository and must remain outside the source ZIP. Do not copy it into the project or include the TEMP directory. Reproduction uses the documented inputs above, not a populated database. Exclude the normal application database, all other local SQLite files and sidecars, `node_modules`, secrets, and real financial data. Existing Git ignore rules cover database files and dependencies, but a ZIP tool does not automatically honor `.gitignore`; inspect the archive's contents explicitly. Include source, package.json, package-lock.json, schema.sql, db.js, tests, and this README.

## Browser Invoice Creation and Listing

The page loads saved invoices with GET `/api/invoices`. Its labeled form accepts customer name, invoice number, invoice date, due date, and a U.S. dollar amount. Saving submits POST `/api/invoices` as JSON, then fetches the list again without navigating or reloading the page. The table displays customer, invoice number, invoice date, due date, original amount, total paid, remaining balance, and status returned by the API. It does not recalculate balances or use localStorage/sessionStorage.

Dollar input must contain digits and optionally one or two decimal places, such as `600`, `600.0`, or `600.00`. Surrounding whitespace and leading zeros are accepted. Commas, dollar signs, exponent notation, signs, a missing whole-dollar part (`.29`), a trailing decimal point (`1.`), and fractional cents are rejected. The range is $0.01 through $999,999,999.99.

`public/app.js` splits dollar text at the decimal point, pads fractional digits to two places, and combines dollars and cents using BigInt. `0.29` becomes exactly `29` cents; `600.00` becomes `60000`. After the range check, the integer is converted to a JSON number. There is no multiplication of floating-point dollar values. Display formatting uses integer division/remainder and digit grouping to preserve exact cents.

The interface includes loading and empty-list messages, save confirmation, server errors, and Reload invoices. HTML required fields and client money checks provide immediate validation; the server remains authoritative for dates/order and all other rules. Inputs and buttons are disabled during loading/saving. Rejected saves retain inputs. A confirmed save clears the form; if the following list refresh fails, the message explicitly says the invoice was saved. Failed reloads preserve previous rows and label them potentially out of date. After an uncertain network failure, reload before retrying a save.

Invoice text uses `textContent`. Feedback uses live status regions, fields have labels, and the table has column headers and a keyboard-focusable scrolling region. On narrow screens the form becomes one column and the table scrolls inside its panel. The payment form/history described below use the same patterns; the Financial Summary dashboard is described below.

Frontend references inspected under `C:\Users\zackj\Documents\SCHOOL\COP5818\COP5818 LECTURE MATERIAL`:

- `WEEK 4\cop-5818-week-4-guide.html`: form submission, `preventDefault`, validation, and DOM examples.
- `WEEK 5\COP5818_Week5_Expense_Tracker_App.zip`: `Week5_Expense_Tracker/public/index.html`, `styles.css`, and `script.js`.
- `WEEK 6\COP5818_Week6_Expense_Tracker_App.zip`: `Week6_Expense_Tracker/public/index.html`, `styles.css`, and `script.js`.
- `WEEK 7\COP5818_Week7_Expense_Tracker_Project.zip`: `Week7_Expense_Tracker/public/index.html`, `styles.css`, and `script.js`.

The implementation follows their semantic fields, responsive panels, event listeners, safe rendering, fetch/errors, busy state, and save feedback. Exact text-to-cent conversion replaces floating-point dollar parsing.

Run `npm run test:frontend` for nine money/payment/summary validation test groups, or `npm test` for all suites. For the final manual invoice walkthrough, use T7 and T1 in [Final Fictional Demonstration and Manual Tests](#final-fictional-demonstration-and-manual-tests).

Actual headless Chrome was tested using bundled Playwright and a separate temporary SQLite file; no browser-testing dependency was added. Checks covered initial GET/loading/empty states, form-to-API-to-SQLite creation, all table columns, required fields, invalid money without POST, duplicate/date server errors, exact $0.29 and maximum values, text-only markup rendering, refresh/network failures and recovery, persisted rows on reload, and desktop/375px layouts. Desktop/mobile screenshots were visually inspected. Other browser engines, physical mobile devices, and assistive technologies were not tested.

## Browser Simulated Payment Entry and History

In the Simulated payments and history panel, select a saved invoice. GET `/api/invoices/:id` loads its original amount, total paid, remaining balance, status, and dated payment history. History is displayed in exactly the order returned by the server, with no client sorting. An invoice without payments shows an explicit empty-history message. If there are no invoices, selection and payment entry are disabled until an invoice is created.

Enter a payment date and dollar amount, then choose Record simulated payment. The date is required; the server validates real calendar dates and requires a date on or after the invoice date. Payments after the due date remain allowed. The existing exact `dollarsToCents` helper converts the text; `paymentDollarsToCents` validates the displayed balance and compares BigInt cents, rejecting one-cent overpayments before any POST. Zero, negative, malformed, fractional-cent, over-limit dollar text, invalid balances, and fully paid invoices are rejected. The browser uses the existing invoice-sized amount limit, which covers payments against all API-created invoices.

POST `/api/invoices/:id/payments` sends only `payment_date` and integer `amount_cents`. The server's existing transaction is the authoritative overpayment check: a balance loaded earlier may be stale. No backend, schema, or financial rules were changed for this interface.

After a confirmed payment, the payment fields clear, the selected details/history are fetched again, and the main invoice list is refreshed. Confirmation states the exact payment amount. If either refresh fails, the message still says the payment was recorded and asks for reload; payment entry remains disabled if current details could not be obtained. A fully paid invoice displays zero balance and disables payment entry.

One shared busy flag disables invoice creation, payment controls, selection, and reload buttons during requests, preventing overlapping actions and duplicate clicks in this page. A failed details load disables payment entry until a successful reload. Known server validation errors retain inputs and require refreshed details before another attempt. If a POST response is lost, cannot be parsed, or is a server error, the page explicitly says the payment may have been recorded and disables further payment entry until details are refreshed. Review the returned history before deciding whether another submission is needed. There is no automatic retry. A details refresh does not prove an earlier payment was absent; there is no backend idempotency or general duplicate-payment detection.

Selected invoice data is a temporary display snapshot obtained from the API, not a client-side source of truth. Reloading the page reloads saved invoices; select the invoice again to restore its saved history and balances. Selection itself is not persisted. Reload invoice details refreshes the selected panel; Reload invoices refreshes both the main list and selected details. Customer names, invoice numbers, status, dates, amounts, and feedback are rendered using DOM/textContent operations. No client-side storage, framework, or dependency was added.

For this increment, actual examples inspected in the preferred lecture folder were `WEEK 4\cop-5818-week-4-guide.html` (submit/validation examples), and the `public/index.html`, `public/styles.css`, and `public/script.js` entries in both `WEEK 6\COP5818_Week6_Expense_Tracker_App.zip` and `WEEK 7\COP5818_Week7_Expense_Tracker_Project.zip`. The interface follows their select/field labels, DOM rendering, shared busy controls, fetch/JSON errors, and form-feedback patterns.

Frontend money tests cover partial/exact-final amounts, one-cent and maximum payments, invalid balances/amounts, fully paid invoices, and one-cent overpayments at small, normal, and maximum balances. For the final manual payment/history walkthrough, use T2, T3, T5, T6, and T8 in [Final Fictional Demonstration and Manual Tests](#final-fictional-demonstration-and-manual-tests).

Actual headless Chrome checks used bundled Playwright, the real Express app on a temporary loopback port, and an isolated temporary SQLite file. All 12 browser check groups passed: empty invoice state, preserved invoice creation, selected loading and empty history, partial payments and overlapping-submit protection, invalid/overpayment/missing-date validation, real date and stale-balance server rejections, multiple/final payments and history order, confirmed-save refresh failures, a lost response after a real successful database write, details failure/reload persistence, exact $0.29 payment, and desktop/375px layouts. SQLite rows were checked directly. Failure cases deliberately intercepted responses; normal requests reached the real API. Screenshots were visually inspected, and the temporary test data was removed. Browser tests were run as a one-off inline Node/Playwright script, not added to npm test. Other browser engines, physical mobile devices, assistive technologies, and multiple-tab duplicate submissions were not tested. Requests have no client timeout; the financial summary dashboard is documented separately below.

## Browser Financial Summary Dashboard

The Financial Summary section displays Total invoiced, Total paid, and Total outstanding from GET `/api/summary`. All three server-supplied integer-cent values are formatted with the existing exact `formatCents()` helper. The browser does not sum invoice rows or payment history, maintain financial totals, or perform floating-point dollar arithmetic.

The summary is fetched during initial application loading and refreshed after a successful invoice creation, successful simulated payment, and user-requested invoice-list reload. Reload summary requests only `/api/summary`, independently of invoice-list/details fetching. Shared busy controls prevent overlapping requests within the page. Separate endpoint responses are not one atomic snapshot of the entire interface.

Before display, `validateSummary()` requires an object with all three nonnegative safe integer cent fields. A BigInt consistency check verifies the returned outstanding value equals returned invoiced minus returned paid; this is response validation only, not a replacement for any server-supplied displayed total. Every field is validated and formatted before any existing displayed value is replaced. The dashboard supports the full API safe-integer output range, including totals larger than the per-invoice amount limit.

Initial loading uses dash placeholders rather than invented totals. A valid empty database displays $0.00 in all three fields and an explicit no-invoices message. Successful responses show Financial summary updated. Previously loaded values remain visible during refresh, with explicit potentially-outdated text and a distinct stale appearance. A failed API/network/JSON request or invalid response preserves those values and keeps the stale warning until a valid refresh succeeds. If no valid summary has ever loaded, errors state that totals are unavailable and leave the placeholders.

A confirmed invoice/payment save immediately marks old summary values potentially outdated and attempts a refresh. A summary refresh failure does not imply the write failed: confirmation still states that the invoice/payment was saved and asks for reload. An uncertain write response also marks old summary values potentially outdated. No request is automatically retried, and existing payment-history review guidance still applies. The dashboard does not poll for changes in other tabs; use Reload summary or Reload invoices for fresh data.

The semantic section has three labeled definition-list values, a Reload summary button, live loading/success/error feedback, and safe `textContent` rendering. Totals appear in three columns on desktop and one column on mobile. No charts, frameworks, dependencies, backend changes, or schema changes were added.

For this increment, the actual summary HTML/CSS, `updateSummary()`, and fetch/error examples were inspected in `public/index.html`, `public/styles.css`, and `public/script.js` inside each Week 5, Week 6, and Week 7 Expense Tracker ZIP under `C:\Users\zackj\Documents\SCHOOL\COP5818\COP5818 LECTURE MATERIAL`. Their labeled totals, grid layout, DOM text updates, and loading/error feedback were reused as patterns. Their browser-side financial calculations were not copied; this dashboard reads the existing server summary endpoint.

Run `npm run test:frontend` for nine money/payment/summary validation groups or `npm test` for the complete suite. For the final manual dashboard walkthrough, use the independently calculated stage table in [Final Fictional Demonstration and Manual Tests](#final-fictional-demonstration-and-manual-tests). Reload summary refreshes totals independently of the invoice list.

Actual headless Chrome tests used bundled Playwright with the real Express app and a separate temporary SQLite database. All 12 dashboard browser check groups passed: initial loading/error placeholders, empty zero totals, stale state during delayed post-create refresh, $200 partial and $400 final payments, multiple invoices/small cents, independent summary reload and invoice-list reload, page reload persistence, API/network/JSON failures and malformed/unsafe totals, confirmed writes with summary refresh failure, maximum-safe exact formatting, and desktop/375px layouts. Normal requests reached the real API; controlled failures and boundary payloads were intercepted only for the relevant scenarios. SQLite records were checked independently. Desktop/mobile screenshots were visually inspected; test data and screenshots were removed. Browser testing was a one-off inline Node/Playwright command, not part of npm test. Other engines, physical mobile devices, assistive technologies, and multi-tab synchronization were not tested. Existing no-timeout and payment-idempotency limitations remain.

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
| GET | `/api/summary` | `200` and exact integer-cent totals for all invoices and payments |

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

`amount_cents` is a JSON number containing an integer from `1` through `99999999999` U.S. cents, inclusive: `60000` represents $600.00, `29` represents $0.29, and `1` represents $0.01. The maximum is `99,999,999,999` cents ($999,999,999.99). One cent above the maximum (`100000000000`) is rejected with HTTP `400` without creating a record. Dollar values, numeric strings, fractional cents, and unsafe integers are not accepted. This follows the approved P1 proposal: the browser form converts dollar text to integer cents before sending JSON. There is no dollar-to-cent multiplication or rounding in this API. API and database amounts remain integer cents.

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

No invoice editing/deletion or real payment processing is included. Direct SQL still bypasses the API's calendar and request-type checks. JavaScript JSON parsing happens before validation; clients must send integer-cent JSON values rather than fractional dollar values or numeric literals that already lost precision in their client.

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

## Financial Summary API

GET `/api/summary` returns HTTP `200` and exactly these three JSON fields. For a $600 invoice with $200 paid:

```json
{
  "total_invoiced_cents": 60000,
  "total_paid_cents": 20000,
  "total_outstanding_cents": 40000
}
```

An empty database returns all three values as zero. Totals include all saved records, without date or status filters. Invoice and payment amounts are summed separately using prepared SQL, so an invoice with several payments is counted once. `total_outstanding_cents` is exactly `total_invoiced_cents - total_paid_cents`. Nothing is stored in summary columns or additional tables, and the endpoint does not change records.

One SQL statement reads both sums and integrity checks from a single database snapshot. The statement uses `safeIntegers(true)`; totals remain BigInt through subtraction. Each returned field must fit JavaScript's safe-integer range before conversion to a JSON number. There is no invoice-count limit. A valid total may be as large as `9007199254740991` cents; a larger aggregate returns HTTP `500` with `{"error":"Server error."}` rather than a rounded number. SQLite signed 64-bit `SUM` overflow also returns this error. This detects out-of-range results; it does not provide arbitrary-size totals in JSON.

The endpoint rejects inconsistent stored data: payments exceeding any individual invoice amount, even if other invoices would make the overall outstanding total positive, and orphan payments inserted outside foreign-key enforcement. Such data returns the same generic JSON `500` without altering records. The existing schema enforces positive integer amounts; this endpoint does not audit calendar dates or detect duplicate payment submissions. Existing payment retry/idempotency limitations still apply.

Independent fictional test expectations, all in cents:

| Saved state | Invoiced | Paid | Outstanding |
| --- | ---: | ---: | ---: |
| Empty | 0 | 0 | 0 |
| One $600 unpaid invoice | 60000 | 0 | 60000 |
| After a $200 payment | 60000 | 20000 | 40000 |
| Invoices $600, $250, $0.29; payments $200, $100, $150, $0.01 | 85029 | 45001 | 40028 |
| After the first invoice's final $250 payment | 85029 | 70001 | 15028 |
| After paying the remaining $150 and $0.28 | 85029 | 85029 | 0 |

For this increment, `server.js` and `public/script.js` were inspected in both the Week 6 and Week 7 Expense Tracker ZIPs under `C:\Users\zackj\Documents\SCHOOL\COP5818\COP5818 LECTURE MATERIAL`. Their `updateSummary()` functions calculate income, expenses, and the difference from saved transaction data in the browser; they do not supply this invoice summary endpoint. This project adapts that calculation pattern to server-side integer cents, using the Week 7 prepared-SQL pattern and the existing exact-integer handling.

## Automated API and Database Tests

```sh
npm test
npm run test:db
npm run test:api
npm run test:frontend
```

`npm test` runs the database, API, and frontend money suites; the other commands run one suite. Use `npm.cmd` if PowerShell blocks `npm.ps1`. API tests use Node's built-in assert/fetch tools, a loopback server on a temporary port, and a separate temporary SQLite file selected through `DB_FILE`. They verify invoice behavior and SQLite rows, rejected requests without mutation, duplicate numbers, date/type/amount validation, exact cent boundaries, parameterized SQL, unpaid/partial/paid transitions, accumulated payments, one-cent overpayments, dated history, competing requests, and persistence by reopening the file and API in a separate Node process. Summary tests verify the independent expectations above, unchanged totals after rejected payments, a fresh process reopening the database, exact safe-integer boundaries, inconsistent data, and SQLite overflow in either table. Deliberately unsafe direct-SQL fixtures reach aggregate boundaries without creating enormous numbers of invoices; these fixtures bypass the invoice API limit only inside the temporary test database. Both suites close and remove their temporary databases. No test records are added to the application database.

### Recorded final automated and fresh-copy verification

On Windows x64 with system Node.js v26.13.1 and npm 11.20.0, the complete `npm.cmd test` command exited 0: all 14 database, 44 API, and 9 frontend groups passed (67 total). These automated checks are distinct from the formal manual results above.

A new temporary source copy outside the repository included only the 13 committed submission files, verified against their Git content; no existing node_modules, databases, environment files, or Git metadata were copied. `npm.cmd ci` exited 0, installed 67 packages, and reported zero vulnerabilities. This verified environment included Visual Studio Build Tools 2022 17.14.45, MSVC v143 14.44.35207, MSBuild, and Windows SDK 10.0.26100.0. Earlier fresh installations without a usable C++ toolchain failed during node-gyp configuration under both Node 26.13.1 and the available Node 24.22.3 runtime; the Node engine requirement alone does not establish all Windows native-build prerequisites. npm emitted an install-script policy warning for better-sqlite3, but installation and all tests succeeded.

The fresh-copy tests also passed 14/44/9 with exit 0. The package-lock.json SHA-256 remained `35F9C026D306A75F0897A92A5526AC1F431E941CAF7B94B85D1DAFDDC860C7A4` before installation and after testing/startup. Without changing source, the copied server's exported Express app was started on an OS-assigned loopback port, 50793, with a new disposable DB_FILE; this avoided the normal `npm start` entry point's fixed port 3000 and preserved the running formal demo. Homepage and GET `/api/invoices` and `/api/summary` returned HTTP 200; the invoice list was `[]`, all three summary totals were 0, and a separate read-only SQLite connection confirmed zero invoices/payments. This was HTTP/SQLite verification, not another visual browser test.

The copied server was stopped and its temporary directory/database removed. The original demo server remained running with unchanged record fingerprints: 3 invoices, 4 payments, and totals 85001/60001/25000 cents. No populated database or generated submission artifacts were included in the source copy.

## Planning Sources and Assistance

The project plan follows the COP5818 P1 Project Proposal instructions and the course Expense Tracker materials. ChatGPT assisted with organizing the initial project scope and drafting this README. Any use of AI for submitted work must follow the course syllabus policy.

Codex also assisted with the Express foundation, SQLite foundation, invoice/payment APIs, calculated invoice balances, financial summary API, and browser invoice/payment forms and history, including validation, schema constraints, database setup, documentation, and automated verification.
