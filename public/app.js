function dollarsToCents(value) {
  if (typeof value !== 'string' || !/^\d+(?:\.\d{1,2})?$/.test(value.trim())) {
    throw new Error('Enter a dollar amount using digits and at most two decimal places, such as 600.00.');
  }
  const [dollars, fraction = ''] = value.trim().split('.');
  const cents = BigInt(dollars) * 100n + BigInt(fraction.padEnd(2, '0'));
  if (cents < 1n || cents > 99999999999n) {
    throw new Error('Invoice amount must be between $0.01 and $999,999,999.99.');
  }
  return Number(cents);
}

function formatCents(cents) {
  if (!Number.isSafeInteger(cents) || cents < 0) {
    throw new Error('The server returned an invalid monetary amount.');
  }
  const value = BigInt(cents);
  const dollars = (value / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `$${dollars}.${(value % 100n).toString().padStart(2, '0')}`;
}

function paymentDollarsToCents(value, balanceCents) {
  if (!Number.isSafeInteger(balanceCents) || balanceCents < 0) {
    throw new Error('Reload invoice details to obtain a valid remaining balance.');
  }
  if (balanceCents === 0) throw new Error('This invoice is fully paid. No further payments are allowed.');
  const cents = dollarsToCents(value);
  if (BigInt(cents) > BigInt(balanceCents)) {
    throw new Error('Payment amount cannot exceed the displayed remaining balance.');
  }
  return cents;
}

function validateSummary(summary) {
  if (!summary || typeof summary !== 'object' || Array.isArray(summary)) {
    throw new Error('The server returned an invalid financial summary.');
  }
  for (const field of ['total_invoiced_cents', 'total_paid_cents', 'total_outstanding_cents']) {
    if (!Number.isSafeInteger(summary[field]) || summary[field] < 0) {
      throw new Error('Summary totals must be nonnegative safe integer cents.');
    }
  }
  // Check the server response; never derive displayed totals from browser invoices.
  if (BigInt(summary.total_outstanding_cents) !== BigInt(summary.total_invoiced_cents) - BigInt(summary.total_paid_cents)) {
    throw new Error('The server returned inconsistent financial summary totals.');
  }
  return summary;
}

function initializePage() {
  const form = document.getElementById('invoice-form');
  const customerInput = document.getElementById('customer-name');
  const numberInput = document.getElementById('invoice-number');
  const dateInput = document.getElementById('invoice-date');
  const dueInput = document.getElementById('due-date');
  const amountInput = document.getElementById('invoice-amount');
  const formMessage = document.getElementById('form-message');
  const listMessage = document.getElementById('list-message');
  const emptyState = document.getElementById('empty-state');
  const table = document.getElementById('invoice-table-container');
  const rows = document.getElementById('invoice-list');
  const reloadButton = document.getElementById('reload-invoices');
  const section = document.getElementById('invoices-section');
  const invoiceSelect = document.getElementById('payment-invoice');
  const detailsButton = document.getElementById('reload-invoice-details');
  const detailsMessage = document.getElementById('details-message');
  const details = document.getElementById('selected-invoice-details');
  const paymentForm = document.getElementById('payment-form');
  const paymentFields = document.getElementById('payment-fields');
  const paymentDate = document.getElementById('payment-date');
  const paymentAmount = document.getElementById('payment-amount');
  const paymentMessage = document.getElementById('payment-message');
  const paymentState = document.getElementById('payment-state');
  const history = document.getElementById('payment-history');
  const historyContainer = document.getElementById('payment-history-container');
  const noPayments = document.getElementById('no-payments');
  const summarySection = document.getElementById('summary-section');
  const summaryMessage = document.getElementById('summary-message');
  const summaryButton = document.getElementById('reload-summary');
  const summaryInvoiced = document.getElementById('summary-invoiced');
  const summaryPaid = document.getElementById('summary-paid');
  const summaryOutstanding = document.getElementById('summary-outstanding');
  let busy = false;
  let hasSummary = false;
  let selectedInvoice = null;
  let paymentNeedsReview = false;

  function showMessage(element, text, type = '') {
    element.textContent = text;
    element.className = `message ${type}`;
  }

  function setBusy(value) {
    busy = value;
    for (const control of form.querySelectorAll('input, button')) control.disabled = value;
    reloadButton.disabled = value;
    summaryButton.disabled = value;
    form.setAttribute('aria-busy', String(value));
    paymentForm.setAttribute('aria-busy', String(value));
    updatePaymentControls();
  }

  function updatePaymentControls() {
    invoiceSelect.disabled = busy || invoiceSelect.options.length <= 1;
    detailsButton.disabled = busy || !invoiceSelect.value;
    paymentFields.disabled = busy || !selectedInvoice || selectedInvoice.balance_cents === 0 || paymentNeedsReview;
    paymentState.textContent = paymentNeedsReview
      ? 'Payment may have been recorded. Reload invoice details and review history before deciding whether to submit again.'
      : !selectedInvoice ? 'Choose an invoice and load current details before entering a payment.'
      : selectedInvoice.balance_cents === 0 ? 'This invoice is fully paid. No further payments are allowed.'
      : `Remaining balance: ${formatCents(selectedInvoice.balance_cents)}. The server checks the balance again when saving.`;
  }

  async function requestJson(url, options) {
    const response = await fetch(url, options);
    const data = await response.json();
    if (!response.ok) {
      const error = new Error(data.error || `Request failed (HTTP ${response.status}).`);
      error.status = response.status;
      throw error;
    }
    return data;
  }

  function markSummaryOutdated() {
    summarySection.dataset.state = hasSummary ? 'stale' : 'unavailable';
    showMessage(summaryMessage, hasSummary
      ? 'Previously displayed totals may be outdated. Use Reload summary to refresh.'
      : 'Summary totals are unavailable. Use Reload summary to load them.', 'error');
  }

  async function loadSummary() {
    summarySection.setAttribute('aria-busy', 'true');
    summarySection.dataset.state = hasSummary ? 'stale' : 'loading';
    showMessage(summaryMessage, hasSummary
      ? 'Refreshing financial summary… Previously displayed totals may be outdated.'
      : 'Loading financial summary…');
    try {
      const summary = validateSummary(await requestJson('/api/summary'));
      // Validate and format every value before replacing any displayed total.
      const values = [summary.total_invoiced_cents, summary.total_paid_cents, summary.total_outstanding_cents].map(formatCents);
      summaryInvoiced.textContent = values[0];
      summaryPaid.textContent = values[1];
      summaryOutstanding.textContent = values[2];
      hasSummary = true;
      summarySection.dataset.state = 'current';
      showMessage(summaryMessage, summary.total_invoiced_cents === 0
        ? 'No invoices yet. All summary totals are $0.00.' : 'Financial summary updated.', 'success');
      return true;
    } catch (error) {
      summarySection.dataset.state = hasSummary ? 'stale' : 'unavailable';
      showMessage(summaryMessage, `Could not load financial summary: ${error.message} ${hasSummary
        ? 'Previously displayed totals may be outdated.' : 'No summary totals are available.'} Use Reload summary to retry.`, 'error');
      return false;
    } finally {
      summarySection.setAttribute('aria-busy', 'false');
    }
  }

  function renderInvoices(invoices) {
    const fragment = document.createDocumentFragment();
    for (const invoice of invoices) {
      const row = document.createElement('tr');
      const values = [invoice.customer_name, invoice.invoice_number, invoice.invoice_date, invoice.due_date,
        formatCents(invoice.amount_cents), formatCents(invoice.total_paid_cents), formatCents(invoice.balance_cents), invoice.status];
      values.forEach((value, index) => {
        const cell = document.createElement('td');
        if (index >= 4 && index <= 6) cell.className = 'money';
        if (index === 7) {
          const status = document.createElement('span');
          status.className = 'status';
          status.dataset.status = invoice.status;
          status.textContent = value;
          cell.append(status);
        } else cell.textContent = value;
        row.append(cell);
      });
      fragment.append(row);
    }
    rows.replaceChildren(fragment);
    emptyState.hidden = invoices.length !== 0;
    table.hidden = invoices.length === 0;
  }

  function populateInvoiceOptions(invoices) {
    const previous = invoiceSelect.value;
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = invoices.length ? 'Choose an invoice' : 'No invoices available — create one above';
    invoiceSelect.replaceChildren(placeholder);
    for (const invoice of invoices) {
      const option = document.createElement('option');
      option.value = String(invoice.id);
      option.textContent = `${invoice.invoice_number} — ${invoice.customer_name}`;
      invoiceSelect.append(option);
    }
    if (invoices.some((invoice) => String(invoice.id) === previous)) invoiceSelect.value = previous;
    else {
      selectedInvoice = null;
      details.hidden = true;
      showMessage(detailsMessage, invoices.length ? 'Choose an invoice to view details and history.' : 'No invoices available. Create an invoice above.');
    }
    updatePaymentControls();
  }

  async function loadSelectedInvoice() {
    selectedInvoice = null;
    details.hidden = true;
    updatePaymentControls();
    if (!invoiceSelect.value) {
      showMessage(detailsMessage, 'Choose an invoice to view details and history.');
      return false;
    }
    document.getElementById('payment-section').setAttribute('aria-busy', 'true');
    showMessage(detailsMessage, 'Loading invoice details and payment history…');
    try {
      const invoice = await requestJson(`/api/invoices/${invoiceSelect.value}`);
      if (!Array.isArray(invoice.payments)) throw new Error('Expected payment history.');
      document.getElementById('selected-invoice-label').textContent = `${invoice.invoice_number} — ${invoice.customer_name}`;
      document.getElementById('selected-original').textContent = formatCents(invoice.amount_cents);
      document.getElementById('selected-paid').textContent = formatCents(invoice.total_paid_cents);
      document.getElementById('selected-balance').textContent = formatCents(invoice.balance_cents);
      document.getElementById('selected-status').textContent = invoice.status;
      const fragment = document.createDocumentFragment();
      for (const payment of invoice.payments) {
        const row = document.createElement('tr');
        const dateCell = document.createElement('td');
        dateCell.textContent = payment.payment_date;
        const amountCell = document.createElement('td');
        amountCell.className = 'money';
        amountCell.textContent = formatCents(payment.amount_cents);
        row.append(dateCell, amountCell);
        fragment.append(row);
      }
      history.replaceChildren(fragment);
      noPayments.hidden = invoice.payments.length !== 0;
      historyContainer.hidden = invoice.payments.length === 0;
      details.hidden = false;
      selectedInvoice = invoice;
      paymentNeedsReview = false;
      showMessage(detailsMessage, 'Invoice details and payment history loaded.');
      return true;
    } catch (error) {
      showMessage(detailsMessage, `Could not load invoice details: ${error.message} Use Reload invoice details to retry.`, 'error');
      return false;
    } finally {
      document.getElementById('payment-section').setAttribute('aria-busy', 'false');
      updatePaymentControls();
    }
  }

  async function loadInvoices() {
    section.setAttribute('aria-busy', 'true');
    emptyState.hidden = true;
    showMessage(listMessage, 'Loading invoices…');
    try {
      const invoices = await requestJson('/api/invoices');
      if (!Array.isArray(invoices)) throw new Error('Expected an invoice list.');
      renderInvoices(invoices);
      populateInvoiceOptions(invoices);
      showMessage(listMessage, `Loaded ${invoices.length} invoice${invoices.length === 1 ? '' : 's'}.`);
      return true;
    } catch (error) {
      showMessage(listMessage, `Could not load invoices: ${error.message} Use Reload invoices to retry. Previously loaded rows, if any, may be out of date.`, 'error');
      return false;
    } finally {
      section.setAttribute('aria-busy', 'false');
    }
  }

  async function reloadInvoices() {
    if (busy) return;
    setBusy(true);
    try {
      await loadInvoices();
      if (invoiceSelect.value) {
        const needsReview = paymentNeedsReview;
        const loaded = await loadSelectedInvoice();
        if (needsReview && loaded) showMessage(paymentMessage, 'History refreshed. Review saved payments before deciding whether to submit again.');
      }
      await loadSummary();
    }
    finally { setBusy(false); }
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (busy) return;
    let invoice;
    try {
      if (!customerInput.value.trim() || !numberInput.value.trim()) {
        throw new Error('Enter a nonblank customer name and invoice number.');
      }
      invoice = {
        customer_name: customerInput.value.trim(),
        invoice_number: numberInput.value.trim(),
        invoice_date: dateInput.value,
        due_date: dueInput.value,
        amount_cents: dollarsToCents(amountInput.value)
      };
    } catch (error) {
      showMessage(formMessage, error.message, 'error');
      return;
    }
    setBusy(true);
    showMessage(formMessage, 'Saving invoice…');
    try {
      await requestJson('/api/invoices', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(invoice)
      });
      markSummaryOutdated();
      form.reset();
      showMessage(formMessage, `Invoice ${invoice.invoice_number} saved.`, 'success');
      const refreshed = await loadInvoices();
      if (invoiceSelect.value) await loadSelectedInvoice();
      const summaryLoaded = await loadSummary();
      if (!refreshed || !summaryLoaded) showMessage(formMessage, 'Invoice saved, but some information could not refresh. Use Reload invoices or Reload summary.', 'success');
    } catch (error) {
      if (!error.status || error.status >= 500) markSummaryOutdated();
      showMessage(formMessage, `Save was not confirmed: ${error.message} Reload invoices before retrying if the connection failed.`, 'error');
    } finally {
      setBusy(false);
    }
  });

  invoiceSelect.addEventListener('change', async () => {
    if (busy) return;
    paymentForm.reset();
    showMessage(paymentMessage, '');
    setBusy(true);
    try { await loadSelectedInvoice(); }
    finally { setBusy(false); }
  });

  detailsButton.addEventListener('click', async () => {
    if (busy) return;
    const needsReview = paymentNeedsReview;
    setBusy(true);
    try {
      const loaded = await loadSelectedInvoice();
      if (needsReview && loaded) showMessage(paymentMessage, 'History refreshed. Review saved payments before deciding whether to submit again.');
    } finally { setBusy(false); }
  });

  paymentForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (busy) return;
    let payment;
    try {
      if (!selectedInvoice || paymentNeedsReview) throw new Error('Reload invoice details and review history before submitting a payment.');
      if (!paymentDate.value) throw new Error('Enter a payment date.');
      payment = {
        payment_date: paymentDate.value,
        amount_cents: paymentDollarsToCents(paymentAmount.value, selectedInvoice.balance_cents)
      };
    } catch (error) {
      showMessage(paymentMessage, error.message, 'error');
      return;
    }
    const id = selectedInvoice.id;
    setBusy(true);
    showMessage(paymentMessage, 'Recording simulated payment…');
    try {
      await requestJson(`/api/invoices/${id}/payments`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payment)
      });
      markSummaryOutdated();
      paymentForm.reset();
      const detailsLoaded = await loadSelectedInvoice();
      const listLoaded = await loadInvoices();
      const summaryLoaded = await loadSummary();
      const text = `Simulated payment of ${formatCents(payment.amount_cents)} recorded.`;
      showMessage(paymentMessage, detailsLoaded && listLoaded && summaryLoaded ? text
        : `${text} Some information could not refresh. Reload invoice details, the invoice list, or the summary.`, 'success');
    } catch (error) {
      // A lost response or server failure does not establish that no write occurred.
      paymentNeedsReview = !error.status || error.status >= 500;
      if (paymentNeedsReview) markSummaryOutdated();
      selectedInvoice = null;
      showMessage(paymentMessage, paymentNeedsReview
        ? `Payment was not confirmed: ${error.message} It may have been recorded. Reload invoice details and review history before deciding whether to submit again.`
        : `Payment rejected: ${error.message} Reload invoice details before trying again.`, 'error');
    } finally { setBusy(false); }
  });

  summaryButton.addEventListener('click', async () => {
    if (busy) return;
    setBusy(true);
    try { await loadSummary(); }
    finally { setBusy(false); }
  });

  reloadButton.addEventListener('click', reloadInvoices);
  reloadInvoices();
}

if (typeof document !== 'undefined') initializePage();
// Allow exact money functions to be tested with Node without loading a DOM.
if (typeof module !== 'undefined' && module.exports) module.exports = { dollarsToCents, formatCents, paymentDollarsToCents, validateSummary };
