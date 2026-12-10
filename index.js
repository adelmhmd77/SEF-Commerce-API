
require('dotenv').config();

const dns = require('node:dns');
dns.setServers(['1.1.1.1', '8.8.8.8', '8.8.4.4']);

const express = require('express');
const path = require('node:path');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const morgan = require('morgan');
const mongoose = require("mongoose");
const connectDB = require('./DB/connection');
const { errorHandler, notFound } = require('./middleware/errorHandler');

const app = express();
const publicDirectory = path.join(__dirname, 'public');

// ======================================================
// 1. GLOBAL MIDDLEWARE
// ======================================================

if (process.env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
}

app.use(cors());

// Stripe webhook MUST receive the raw request body.
// Keep this before express.json().
app.use(
  '/payments/webhook',
  express.raw({ type: 'application/json' })
);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Static files
app.use(express.static(publicDirectory));
app.use('/public', express.static(publicDirectory));

// ======================================================
// 2. DATABASE CONNECTION
// ======================================================

// connectDB must cache its connection internally.
// This middleware connects before database-dependent routes.
app.use(async (req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (error) {
    console.error('Database connection failed:', error);

    res.status(500).json({
      success: false,
      message: 'Database connection failed'
    });
  }
});


app.get("/health/db", async (req, res) => {
  res.json({
    success: true,
    database: mongoose.connection.readyState === 1
      ? "connected"
      : "disconnected",
  });
});

// ======================================================
// 3. CUSTOM MIDDLEWARE
// ======================================================

app.use(require('./middleware/blockOwnerRole'));

// ======================================================
// 4. API ROUTES
// ======================================================

// Authentication
const authRoutes = require('./routes/auth.routes');
app.use('/auth', authRoutes);
app.use('/api/auth', authRoutes);

// Users
app.use('/users', require('./routes/user.routes'));
app.use('/api/users', require('./routes/user.routes'));

// Products
app.use('/products', require('./routes/product.routes'));
app.use('/api/products', require('./routes/product.routes'));

// Admin
app.use('/admin', require('./routes/admin.routes'));
app.use('/api/admin', require('./routes/admin.routes'));

// Carts
app.use('/carts', require('./routes/cart.routes'));
app.use('/api/carts', require('./routes/cart.routes'));

// Wishlists
app.use('/wishlists', require('./routes/wishlist.routes'));
app.use('/api/wishlists', require('./routes/wishlist.routes'));

// Orders
app.use('/orders', require('./routes/order.routes'));
app.use('/api/orders', require('./routes/order.routes'));

// Payments
app.use('/payments', require('./routes/payment.routes'));
app.use('/api/payments', require('./routes/payment.routes'));

//admin routes
app.use('/admin', require('./routes/admin.routes'));

// ======================================================
// 5. STATIC HTML PAGES
// ======================================================

app.get('/theme.css', (req, res) => {
  res.sendFile(path.join(__dirname, 'theme.css'));
});

app.get('/team', (req, res) => {
  res.sendFile(path.join(__dirname, 'team.html'));
});

app.get('/test', (req, res) => {
  res.sendFile(path.join(__dirname, 'test.html'));
});

app.get('/progress', (req, res) => {
  res.sendFile(path.join(__dirname, 'progress.html'));
});

// ======================================================
// 6. API DOCUMENTATION HOMEPAGE
// ======================================================

app.get('/', (req, res) => {
  res.status(200).send(`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>SEF Commerce API</title>
<link rel="stylesheet" href="/theme.css" />
</head>
<body>
<header class="site-header">
  <div class="nav-inner">
    <a class="brand" href="/" aria-label="SEF Commerce home">
      <span class="brand-mark">S</span>
      <span>SEF Commerce</span>
    </a>
    <nav class="site-nav" aria-label="Main navigation">
      <a href="/" aria-current="page">Overview</a>
      <a href="/progress">Progress</a>
      <a href="/team">Team</a>
      <a href="/test">API Lab</a>
    </nav>
  </div>
</header>

<main class="container">
  <header class="page-hero">
    <p class="eyebrow">A commerce platform, built together</p>
    <h1>SEF Commerce API</h1>
    <p class="subtitle">
      A complete commerce backend for discovering products,
      managing orders, and powering secure checkout.
      Browse the available routes below.
    </p>
  </header>

  <nav class="home-links" aria-label="Project pages">
    <a href="/progress">Follow the project story</a>
    <a href="/team">Meet the team</a>
    <a href="/test">Open the API lab</a>
  </nav>

  <section class="home-table" aria-label="Available API endpoints">
    <table>
      <tr><th>Method</th><th>Route</th><th>Use</th></tr>

      <tr><td class="method GET">GET</td><td><code>/</code></td><td>API documentation / health page</td></tr>

      <tr><td class="method POST">POST</td><td><code>/auth/login</code></td><td>Login</td></tr>
      <tr><td class="method POST">POST</td><td><code>/api/auth/login</code></td><td>Login alias</td></tr>
      <tr><td class="method POST">POST</td><td><code>/auth/register/send-otp</code></td><td>Send registration OTP</td></tr>
      <tr><td class="method POST">POST</td><td><code>/auth/verify-otp</code></td><td>Verify registration OTP</td></tr>
      <tr><td class="method POST">POST</td><td><code>/auth/forgot-password/send-otp</code></td><td>Send password reset OTP</td></tr>
      <tr><td class="method POST">POST</td><td><code>/auth/forgot-password/verify-otp</code></td><td>Verify password reset OTP</td></tr>
      <tr><td class="method GET">GET</td><td><code>/auth/me</code></td><td>Get current user</td></tr>
      <tr><td class="method GET">GET</td><td><code>/api/auth/me</code></td><td>Current user alias</td></tr>
      <tr><td class="method POST">POST</td><td><code>/auth/logout</code></td><td>Logout</td></tr>
      <tr><td class="method GET">GET</td><td><code>/auth/admin-test</code></td><td>Admin test</td></tr>
      <tr><td class="method GET">GET</td><td><code>/auth/change-role</code></td><td>Change role</td></tr>
      <tr><td class="method POST">POST</td><td><code>/auth/change-role</code></td><td>Change role</td></tr>

      <tr><td class="method PATCH">PATCH</td><td><code>/users/profile</code></td><td>Update own profile</td></tr>
      <tr><td class="method PATCH">PATCH</td><td><code>/users/:id/role</code></td><td>Update user role</td></tr>
      <tr><td class="method DELETE">DELETE</td><td><code>/users/:id</code></td><td>Delete user</td></tr>

      <tr><td class="method GET">GET</td><td><code>/api/wishlists/my</code></td><td>Get wishlist</td></tr>
      <tr><td class="method POST">POST</td><td><code>/api/wishlists/add/:productId</code></td><td>Add wishlist item</td></tr>
      <tr><td class="method DELETE">DELETE</td><td><code>/api/wishlists/remove/:productId</code></td><td>Remove wishlist item</td></tr>
      <tr><td class="method DELETE">DELETE</td><td><code>/api/wishlists/clear</code></td><td>Clear wishlist</td></tr>

      <tr><td class="method POST">POST</td><td><code>/api/orders</code></td><td>Create order</td></tr>

      <tr><td class="method POST">POST</td><td><code>/payments/create-intent</code></td><td>Create Stripe PaymentIntent</td></tr>
      <tr><td class="method POST">POST</td><td><code>/payments/webhook</code></td><td>Stripe webhook</td></tr>

      <tr><td class="method GET">GET</td><td><code>/products</code></td><td>List products</td></tr>
      <tr><td class="method GET">GET</td><td><code>/products/search</code></td><td>Search products</td></tr>
      <tr><td class="method GET">GET</td><td><code>/products/:id</code></td><td>Get product</td></tr>
      <tr><td class="method POST">POST</td><td><code>/products</code></td><td>Create product</td></tr>
      <tr><td class="method PUT">PUT</td><td><code>/products/update/:id</code></td><td>Update product</td></tr>
      <tr><td class="method DELETE">DELETE</td><td><code>/products/:id</code></td><td>Delete product</td></tr>

      <tr><td class="method GET">GET</td><td><code>/admin/orders</code></td><td>List orders</td></tr>
      <tr><td class="method GET">GET</td><td><code>/admin/orders/:id</code></td><td>Get order details</td></tr>
      <tr><td class="method PATCH">PATCH</td><td><code>/admin/orders/:id/status</code></td><td>Update order status</td></tr>
      <tr><td class="method GET">GET</td><td><code>/admin/carts</code></td><td>List carts</td></tr>
      <tr><td class="method GET">GET</td><td><code>/admin/wishlists</code></td><td>List wishlists</td></tr>
      <tr><td class="method GET">GET</td><td><code>/admin/wishlists/stats</code></td><td>Wishlist statistics</td></tr>
      <tr><td class="method GET">GET</td><td><code>/admin/dashboard</code></td><td>Admin dashboard</td></tr>

      <tr><td class="method GET">GET</td><td><code>/progress</code></td><td>Project progress page</td></tr>
      <tr><td class="method GET">GET</td><td><code>/team</code></td><td>Team page</td></tr>
      <tr><td class="method GET">GET</td><td><code>/test</code></td><td>API testing page</td></tr>
    </table>
  </section>
</main>

<footer class="site-footer">
  <p>SEF Commerce API · Built with Node.js, Express & MongoDB · SEF Academy 2026</p>
</footer>
</body>
</html>`);
});

// ======================================================
// 7. ERROR HANDLING
// ======================================================

app.use(notFound);
app.use(errorHandler);

// ======================================================
// 8. VERCEL EXPORT
// ======================================================

// Start a local server when running npm start.
// Vercel imports the app without starting another listener.
if (require.main === module) {
  const PORT = process.env.PORT || 5000;

  app.listen(PORT, () => {
    console.log(`SEF Commerce API running on port ${PORT}`);
  });
}

module.exports = app;