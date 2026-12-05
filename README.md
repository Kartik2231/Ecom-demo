# Ecom Demo

React storefront with an Express API and MongoDB storage. Existing storefront pages, styles, and images are retained.

## Requirements

- Node.js 20 or newer
- A MongoDB Atlas cluster and database user

## Run locally (Windows PowerShell)

From this directory:

```powershell
npm install
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm run dev
```

Before starting the app, replace the placeholders in `MONGODB_URI` in `.env` with the connection string from Atlas. Use `ecom-demo` as the database name. In Atlas, create a database user and allow your current IP address under Network Access. URL-encode special characters in the database user's password.

Open http://127.0.0.1:5173. The `dev` script starts both Vite and the Express API and connects to Atlas. The first successful connection seeds the product catalog, which creates the database if it does not exist.

To use MongoDB Atlas or another MongoDB server, set `MONGODB_URI` in `.env`.

The API seeds the existing five storefront products and their price offers in MongoDB. Cart contents are saved per browser session, and checkout creates an order using server-side product prices before clearing the cart. The `SAVE10` demo coupon applies a 10% discount.

## User accounts

Customers can register at `/register` and then log in at `/login`. Passwords are stored as scrypt hashes, and successful logins create an HTTP-only session cookie backed by MongoDB.

The private admin dashboard is at `/admin`. Configure `ADMIN_EMAIL` and the `SMTP_*` settings in `.env`. For Gmail, use `smtp.gmail.com`, port `587`, and a Google App Password rather than your regular account password. Open `/admin/register`, enter the configured admin email, select **Email invite code**, then use the one-time code delivered to that inbox within 15 minutes. The invitation email is only sent to `ADMIN_EMAIL`. Admin accounts use a separate login and session from customer accounts. The dashboard lists latest and older orders, shows pending payments and cancellation details, and lets admins update payment status or record a cancellation reason and replacement, refund, or exchange request. Payment status is manual because no payment gateway is connected; refund selections do not issue payments automatically.

Set a strong `MONGODB_URI` in Vercel Project Settings for production. Configure `ADMIN_INVITE_CODE` there as well before creating production admin accounts.

## Production

```powershell
npm run build
$env:NODE_ENV = "production"
npm start
```

The Express server serves the built React app and API on port 3001.

## Deploy to Vercel

The root `api/index.js` function routes Vercel `/api/*` requests into the existing Express API. `vercel.json` sends app routes to `index.html` so direct visits and refreshes on nested React routes work. Add `MONGODB_URI` in Vercel **Project Settings → Environment Variables** for Production (and Preview if used), using your Atlas URI with the `ecom-demo` database name. Configure `ADMIN_EMAIL` and `SMTP_*` there if admin invitation email is needed. Do not rely on the local `.env` file in a Vercel deployment. Redeploy after setting the variable and pushing the Vercel config/API changes.

## Verify

```powershell
npm test
npm run build
```
