(() => {
  const cartKey = 'ecom-demo-cart';
  const sessionKey = 'ecom-demo-session-id';
  const originalSetItem = Storage.prototype.setItem;
  const sessionId = localStorage.getItem(sessionKey) || crypto.randomUUID();
  if (!localStorage.getItem(sessionKey)) originalSetItem.call(localStorage, sessionKey, sessionId);

  let ready = false;
  let queued = Promise.resolve();

  function report(message) {
    window.dispatchEvent(new CustomEvent('ecom-backend-error', { detail: message }));
  }

  async function responseJson(response) {
    const text = await response.text();
    if (!text) return {};
    try {
      return JSON.parse(text);
    } catch {
      throw new Error(`Backend returned an invalid response (${response.status}).`);
    }
  }

  function readLocalCart() {
    try {
      const items = JSON.parse(localStorage.getItem(cartKey) || '[]');
      return Array.isArray(items) ? items : [];
    } catch {
      return [];
    }
  }

  function sync(items, propagateError = false) {
    const operation = queued.then(async () => {
        const response = await fetch(`/api/cart/${encodeURIComponent(sessionId)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ items }),
        });
        const result = await responseJson(response);
        if (!response.ok) throw new Error(result.error || `Cart save failed (${response.status})`);
        window.dispatchEvent(new CustomEvent('ecom-backend-saved'));
    });
    queued = operation.catch((error) => report(`Cart could not be saved to MongoDB: ${error.message}`));
    return propagateError ? operation : queued;
  }

  Storage.prototype.setItem = function (key, value) {
    originalSetItem.call(this, key, value);
    if (this === localStorage && key === cartKey && ready) {
      let items;
      try {
        items = JSON.parse(value);
      } catch {
        report('The cart could not be saved because its data is invalid.');
        return;
      }
      if (Array.isArray(items)) sync(items);
    }
  };

  window.ecomMongoCartReady = (async () => {
    try {
      const response = await fetch(`/api/cart/${encodeURIComponent(sessionId)}`);
      const result = await responseJson(response);
      if (!response.ok) throw new Error(result.error || `Cart load failed (${response.status})`);

      if (result.items.length) {
        originalSetItem.call(localStorage, cartKey, JSON.stringify(result.items));
        window.dispatchEvent(new Event('ecom-cart-updated'));
      } else {
        sync(readLocalCart());
      }
      window.dispatchEvent(new Event('ecom-backend-ready'));
    } catch (error) {
      report(`MongoDB is unavailable; this cart cannot be persisted: ${error.message}`);
    } finally {
      ready = true;
    }
  })();

  window.ecomMongoCartSyncNow = async () => {
    await window.ecomMongoCartReady;
    await sync(readLocalCart(), true);
  };

  const checkoutForm = document.getElementById('checkout-form');
  if (checkoutForm) {
    let orderInProgress = false;
    checkoutForm.addEventListener(
      'submit',
      async (event) => {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (orderInProgress) return;
        if (!checkoutForm.reportValidity()) return;

        const feedback = document.getElementById('checkout-feedback');
        const submitButton = document.getElementById('checkout-place-order');
        const customer = Object.fromEntries(
          [...checkoutForm.querySelectorAll('[name]')].map((field) => [field.name, field.value.trim()]),
        );
        const couponCode = document.getElementById('checkout-coupon')?.value.trim().toUpperCase() || '';
        orderInProgress = true;
        if (submitButton) submitButton.disabled = true;
        if (feedback) feedback.textContent = 'Saving your order…';

        try {
          await window.ecomMongoCartReady;
          await sync(readLocalCart(), true);
          const response = await fetch('/api/orders', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              sessionId,
              customer,
              couponCode,
            }),
          });
          const result = await responseJson(response);
          if (!response.ok) throw new Error(result.error || `Order request failed (${response.status})`);

          originalSetItem.call(localStorage, cartKey, '[]');
          window.dispatchEvent(new Event('ecom-cart-updated'));
          if (feedback) feedback.textContent = `Order ${result.orderNumber} placed successfully. Total: $${result.total.toFixed(2)}.`;
        } catch (error) {
          if (feedback) feedback.textContent = `Order could not be placed: ${error.message}`;
          report(`Order could not be saved to MongoDB: ${error.message}`);
        } finally {
          orderInProgress = false;
          if (submitButton) submitButton.disabled = false;
        }
      },
      true,
    );

    checkoutForm.addEventListener(
      'click',
      (event) => {
        const orderLink = event.target.closest('a');
        if (orderLink && orderLink.textContent.includes('Place an Order')) {
          event.preventDefault();
          checkoutForm.requestSubmit();
        }
      },
      true,
    );
  }
})();
