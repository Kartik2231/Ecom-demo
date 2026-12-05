import { useEffect, useState } from 'react';
import './auth.css';

async function readResponse(response) {
  const text = await response.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`The server returned an invalid response (${response.status}).`);
  }
}

export default function AuthPage({ route }) {
  const mode = route === '/register' ? 'register' : 'login';
  const [checkingSession, setCheckingSession] = useState(true);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(
    mode === 'login' && new URLSearchParams(window.location.search).has('registered')
      ? 'Account created successfully. Log in with your new account.'
      : '',
  );

  useEffect(() => {
    let active = true;

    async function checkSession() {
      try {
        const response = await fetch('/api/auth/me');
        if (response.ok) {
          if (!active) return;
          window.location.replace('/');
        }
        if (response.status !== 401 && !response.ok) {
          const result = await readResponse(response);
          throw new Error(result.error || 'Could not verify your account.');
        }
      } catch (sessionError) {
        if (active) setError(sessionError.message);
      } finally {
        if (active) setCheckingSession(false);
      }
    }

    checkSession();
    return () => {
      active = false;
    };
  }, []);

  async function submitForm(event) {
    event.preventDefault();
    setError('');
    setNotice('');
    const formData = new FormData(event.currentTarget);
    const email = String(formData.get('email') || '').trim();
    const password = String(formData.get('password') || '');
    const payload = { email, password };

    if (mode === 'register') {
      payload.name = String(formData.get('name') || '').trim();
      if (password !== formData.get('confirmPassword')) {
        setError('Passwords do not match.');
        return;
      }
    }

    setWorking(true);
    try {
      const response = await fetch(`/api/auth/${mode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const result = await readResponse(response);
      if (!response.ok) throw new Error(result.error || 'The request could not be completed.');

      if (mode === 'register') {
        window.location.assign('/login?registered=1');
      } else {
        window.location.assign('/');
      }
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setWorking(false);
    }
  }

  return (
    <main className="auth-page">
      <a className="auth-home-link" href="/">← Back to store</a>
      <section className="auth-card" aria-labelledby="auth-title">
        <a className="auth-brand" href="/" aria-label="Ecom home">
          <img src="/assets/logo.svg" alt="Ecom" />
        </a>

        <h1 id="auth-title">{mode === 'register' ? 'Create your account' : 'Welcome back'}</h1>
        <p className="auth-subtitle">
          {mode === 'register'
            ? 'Register first, then log in to your account.'
            : 'Log in with the account you registered.'}
        </p>

        {checkingSession ? <p className="auth-muted">Checking your account…</p> : (
          <form className="auth-form" onSubmit={submitForm}>
            {mode === 'register' && (
              <label>
                Full name
                <input name="name" type="text" autoComplete="name" minLength={2} maxLength={80} required />
              </label>
            )}
            <label>
              Email address
              <input name="email" type="email" autoComplete="email" maxLength={254} required />
            </label>
            <label>
              Password
              <input
                name="password"
                type="password"
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                minLength={mode === 'register' ? 8 : undefined}
                maxLength={128}
                required
              />
            </label>
            {mode === 'register' && (
              <label>
                Confirm password
                <input name="confirmPassword" type="password" autoComplete="new-password" minLength={8} maxLength={128} required />
              </label>
            )}
            <button className="auth-submit" type="submit" disabled={working}>
              {working ? 'Please wait…' : mode === 'register' ? 'Create account' : 'Log in'}
            </button>
          </form>
        )}

        {notice && <p className="auth-notice" role="status">{notice}</p>}
        <p className="auth-switch">
          {mode === 'register' ? 'Already registered?' : 'No account yet?'}{' '}
          <a href={mode === 'register' ? '/login' : '/register'}>
            {mode === 'register' ? 'Log in' : 'Create an account'}
          </a>
        </p>

        {error && <p className="auth-error" role="alert">{error}</p>}
      </section>
    </main>
  );
}
