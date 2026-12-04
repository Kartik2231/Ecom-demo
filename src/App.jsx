import { createElement, useEffect, useState } from 'react';
import parse, { attributesToProps, domToReact } from 'html-react-parser';

const pages = {
  '/': 'welcome',
  '/shop': 'shop',
  '/shop-grid': 'shop-grid',
  '/checkout': 'checkout',
  '/product': 'single-product',
  '/shop-compare': 'shop-compare',
  '/shop-wishlist': 'shop-wishlist',
  '/shop-grid-2': 'shop-grid2',
  '/shop-vendor': 'shop-vendor',
  '/about-us': 'about-us',
  '/contact-us': 'contact-us',
  '/career': 'career',
  '/terms-conditions': 'terms-conditions',
  '/blogs': 'blogs',
  '/404-page': '404-page',
};

function showBackendError(message) {
  window.dispatchEvent(new CustomEvent('ecom-backend-error', { detail: message }));
}

const parseOptions = {
  replace(node) {
    if (node.type !== 'tag' || !node.attribs) return undefined;
    const attributes = { ...node.attribs };
    const clickAction = attributes.onclick?.replaceAll('\\/', '/');
    const checkoutCountry = node.name === 'select' && attributes.id === 'checkout-country';
    if (
      !clickAction
      && !('inert' in attributes)
      && !(node.name === 'option' && 'selected' in attributes)
      && !checkoutCountry
    ) {
      return undefined;
    }

    delete attributes.onclick;
    if (node.name === 'option') delete attributes.selected;
    const props = attributesToProps(attributes);
    if ('inert' in attributes) props.inert = true;
    if (checkoutCountry) props.defaultValue = '';
    if (clickAction === 'window.scrollTo({top: 0, behavior: \'smooth\'})') {
      props.onClick = () => window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (clickAction === 'window.sliderAction.prev()') {
      props.onClick = () => window.sliderAction?.prev();
    } else if (clickAction === 'window.sliderAction.next()') {
      props.onClick = () => window.sliderAction?.next();
    } else if (clickAction === 'toggleFilter(this)') {
      props.onClick = (event) => window.toggleFilter?.(event.currentTarget);
    }

    return createElement(node.name, props, domToReact(node.children, parseOptions));
  },
};

function appendScript(scriptData) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    Object.entries(scriptData.attributes || {}).forEach(([name, value]) => {
      script.setAttribute(name, value);
    });

    if (scriptData.src) {
      script.src = scriptData.src;
      script.async = false;
      script.onload = resolve;
      script.onerror = () => reject(new Error(`Could not load ${scriptData.src}`));
    } else {
      script.textContent = scriptData.content;
      resolve();
    }

    document.body.appendChild(script);
  });
}

export default function App() {
  const [page, setPage] = useState(null);
  const [error, setError] = useState('');
  const route = window.location.pathname.replace(/\/+$/, '') || '/';
  const pageName = pages[route] || '404-page';

  useEffect(() => {
    const handleBackendError = (event) => setError(event.detail);
    const handleBackendReady = () => setError('');
    window.addEventListener('ecom-backend-error', handleBackendError);
    window.addEventListener('ecom-backend-ready', handleBackendReady);
    return () => {
      window.removeEventListener('ecom-backend-error', handleBackendError);
      window.removeEventListener('ecom-backend-ready', handleBackendReady);
    };
  }, []);

  useEffect(() => {
    let active = true;

    async function loadPage() {
      try {
        const response = await fetch(`/pages/${pageName}.json`);
        if (!response.ok) throw new Error(`Page request failed (${response.status})`);
        const content = await response.json();
        if (!active) return;
        document.title = content.title || 'Ecom Demo';
        document.body.className = content.bodyClass || '';
        setPage(content);
      } catch (loadError) {
        if (active) setError(`Unable to load this page: ${loadError.message}`);
      }
    }

    loadPage();
    return () => {
      active = false;
      document.body.className = '';
    };
  }, [pageName]);

  useEffect(() => {
    if (!page) return undefined;
    let active = true;
    const injectedScripts = [];

    async function initializePage() {
      try {
        await appendScript({ src: '/js/mongo-cart-sync.js' });
        injectedScripts.push(document.body.lastElementChild);
        if (window.ecomMongoCartReady) await window.ecomMongoCartReady;

        for (const scriptData of page.scripts || []) {
          if (!active) return;
          await appendScript(scriptData);
          injectedScripts.push(document.body.lastElementChild);
        }

        if (!active) return;
        document.dispatchEvent(new Event('DOMContentLoaded', { bubbles: true }));
        window.dispatchEvent(new Event('load'));
      } catch (scriptError) {
        showBackendError(`A page script could not start: ${scriptError.message}`);
      }
    }

    initializePage();
    return () => {
      active = false;
      injectedScripts.forEach((script) => script?.remove());
      window.ecomMongoCartReady = undefined;
      window.ECOM_PRODUCTS = undefined;
    };
  }, [page]);

  return (
    <>
      {error && (
        <div
          role="status"
          style={{
            position: 'fixed',
            right: 12,
            bottom: 12,
            zIndex: 10050,
            maxWidth: 420,
            padding: '12px 16px',
            borderRadius: 6,
            background: '#8b2635',
            color: '#fff',
            font: '14px DM Sans, sans-serif',
          }}
        >
          {error}
        </div>
      )}
      {page ? <div>{parse(page.html, parseOptions)}</div> : (
        <main aria-live="polite" style={{ padding: 32, fontFamily: 'DM Sans, sans-serif' }}>
          Loading…
        </main>
      )}
    </>
  );
}
