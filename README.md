# SalonBook Server

Express REST API for SalonBook. It serves services, appointments, users, image uploads, Stripe Checkout and verified payment webhooks.

- **Live website:** https://salonbook-client-silk.vercel.app/
- **Client repository:** https://github.com/tniha10/salonbook-client
- **Server repository:** https://github.com/tniha10/salonbook-server

## Features

- Public service listing with search, category filter and price sorting
- Admin service create, update, delete and active/inactive control
- Appointment booking with duplicate active-slot prevention
- Customer appointment history and cancellation
- Admin appointment status management
- User listing, blocking and role enforcement
- Whitelisted profile updates for name, phone and image
- ImgBB image upload with the API key kept on the server
- Stripe Checkout session creation
- Stripe webhook verification with payment records written only after signature verification
- Admin dashboard statistics

## Tech stack

- Node.js 18 or later and Express 5
- MongoDB with Mongoose
- `jose` for Better Auth JWT verification through JWKS
- Stripe SDK
- CORS and environment-based configuration

## Project structure

```text
src/
  server.js             # App entry point and route mounting
  config/               # MongoDB connection
  middleware/           # JWT, role and blocked-user checks
  models/               # Users, services, appointments, transactions
  routes/               # API route modules
scripts/
  seed-services.js      # Seeds at least six active services
```

## Getting started

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create your local environment file from `.env.example`:

   ```bash
   cp .env.example .env
   ```

   On Windows PowerShell, use `copy .env.example .env` instead.

   Set these variables locally:

   - `PORT` - server port
   - `MONGODB_URI` - your MongoDB connection string
   - `MONGODB_DB_NAME` - database name
   - `CLIENT_URL` - full deployed/local client origin
   - `AUTH_BASE_URL` - must exactly match the client's `BETTER_AUTH_URL`
   - `IMGBB_API_KEY` - ImgBB API key
   - `STRIPE_SECRET_KEY` - Stripe secret key
   - `STRIPE_WEBHOOK_SECRET` - Stripe endpoint signing secret

   Use the exact same `MONGODB_URI` and `MONGODB_DB_NAME` values in both projects; the client's Better Auth/admin script and the server API read and write the same database.

   Never commit `.env` or any real key. Only `.env.example` is tracked.

3. Seed the services collection:

   ```bash
   npm run seed
   ```

4. Start the API:

   ```bash
   npm run dev
   ```

   The default base URL is `http://localhost:5000`.

## Available scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Start with nodemon |
| `npm start` | Start in production mode |
| `npm run seed` | Seed active services |

## Main endpoints

| Method | Endpoint | Access | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Health check |
| `GET` | `/api/services` | Public | List/filter services |
| `GET` | `/api/services/:id` | Public | Service details |
| `POST` | `/api/admin/services` | Admin | Create service |
| `PUT` | `/api/admin/services/:id` | Admin | Update service |
| `PATCH` | `/api/admin/services/:id/status` | Admin | Change active status |
| `DELETE` | `/api/admin/services/:id` | Admin | Delete service |
| `GET` | `/api/customer/stats` | Customer | Customer dashboard counts |
| `GET` | `/api/appointments/me` | Customer | My appointments |
| `POST` | `/api/appointments` | Customer | Book appointment |
| `PATCH` | `/api/appointments/me/:id/cancel` | Customer | Cancel appointment |
| `GET` | `/api/appointments` | Admin | All appointments |
| `PATCH` | `/api/admin/appointments/:id/confirm` | Admin | Confirm appointment |
| `PATCH` | `/api/admin/appointments/:id/cancel` | Admin | Cancel appointment |
| `GET` | `/api/users/me` | Any user | Load own profile |
| `PATCH` | `/api/users/me` | Any user | Update own profile |
| `GET` | `/api/users/admin` | Admin | List customers |
| `GET` | `/api/users/admin/:id` | Admin | Load a customer by ID |
| `PATCH` | `/api/users/admin/:id/block` | Admin | Block/unblock customer |
| `POST` | `/api/uploads/image` | Any user | Upload base64 image to ImgBB |
| `POST` | `/api/payments/checkout` | Customer | Create Stripe Checkout session |
| `GET` | `/api/payments/session/:id` | Customer | Read Stripe session status |
| `GET` | `/api/payments/me` | Customer | Payment history |
| `POST` | `/api/payments/webhook` | Stripe | Verified webhook endpoint |
| `GET` | `/api/admin/transactions` | Admin | All payment records |
| `GET` | `/api/admin/stats` | Admin | Dashboard numbers |

## Authentication

Protected endpoints expect:

```text
Authorization: Bearer <Better Auth JWT>
```

The server fetches public keys from `${AUTH_BASE_URL}/api/auth/jwks`, verifies the token issuer and audience, then loads the current user from MongoDB to enforce the latest role and blocked status. Role and blocked flags in an old JWT cannot be trusted.

User IDs are stored as strings in the `users` collection because the client's Better Auth config uses a string ID generator. Keep that config unchanged after accounts are created.

## Stripe webhook setup

Expose `POST /api/payments/webhook` to Stripe and subscribe to:

- `checkout.session.completed`
- `checkout.session.async_payment_succeeded`
- `checkout.session.async_payment_failed`
- `checkout.session.expired`

Use `STRIPE_WEBHOOK_SECRET` for endpoint signature verification. The raw request body is handled before `express.json()` so Stripe signatures remain valid.

Only this webhook writes `paymentStatus: "paid"` and creates transaction records. Client pages never update payment status.

## Deployment

Deploy this folder as its own Node service on Render, Railway, Fly.io or a similar host.

1. Add every variable from `.env.example` in the host's environment settings.
2. Set `CLIENT_URL` to the deployed Next.js client origin.
3. Set `AUTH_BASE_URL` to the same value as the client's `BETTER_AUTH_URL`.
4. Start with `npm start`.
5. Seed services against the production database using `npm run seed` or a secure one-off job.
6. Add the deployed webhook URL in Stripe and copy its signing secret into `STRIPE_WEBHOOK_SECRET`.
7. Verify CORS, JWT verification, uploads, checkout redirect and webhook writes after deployment.

## Notes

- Database values are lowercase: `active`/`inactive`, `pending`/`confirmed`/`cancelled`, `unpaid`/`paid`.
- The server does not serve static frontend files; point the client's `NEXT_PUBLIC_API_URL` at this API.
- Keep secrets in the hosting provider, never in source control.
