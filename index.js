require('dotenv').config(); // must be first

const dns = require('node:dns');
dns.setServers(['1.1.1.1', '8.8.8.8', '8.8.4.4']);

const express = require('express');
const path = require('node:path');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const morgan = require('morgan');

const connectDB = require('./DB/connection');
const { errorHandler, notFound } = require('./middleware/errorHandler');

const app = express();
const publicDirectory = path.join(__dirname, 'public');


app.use(cors());

// Stripe webhook must receive the raw body before express.json().
app.use(
  '/payments/webhook',
  express.raw({ type: 'application/json' })
);

// Parse JSON requests after the Stripe webhook raw-body middleware.
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(publicDirectory));
app.use('/public', express.static(publicDirectory));

app.use(require('./middleware/blockOwnerRole'));

app.use('/users', require('./routes/user.routes'));
app.use('/auth', require('./routes/auth.routes'));
app.use('/products', require("./routes/product.routes"));
app.use('/admin', require("./routes/admin.routes"));

app.get('/theme.css', (req, res) => {
  res.sendFile(path.join(__dirname, 'theme.css'));
});

// Team page
app.get('/team', (req, res) => {
  res.sendFile(path.join(__dirname, 'team.html'));
});

// Test page
app.get('/test', (req, res) => {
  res.sendFile(path.join(__dirname, 'test.html'));
});

// Progress page
app.get('/progress', (req, res) => {
  res.sendFile(path.join(__dirname, 'progress.html'));
});

if (process.env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
}

// Health route (API docs page)
app.get('/', (req, res) => {
  res.status(200).send(`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>SEF Commerce API</title>
<link rel="stylesheet" href="theme.css" />
</head>
<body>
<header class="site-header">
  <div class="nav-inner">
    <a class="brand" href="/" aria-label="SEF Commerce home"><span class="brand-mark">S</span><span>SEF Commerce</span></a>
    <nav class="site-nav" aria-label="Main navigation">
      <a href="/" aria-current="page">Overview</a><a href="/progress">Progress</a><a href="/team">Team</a><a href="/test">API Lab</a>
    </nav>
  </div>
</header>
<main class="container">
  <header class="page-hero">
    <p class="eyebrow">A commerce platform, built together</p>
    <h1>SEF Commerce API</h1>
    <p class="subtitle">A complete commerce backend for discovering products, managing orders, and powering secure checkout. Browse the available routes below.</p>
  </header>
  <nav class="home-links" aria-label="Project pages">
    <a href="/progress">Follow the project story</a><a href="/team">Meet the team</a><a href="/test">Open the API lab</a>
  </nav>
  <section class="home-table" aria-label="Available API endpoints">
<table>
<tr><th>Method</th><th>Route</th><th>Use</th></tr>
<tr><td class="method GET">GET</td><td><code>http://localhost:5000/</code></td><td>Health check / this page</td></tr>
<tr><td class="method POST">POST</td><td><code>http://localhost:5000/auth/login</code> <code>http://localhost:5000/api/auth/login</code></td><td>Login user, returns auth cookie/token</td></tr>
<tr><td class="method POST">POST</td><td><code>http://localhost:5000/auth/register/send-otp</code></td><td>Send OTP to email for registration</td></tr>
<tr><td class="method POST">POST</td><td><code>http://localhost:5000/auth/verify-otp</code> <code>http://localhost:5000/auth/register/verify-otp</code></td><td>Verify OTP and complete registration</td></tr>
<tr><td class="method POST">POST</td><td><code>http://localhost:5000/auth/forgot-password/send-otp</code></td><td>Send OTP for password reset</td></tr>
<tr><td class="method POST">POST</td><td><code>http://localhost:5000/auth/forgot-password/verify-otp</code></td><td>Verify OTP and reset password</td></tr>
<tr><td class="method GET">GET</td><td><code>http://localhost:5000/auth/me</code> <code>http://localhost:5000/api/auth/me</code></td><td>Get current authenticated user</td></tr>
<tr><td class="method POST">POST</td><td><code>http://localhost:5000/auth/me</code></td><td>Get current authenticated user</td></tr>
<tr><td class="method POST">POST</td><td><code>http://localhost:5000/auth/logout</code></td><td>Logout user</td></tr>
<tr><td class="method GET">GET</td><td><code>http://localhost:5000/auth/admin-test</code></td><td>Admin-only test route</td></tr>
<tr><td class="method GET">GET</td><td><code>http://localhost:5000/auth/change-role</code></td><td>Change user role</td></tr>
<tr><td class="method POST">POST</td><td><code>http://localhost:5000/auth/change-role</code></td><td>Change user role</td></tr>
<tr><td class="method PATCH">PATCH</td><td><code>http://localhost:5000/users/profile</code></td><td>Update own profile (protected)</td></tr>
<tr><td class="method PATCH">PATCH</td><td><code>http://localhost:5000/users/:id/role</code></td><td>Update a user's role (owner account)</td></tr>
<tr><td class="method DELETE">DELETE</td><td><code>http://localhost:5000/users/:id</code></td><td>Delete a user (owner account)</td></tr>
<tr><td class="method GET">GET</td><td><code>http://localhost:5000/api/wishlists/my</code></td><td>Get logged-in user's wishlist</td></tr>
<tr><td class="method POST">POST</td><td><code>http://localhost:5000/api/wishlists/add/:productId</code></td><td>Add product to wishlist</td></tr>
<tr><td class="method DELETE">DELETE</td><td><code>http://localhost:5000/api/wishlists/remove/:productId</code></td><td>Remove product from wishlist</td></tr>
<tr><td class="method DELETE">DELETE</td><td><code>http://localhost:5000/api/wishlists/clear</code></td><td>Clear entire wishlist</td></tr>
<tr><td class="method POST">POST</td><td><code>http://localhost:5000/api/orders</code></td><td>Create order from cart (protected)</td></tr>
<tr><td class="method POST">POST</td><td><code>http://localhost:5000/payments/create-intent</code></td><td>Create Stripe PaymentIntent (protected)</td></tr>
<tr><td class="method POST">POST</td><td><code>http://localhost:5000/payments/webhook</code></td><td>Stripe webhook (no auth)</td></tr>
<tr><td class="method GET">GET</td><td><code>http://localhost:5000/products</code></td><td>List active products (public)</td></tr>
<tr><td class="method GET">GET</td><td><code>http://localhost:5000/products/search</code></td><td>Advanced product search (public)</td></tr>
<tr><td class="method GET">GET</td><td><code>http://localhost:5000/products/:id</code></td><td>Get product by ID (public)</td></tr>
<tr><td class="method POST">POST</td><td><code>http://localhost:5000/products</code></td><td>Create product (admin, multipart)</td></tr>
<tr><td class="method PUT">PUT</td><td><code>http://localhost:5000/products/update/:id</code></td><td>Update product (admin, multipart)</td></tr>
<tr><td class="method DELETE">DELETE</td><td><code>http://localhost:5000/products/:id</code></td><td>Delete product (admin)</td></tr>
<tr><td class="method GET">GET</td><td><code>http://localhost:5000/admin/orders</code></td><td>List orders with filters (admin)</td></tr>
<tr><td class="method GET">GET</td><td><code>http://localhost:5000/admin/orders/:id</code></td><td>Get order details (admin)</td></tr>
<tr><td class="method PATCH">PATCH</td><td><code>http://localhost:5000/admin/orders/:id/status</code></td><td>Update order status (admin)</td></tr>
<tr><td class="method GET">GET</td><td><code>http://localhost:5000/admin/carts</code></td><td>List carts with items (admin)</td></tr>
<tr><td class="method GET">GET</td><td><code>http://localhost:5000/admin/wishlists</code></td><td>List wishlists (admin)</td></tr>
<tr><td class="method GET">GET</td><td><code>http://localhost:5000/admin/wishlists/stats</code></td><td>Top 10 wishlisted products (admin)</td></tr>
<tr><td class="method GET">GET</td><td><code>http://localhost:5000/admin/dashboard</code></td><td>Admin dashboard stats (admin)</td></tr>
<tr><td class="method GET">GET</td><td><code>http://localhost:5000/progress</code></td><td>Project progress page</td></tr>
<tr><td class="method GET">GET</td><td><code>http://localhost:5000/test</code></td><td>API testing page for frontend</td></tr>
</table>
  </section>
</main>
<footer class="site-footer"><p>SEF Commerce API · Built with Node.js, Express & MongoDB · SEF Academy 2026</p></footer>
</body>
</html>`);
});

app.use('/carts', require('./routes/cart.routes'));
app.use('/carts', require('./routes/cart.routes'));
app.use('/wishlists', require('./routes/wishlist.routes'));
app.use('/wishlists', require('./routes/wishlist.routes'));
app.use('/orders', require('./routes/order.routes'));
app.use('/orders', require('./routes/order.routes'));
app.use('/payments', require('./routes/payment.routes'));
app.use('/users', require('./routes/user.routes'));
app.use('/auth', require('./routes/auth.routes'));
app.use('/products', require('./routes/product.routes'));
app.use('/api/products', require('./routes/product.routes'));
app.use('/admin', require('./routes/admin.routes'));
app.use('/payments', require('./routes/payment.routes'));
app.use('/api/', require('./routes/auth.routes'));

app.use(notFound);      // 404 handler
app.use(errorHandler);  // must be last

// const PORT = process.env.PORT || 5000;

// const start = async () => {
//   await connectDB();

//   app.listen(PORT, () => {
//     console.log(`Server running on port ${PORT}`);
//   });
// };

// start();


module.exports = app; // useful for Vercel / testing 