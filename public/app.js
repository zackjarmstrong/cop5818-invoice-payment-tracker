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
  let busy = false;

  function showMessage(element, text, type = '') {
    element.textContent = text;
    element.className = `message ${type}`;
  }

  function setBusy(value) {
    busy = value;
    for (const control of form.querySelectorAll('input, button')) control.disabled = value;
    reloadButton.disabled = value;
    form.setAttribute('aria-busy', String(value));
  }

  async function requestJson(url, options) {
    const response = await fetch(url, options);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || `Request failed (HTTP ${response.status}).`);
    return data;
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

  async function loadInvoices() {
    section.setAttribute('aria-busy', 'true');
    emptyState.hidden = true;
    showMessage(listMessage, 'Loading invoices…');
    try {
      const invoices = await requestJson('/api/invoices');
      if (!Array.isArray(invoices)) throw new Error('Expected an invoice list.');
      renderInvoices(invoices);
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
    try { await loadInvoices(); }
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
      form.reset();
      showMessage(formMessage, `Invoice ${invoice.invoice_number} saved.`, 'success');
      const refreshed = await loadInvoices();
      if (!refreshed) showMessage(formMessage, 'Invoice saved, but the list could not refresh. Use Reload invoices.', 'success');
    } catch (error) {
      showMessage(formMessage, `Save was not confirmed: ${error.message} Reload invoices before retrying if the connection failed.`, 'error');
    } finally {
      setBusy(false);
    }
  });

  reloadButton.addEventListener('click', reloadInvoices);
  reloadInvoices();
}

if (typeof document !== 'undefined') initializePage();
// Allow exact money functions to be tested with Node without loading a DOM.
if (typeof module !== 'undefined' && module.exports) module.exports = { dollarsToCents, formatCents };
