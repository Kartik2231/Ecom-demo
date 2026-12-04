import app from '../backend/app.js';

export default function handler(req, res) {
  const rewrittenUrl = new URL(req.url, 'http://vercel.local');
  const apiPath = rewrittenUrl.searchParams.get('path');

  if (!apiPath) {
    return res.status(404).json({ error: 'API route not found.' });
  }

  rewrittenUrl.searchParams.delete('path');
  req.url = `/api/${apiPath}${rewrittenUrl.search}`;
  return app(req, res);
}
