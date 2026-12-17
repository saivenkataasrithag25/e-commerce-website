# NORTHSTAR – Premium General Store

Full-stack storefront built with Node.js, Express, MongoDB Atlas, vanilla HTML/CSS/JavaScript, cookie-based authentication, an admin dashboard, MongoDB transactions, and Razorpay test checkout.

## 1. Requirements

- Node.js 20 or newer
- MongoDB Atlas cluster (a replica-set-enabled Atlas cluster is required for transactions)
- Razorpay account with **Test Mode** API keys

## 2. Install

Open PowerShell in the `general-store-ecommerce` project folder:

```powershell
npm install
```

The project now includes `helmet`, `express-rate-limit`, `express-validator`, and `razorpay` dependencies. Do not copy `node_modules` from the old ZIP.

## 3. Environment variables

The upgraded ZIP intentionally does not contain `.env`. Create a root-level `.env` file beside `package.json` by copying `.env.example`.

Set these values:

```env
PORT=5000
NODE_ENV=development
MONGO_URI=your_mongodb_atlas_connection_string
JWT_SECRET=replace_with_a_long_random_secret_at_least_32_characters
FRONTEND_URL=http://localhost:5000
RAZORPAY_KEY_ID=rzp_test_your_key_id
RAZORPAY_KEY_SECRET=your_test_key_secret
```

- Keep the MongoDB URI private.
- Generate a long random JWT secret locally. Never use the example value.
- Get Razorpay keys from Razorpay Dashboard → Account & Settings → API Keys while **Test Mode** is enabled. Test keys usually start with `rzp_test_`.
- Never put the Razorpay secret in frontend JavaScript.
- Do not commit `.env` to GitHub.

If you already have a local `.env`, keep it and add only the two Razorpay variables. Do not replace your real MongoDB URI with the example.

## 4. Create the first admin account

Admin registration is intentionally not available on the public registration form. Create the first administrator from your own computer.

In PowerShell, temporarily set the admin details (choose your own values):

```powershell
$env:ADMIN_NAME="Store Administrator"
$env:ADMIN_EMAIL="your-admin-email@example.com"
$env:ADMIN_PASSWORD="Choose-A-Strong-Password-Here"
npm run create-admin
Remove-Item Env:ADMIN_NAME
Remove-Item Env:ADMIN_EMAIL
Remove-Item Env:ADMIN_PASSWORD
```

Use a unique email and a password of at least 12 characters. The script refuses to create another admin if one already exists. It also refuses to promote an existing customer account.

## 5. Add or update sample products

```powershell
npm run seed
```

The updated seed script inserts or updates the eight sample products by name. It does not delete unrelated products. It will overwrite the seeded fields (including stock) for those eight matching sample product names.

## 6. Start NORTHSTAR

```powershell
npm run dev
```

Open:

- Store: http://localhost:5000
- Admin dashboard: http://localhost:5000/admin
- Health check: http://localhost:5000/api/health

Log in to the store using the admin email/password you created. The Admin link appears for admin accounts.

## 7. Features

### Customer
- Register and login
- JWT stored in an HTTP-only cookie (not localStorage)
- Logout
- Browse, search, filter, and sort products
- Cart remains in localStorage on this browser
- Cash on Delivery
- Razorpay test checkout
- Order history

### Admin
- Protected admin dashboard
- Add, edit, and delete products
- View customer orders
- Update order status

### Security and data integrity
- Password hashing with bcrypt
- Role checks on admin APIs
- HTTP-only authentication cookie
- Helmet security headers
- Login/register rate limiting and general API rate limiting
- Input validation and server-side price calculation
- MongoDB transaction for order creation and stock deduction
- Razorpay signature verification on the backend
- Abandoned/closed pending Razorpay checkout reservations are released when the next Razorpay order or order-history request runs (after 20 minutes)

## 8. Important notes

- MongoDB transactions require a replica set. MongoDB Atlas supports this; a standalone local MongoDB server may not.
- Razorpay is configured for test mode only when you use `rzp_test_` credentials. No real payment should be collected in test mode.
- Test payment success is confirmed by a server-side HMAC signature check. Never trust a frontend success message alone.
- A payment callback can be interrupted by a browser/network issue. For a real production launch, configure Razorpay webhooks and reconcile pending payments server-to-server.
- This sample uses same-origin frontend/backend and `SameSite=Lax` cookies. If you deploy frontend and backend on different sites, cookie/CORS/CSRF settings must be deliberately redesigned; do not simply loosen them.
- Before production, also configure HTTPS, a strict production CORS origin, CSRF/origin protection as appropriate, monitoring, backups, webhook reconciliation, and order-refund/cancellation workflows.
- Admin order status changes do not issue refunds. Do not mark paid online orders as refunded manually without processing the refund through Razorpay.