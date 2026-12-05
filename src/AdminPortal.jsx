import { useEffect, useMemo, useState } from 'react';
import './admin-portal.css';

const reasons = [
  { value: 'defective', label: 'Product is defective' },
  { value: 'missing_item', label: 'An item is missing' },
  { value: 'not_as_described', label: 'Product does not look like the image or description' },
  { value: 'wrong_item', label: 'Wrong product was delivered' },
];

const resolutions = [
  { value: 'replacement', label: 'Replace the order', description: 'Send a replacement for the affected product.' },
  { value: 'refund', label: 'Request a refund', description: 'Record a refund request for this cancelled order.' },
  { value: 'exchange', label: 'Exchange the product', description: 'Request a different product or variant.' },
];

async function requestJson(url, options) {
  const response = await fetch(url, options);
  const text = await response.text();
  let result = {};
  if (text) {
    try {
      result = JSON.parse(text);
    } catch {
      throw new Error(`The server returned an invalid response (${response.status}).`);
    }
  }
  if (!response.ok) {
    const error = new Error(result.error || `The request failed (${response.status}).`);
    error.status = response.status;
    throw error;
  }
  return result;
}

function money(value) {
  return `$${Number(value || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function dateTime(value) {
  return new Date(value).toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function AdminOrder({ order, paymentStatus, onPaymentChange, onPaymentSave, onCancel, savingPayment }) {
  const cancelled = order.status === 'cancelled';
  return (
    <article className="admin-order">
      <header className="admin-order-header">
        <div>
          <strong>Order {order.orderNumber}</strong>
          <span>Placed {dateTime(order.createdAt)}</span>
        </div>
        <div className="admin-order-badges">
          <span className={`admin-badge ${cancelled ? 'cancelled' : 'placed'}`}>{cancelled ? 'Cancelled' : 'Placed'}</span>
          <span className={`admin-badge ${order.paymentStatus === 'paid' ? 'paid' : 'pending'}`}>
            {order.paymentStatus === 'paid' ? 'Paid' : 'Payment pending'}
          </span>
        </div>
      </header>
      <div className="admin-customer">
        <strong>{order.customer?.firstName} {order.customer?.lastName}</strong>
        <span>{order.customer?.email} · {order.customer?.phone}</span>
        <span>{[order.customer?.address1, order.customer?.address2, order.customer?.region, order.customer?.postalCode, order.customer?.country].filter(Boolean).join(', ')}</span>
      </div>
      <div className="admin-order-items">
        {order.items.map((item) => (
          <div className="admin-order-item" key={`${order.orderNumber}-${item.productId}`}>
            <img src={item.image} alt="" />
            <span>{item.name} × {item.quantity}</span>
            <strong>{money(item.price * item.quantity)}</strong>
          </div>
        ))}
      </div>
      <footer className="admin-order-footer">
        <span>Total</span>
        <strong>{money(order.total)}</strong>
      </footer>
      {cancelled ? (
        <div className="admin-cancellation-details">
          <strong>Cancelled {order.cancelledAt ? dateTime(order.cancelledAt) : ''}</strong>
          <span>Reason: {reasons.find((item) => item.value === order.cancellationReason)?.label || 'Not provided'}</span>
          <span>Resolution requested: {resolutions.find((item) => item.value === order.resolution)?.label || 'Not specified'}</span>
        </div>
      ) : (
        <div className="admin-order-actions">
          <label>
            Payment status
            <select value={paymentStatus} onChange={(event) => onPaymentChange(event.target.value)}>
              <option value="pending">Pending</option>
              <option value="paid">Paid</option>
            </select>
          </label>
          <button type="button" className="admin-button admin-button-secondary" onClick={onPaymentSave} disabled={savingPayment}>
            {savingPayment ? 'Saving…' : 'Save payment status'}
          </button>
          <button type="button" className="admin-button admin-button-danger" onClick={() => onCancel(order)}>
            Cancel order
          </button>
        </div>
      )}
    </article>
  );
}

function AdminAuthForm({ register, onSubmit, working, error }) {
  const [sendingInvite, setSendingInvite] = useState(false);
  const [inviteFeedback, setInviteFeedback] = useState('');
  const [inviteFailed, setInviteFailed] = useState(false);

  async function sendInvite(event) {
    const form = event.currentTarget.form;
    const email = String(new FormData(form).get('email') || '').trim();
    setInviteFeedback('');
    setInviteFailed(false);
    setSendingInvite(true);
    try {
      const result = await requestJson('/api/admin/auth/send-invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      setInviteFeedback(result.message);
    } catch (inviteError) {
      setInviteFeedback(inviteError.message);
      setInviteFailed(true);
    } finally {
      setSendingInvite(false);
    }
  }

  return (
    <main className="admin-auth-page">
      <section className="admin-auth-card">
        <span className="admin-eyebrow">Ecom Demo</span>
        <h1>{register ? 'Create admin account' : 'Admin login'}</h1>
        <p>{register ? 'Request the private invitation code by email before creating your admin account.' : 'Sign in to manage store orders and cancellation requests.'}</p>
        <form className="admin-form" onSubmit={onSubmit}>
          {register && (
            <label>Full name<input name="name" autoComplete="name" minLength={2} maxLength={80} required /></label>
          )}
          <label>Email address<input name="email" type="email" autoComplete="email" maxLength={254} required /></label>
          {register && (
            <button className="admin-button admin-button-secondary" type="button" onClick={sendInvite} disabled={sendingInvite}>
              {sendingInvite ? 'Sending email…' : 'Email invite code'}
            </button>
          )}
          <label>Password<input name="password" type="password" autoComplete={register ? 'new-password' : 'current-password'} minLength={register ? 8 : undefined} maxLength={128} required /></label>
          {register && (
            <label>Admin invitation code<input name="inviteCode" type="password" autoComplete="off" required /></label>
          )}
          <button className="admin-button" type="submit" disabled={working}>
            {working ? 'Please wait…' : register ? 'Create admin account' : 'Log in'}
          </button>
        </form>
        {error && <p className="admin-error" role="alert">{error}</p>}
        {inviteFeedback && <p className={inviteFailed ? 'admin-error' : 'admin-notice'} role={inviteFailed ? 'alert' : 'status'}>{inviteFeedback}</p>}
        <a className="admin-auth-switch" href={register ? '/admin' : '/admin/register'}>
          {register ? 'Already have an admin account? Log in' : 'Register with an invitation code'}
        </a>
      </section>
    </main>
  );
}

export default function AdminPortal() {
  const route = window.location.pathname;
  const registering = route === '/admin/register';
  const cancellationPage = route === '/admin/cancel';
  const query = useMemo(() => new URLSearchParams(window.location.search), []);
  const orderNumber = query.get('order') || '';
  const reason = query.get('reason') || '';
  const resolutionStep = query.get('step') === 'resolution';
  const [admin, setAdmin] = useState(null);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(!registering);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [filter, setFilter] = useState('all');
  const [paymentEdits, setPaymentEdits] = useState({});
  const [savingPayment, setSavingPayment] = useState('');
  const [selectedResolution, setSelectedResolution] = useState('');
  const [cancellationComplete, setCancellationComplete] = useState(false);

  const selectedOrder = orders.find((order) => order.orderNumber === orderNumber);

  useEffect(() => {
    if (registering) return undefined;
    let active = true;
    async function loadAdmin() {
      try {
        const result = await requestJson('/api/admin/auth/me');
        if (!active) return;
        setAdmin(result.admin);
        const orderResult = await requestJson('/api/admin/orders');
        if (active) setOrders(orderResult.orders);
      } catch (loadError) {
        if (!active) return;
        if (loadError.status !== 401) setError(loadError.message);
      } finally {
        if (active) setLoading(false);
      }
    }
    loadAdmin();
    return () => {
      active = false;
    };
  }, [registering]);

  async function submitAuth(event) {
    event.preventDefault();
    setError('');
    setWorking(true);
    const formData = new FormData(event.currentTarget);
    const body = Object.fromEntries(formData.entries());
    try {
      await requestJson(registering ? '/api/admin/auth/register' : '/api/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      window.location.assign('/admin');
    } catch (authError) {
      setError(authError.message);
      setWorking(false);
    }
  }

  async function logout() {
    setWorking(true);
    setError('');
    try {
      await requestJson('/api/admin/auth/logout', { method: 'POST' });
      window.location.assign('/admin');
    } catch (logoutError) {
      setError(logoutError.message);
      setWorking(false);
    }
  }

  async function savePayment(order) {
    const paymentStatus = paymentEdits[order.orderNumber] || order.paymentStatus || 'pending';
    setSavingPayment(order.orderNumber);
    setError('');
    setNotice('');
    try {
      const result = await requestJson(`/api/admin/orders/${encodeURIComponent(order.orderNumber)}/payment-status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paymentStatus }),
      });
      setOrders((current) => current.map((item) => item.orderNumber === order.orderNumber ? result.order : item));
      setNotice(`Payment status for ${order.orderNumber} saved as ${paymentStatus}.`);
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setSavingPayment('');
    }
  }

  function startCancellation(order) {
    window.location.assign(`/admin/cancel?order=${encodeURIComponent(order.orderNumber)}`);
  }

  function chooseReason(event) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const selectedReason = String(formData.get('reason') || '');
    if (!reasons.some((item) => item.value === selectedReason)) {
      setError('Choose a cancellation reason to continue.');
      return;
    }
    window.location.assign(
      `/admin/cancel?order=${encodeURIComponent(orderNumber)}&step=resolution&reason=${encodeURIComponent(selectedReason)}`,
    );
  }

  async function confirmCancellation(event) {
    event.preventDefault();
    setError('');
    setWorking(true);
    try {
      await requestJson(`/api/admin/orders/${encodeURIComponent(orderNumber)}/cancel`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason, resolution: selectedResolution }),
      });
      setCancellationComplete(true);
    } catch (cancelError) {
      setError(cancelError.message);
    } finally {
      setWorking(false);
    }
  }

  if (loading) {
    return <main className="admin-page"><p className="admin-muted">Loading admin dashboard…</p></main>;
  }
  if (registering) {
    return <AdminAuthForm register onSubmit={submitAuth} working={working} error={error} />;
  }
  if (!admin) {
    return <AdminAuthForm onSubmit={submitAuth} working={working} error={error} />;
  }

  if (cancellationPage) {
    const validReason = reasons.some((item) => item.value === reason);
    return (
      <main className="admin-page">
        <a className="admin-back-link" href="/admin">← Back to dashboard</a>
        <section className="admin-panel admin-cancel-panel">
          {cancellationComplete ? (
            <>
              <h1>Cancellation saved</h1>
              <p>The order has been cancelled and the {selectedResolution} request is recorded.</p>
              <a className="admin-button" href="/admin">Return to dashboard</a>
            </>
          ) : !selectedOrder ? (
            <>
              <h1>Order not found</h1>
              <p>This order is not available in the admin order list.</p>
              <a className="admin-button" href="/admin">Back to dashboard</a>
            </>
          ) : selectedOrder.status === 'cancelled' ? (
            <>
              <h1>Order already cancelled</h1>
              <p>This order has already been cancelled.</p>
              <a className="admin-button" href="/admin">Return to dashboard</a>
            </>
          ) : resolutionStep && !validReason ? (
            <>
              <h1>Cancellation reason required</h1>
              <p>Choose a reason before selecting a resolution.</p>
              <a className="admin-button" href={`/admin/cancel?order=${encodeURIComponent(orderNumber)}`}>Choose reason</a>
            </>
          ) : (
            <>
              <span className="admin-eyebrow">Order {selectedOrder.orderNumber}</span>
              <h1>{resolutionStep ? 'Choose the resolution' : 'Why is this order being cancelled?'}</h1>
              {resolutionStep ? (
                <p className="admin-muted">Reason: {reasons.find((item) => item.value === reason)?.label}</p>
              ) : (
                <p className="admin-muted">Select a reason, then choose replacement, refund, or exchange.</p>
              )}
              {!resolutionStep ? (
                <form className="admin-choice-form" onSubmit={chooseReason}>
                  {reasons.map((item) => (
                    <label className="admin-choice" key={item.value}>
                      <input type="radio" name="reason" value={item.value} required />
                      <span>{item.label}</span>
                    </label>
                  ))}
                  <button className="admin-button" type="submit">Continue</button>
                </form>
              ) : (
                <form className="admin-choice-form" onSubmit={confirmCancellation}>
                  {resolutions.map((item) => (
                    <label className="admin-choice admin-choice-detail" key={item.value}>
                      <input
                        type="radio"
                        name="resolution"
                        value={item.value}
                        checked={selectedResolution === item.value}
                        onChange={(event) => setSelectedResolution(event.target.value)}
                        required
                      />
                      <span><strong>{item.label}</strong><small>{item.description}</small></span>
                    </label>
                  ))}
                  <button className="admin-button admin-button-danger" type="submit" disabled={working || !selectedResolution}>
                    {working ? 'Saving…' : 'Confirm cancellation'}
                  </button>
                </form>
              )}
            </>
          )}
          {error && <p className="admin-error" role="alert">{error}</p>}
        </section>
      </main>
    );
  }

  const visibleOrders = orders.filter((order) => (
    filter === 'all'
    || (filter === 'pending' && (order.paymentStatus || 'pending') === 'pending')
    || (filter === 'cancelled' && order.status === 'cancelled')
  ));
  const latestOrders = visibleOrders.slice(0, 3);
  const olderOrders = visibleOrders.slice(3);

  return (
    <main className="admin-page">
      <header className="admin-header">
        <div>
          <span className="admin-eyebrow">Ecom Demo · Admin</span>
          <h1>Orders dashboard</h1>
          <p>Signed in as {admin.name} ({admin.email})</p>
        </div>
        <button className="admin-button admin-button-secondary" type="button" onClick={logout} disabled={working}>Log out</button>
      </header>
      {error && <p className="admin-error" role="alert">{error}</p>}
      {notice && <p className="admin-notice" role="status">{notice}</p>}
      <nav className="admin-filters" aria-label="Filter orders">
        {[
          ['all', `All orders (${orders.length})`],
          ['pending', `Payment pending (${orders.filter((order) => (order.paymentStatus || 'pending') === 'pending').length})`],
          ['cancelled', `Cancelled (${orders.filter((order) => order.status === 'cancelled').length})`],
        ].map(([value, label]) => (
          <button type="button" key={value} className={filter === value ? 'active' : ''} onClick={() => setFilter(value)}>{label}</button>
        ))}
      </nav>
      {visibleOrders.length === 0 ? (
        <section className="admin-panel admin-empty">
          <h2>No orders found</h2>
          <p>{filter === 'all' ? 'New customer orders will appear here.' : 'There are no orders in this status.'}</p>
        </section>
      ) : (
        <>
          <section className="admin-order-group">
            <h2>Latest orders</h2>
            {latestOrders.map((order) => (
              <AdminOrder
                key={order.orderNumber}
                order={order}
                paymentStatus={paymentEdits[order.orderNumber] ?? order.paymentStatus ?? 'pending'}
                onPaymentChange={(value) => setPaymentEdits((current) => ({ ...current, [order.orderNumber]: value }))}
                onPaymentSave={() => savePayment(order)}
                onCancel={startCancellation}
                savingPayment={savingPayment === order.orderNumber}
              />
            ))}
          </section>
          {olderOrders.length > 0 && (
            <section className="admin-order-group">
              <h2>Older orders</h2>
              {olderOrders.map((order) => (
                <AdminOrder
                  key={order.orderNumber}
                  order={order}
                  paymentStatus={paymentEdits[order.orderNumber] ?? order.paymentStatus ?? 'pending'}
                  onPaymentChange={(value) => setPaymentEdits((current) => ({ ...current, [order.orderNumber]: value }))}
                  onPaymentSave={() => savePayment(order)}
                  onCancel={startCancellation}
                  savingPayment={savingPayment === order.orderNumber}
                />
              ))}
            </section>
          )}
        </>
      )}
      <p className="admin-payment-note">Payment status is managed manually; no payment gateway is connected.</p>
    </main>
  );
}
