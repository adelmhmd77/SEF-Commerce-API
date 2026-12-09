# SEF Commerce API

A full-featured RESTful e-commerce API built with Node.js, Express, and MongoDB. It covers the complete lifecycle of an online store from user registration and product management to cart, orders, payments, and an admin dashboard.

Built by an 11-member team as part of the **SEF Academy** 4-week backend training program.

---

## Table of Contents

1. [Project Overview](#project-overview)
2. [Tech Stack](#tech-stack)
3. [Prerequisites](#prerequisites)
4. [Installation](#installation)
5. [Environment Variables](#environment-variables)
6. [Database Configuration](#database-configuration)
7. [Running the Server](#running-the-server)
8. [API Endpoints](#api-endpoints)
9. [Authentication](#authentication)
10. [Postman Collection](#postman-collection)
11. [Architecture](#architecture)
12. [Team](#team)

---

## Project Overview

The SEF Commerce API is a production-style backend built from scratch over a 4-week training program. It implements REST API design, MongoDB schema design with Mongoose, JWT authentication, Cloudinary image uploads, atomic Mongoose transactions, Stripe payments with webhooks, automated emails, and MongoDB aggregation-based analytics.

---

## Tech Stack

| Technology | Purpose |
|---|---|
| Node.js | Server-side JavaScript runtime |
| Express | Web framework - routing, middleware, error handling |
| MongoDB | NoSQL document database |
| Mongoose | ODM - schemas, models, validation, hooks, methods |
| JWT | Stateless authentication tokens |
| bcryptjs | Secure password hashing |
| Cloudinary | Cloud-based image storage and delivery |
| Multer | Middleware for handling multipart/form-data |
| Nodemailer | Transactional email delivery |
| Joi | Request validation |
| Slugify | URL-friendly product slugs |
| dotenv | Load environment variables |
| cors | Cross-Origin Resource Sharing |
| cookie-parser | Parse cookies |
| morgan | Request logging |

---

## Prerequisites

Before you begin, ensure you have the following installed:

- **Node.js** (v16 or higher)
- **npm** or **yarn**
- **MongoDB Atlas** account (or local MongoDB instance)
- **Cloudinary** account (for image uploads)
- **Stripe** account (test keys for payment testing)
- **Mailtrap** or SMTP email service (for OTP and order emails)
- **Postman** (for API testing)

---

## Installation

### 1. Clone the repository

```bash
git clone https://github.com/adelmhmd77/SEF-Commerce-API.git
cd SEF-Commerce-API
git checkout dev
```

### 2. Install dependencies

```bash
npm install
```

### 3. Set up environment variables

Create a `.env` file in the project root:

Add your own values to the `.env` file. See the [Environment Variables](#environment-variables) section below.

### 4. Configure MongoDB

- Create a MongoDB Atlas cluster at [mongodb.com](https://www.mongodb.com/cloud/atlas)
- Add your IP address to the Network Access whitelist (or use 0.0.0.0/0 for development)
- Create a database user and note the connection string
- Add the connection string to `MONGO_URI` in your `.env` file

### 5. Configure Cloudinary

- Create a Cloudinary account at [cloudinary.com](https://cloudinary.com)
- Get your Cloud Name, API Key, and API Secret from the dashboard
- Add them to your `.env` file

### 6. Configure Stripe

- Create a Stripe account at [stripe.com](https://stripe.com)
- Get your test secret key from the Stripe dashboard
- Add it to `STRIPE_SECRET_KEY` in your `.env` file
- For webhook testing, install the Stripe CLI and run:
  ```bash
  stripe listen --forward-to localhost:5000/payments/webhook
  ```
- Add the webhook signing secret to `STRIPE_WEBHOOK_SECRET`

### 7. Configure Email

- Set up an email service (Gmail SMTP, Mailtrap, or other SMTP provider)
- Add `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USER`, and `EMAIL_PASS` to your `.env` file
- For Gmail, use an App Password instead of your regular password

---

## Environment Variables

Create a `.env` file with the following variables (replace with your own values):

```env
# Server
PORT=5000
NODE_ENV=development

# Database
MONGO_URI=mongodb+srv://<user>:<pass>@cluster.mongodb.net/ecommerce

# JWT
JWT_SECRET=your_super_secret_key
JWT_EXPIRE=7d

# Cloudinary
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret

# Email (Nodemailer SMTP)
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_USER=your_email@gmail.com
EMAIL_PASS=your_app_password

# Stripe
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
```

**Important:** Never commit your `.env` file to Git. It is already in `.gitignore`.

---

## Database Configuration

The application uses MongoDB with Mongoose ODM. Six models are defined:

| Model | Purpose |
|---|---|
| User | Customers and admins with hashed passwords, OTP verification |
| Product | Product details, images, pricing, inventory, reviews |
| Order | Customer purchases with shipping, payment, status lifecycle |
| Cart | Shopping cart with stock reservation and coupon support |
| Wishlist | User's saved products |
| OTP | Temporary verification codes for registration and password reset |

Ensure your MongoDB Atlas cluster allows connections from your IP address before starting the server.

---

## Running the Server

### Development mode

```bash
npm run dev
```

The server will start on `http://localhost:5000` (or the port specified in `PORT`).

### Production mode

```bash
npm start
```

### Health check

Visit `http://localhost:5000/` to verify the API is running.

### Project progress page

Visit `http://localhost:5000/progress` to view the project completion status.

### Team page

Visit `http://localhost:5000/team` to view the team members.

---

## API Endpoints

### Authentication (`/auth`)

| Method | Endpoint | Description | Auth |
|---|---|---|---|
| POST | `/auth/register/send-otp` | Send registration OTP to email | Public |
| POST | `/auth/verify-otp` | Verify OTP and activate account | Public |
| POST | `/auth/login` | Login and receive JWT | Public |
| POST | `/auth/logout` | Logout user | User |
| POST | `/auth/forgot-password/send-otp` | Send password reset OTP | Public |
| POST | `/auth/forgot-password/verify-otp` | Reset password using OTP | Public |
| GET | `/auth/me` | Get current authenticated user | User |

### Users (`/users`)

| Method | Endpoint | Description | Auth |
|---|---|---|---|
| POST | `/users/add` | Add new user | Admin |
| GET | `/users/all` | Get all users with pagination | Admin |
| GET | `/users/:id` | Get single user | Admin |
| PATCH | `/users/profile` | Update own profile | User |
| PATCH | `/users/change-password` | Change password | User |
| PATCH | `/users/:id` | Update user data | Owner |
| PATCH | `/users/:id/role` | Update user role | Owner |
| DELETE | `/users/:id` | Delete user | Owner |

### Products (`/products`)

| Method | Endpoint | Description | Auth |
|---|---|---|---|
| GET | `/products` | List active products with filters | Public |
| GET | `/products/search` | Advanced product search | Public |
| GET | `/products/:id` | Get single product | Public |
| POST | `/products` | Create product (multipart, images) | Admin |
| PUT | `/products/update/:id` | Update product with image management | Admin |
| DELETE | `/products/:id` | Delete product and images | Admin |

### Cart (`/api/carts`)

| Method | Endpoint | Description | Auth |
|---|---|---|---|
| GET | `/api/carts` | Get user cart | User |
| POST | `/api/carts/items` | Add item to cart | User |
| PATCH | `/api/carts/items` | Update cart item quantity | User |
| DELETE | `/api/carts/items/:productId` | Remove item from cart | User |
| POST | `/api/carts/coupon` | Apply discount coupon | User |
| DELETE | `/api/carts/coupon` | Remove applied coupon | User |
| DELETE | `/api/carts/clear` | Clear cart and restore stock | User |

### Wishlist (`/api/wishlists`)

| Method | Endpoint | Description | Auth |
|---|---|---|---|
| GET | `/api/wishlists/my` | Get user wishlist | User |
| POST | `/api/wishlists/add/:productId` | Add product to wishlist | User |
| DELETE | `/api/wishlists/remove/:productId` | Remove product from wishlist | User |
| DELETE | `/api/wishlists/clear` | Clear entire wishlist | User |

### Orders (`/api/orders`)

| Method | Endpoint | Description | Auth |
|---|---|---|---|
| POST | `/api/orders` | Create order from cart (transaction) | User |
| GET | `/api/orders/my` | Get user orders with pagination | User |
| GET | `/api/orders/my/:id` | Get single order details | User |
| PATCH | `/api/orders/my/:id/cancel` | Cancel order (restores stock) | User |

### Payments (`/payments`)

| Method | Endpoint | Description | Auth |
|---|---|---|---|
| POST | `/payments/create-intent` | Create Stripe PaymentIntent | User |
| POST | `/payments/webhook` | Stripe webhook (raw body) | Public |

### Admin (`/admin`)

| Method | Endpoint | Description | Auth |
|---|---|---|---|
| GET | `/admin/orders` | List orders with filters and pagination | Admin |
| GET | `/admin/orders/:id` | Get full order details | Admin |
| PATCH | `/admin/orders/:id/status` | Update order status | Admin |
| GET | `/admin/carts` | List carts with items | Admin |
| GET | `/admin/wishlists` | List user wishlists | Admin |
| GET | `/admin/wishlists/stats` | Top 10 most wishlisted products | Admin |
| GET | `/admin/dashboard` | Admin dashboard statistics | Admin |

---

## Authentication

Protected routes require a JWT token in the Authorization header:

```
Authorization: Bearer <your_jwt_token>
```

1. Register a user via `POST /auth/register/send-otp`
2. Verify the OTP via `POST /auth/verify-otp`
3. Login via `POST /auth/login` to receive a JWT token
4. Include the token in the `Authorization` header for all protected routes
5. Admin routes require `role: "admin"`; Owner routes require the account to be the owner

---

## Postman Collection

### Importing the Collection

1. Open Postman
2. Click **Import**
3. Select either:
   - `docs/postman_collection.json`
   - `docs/postman_collection_task40.json`
4. The collection will import with all Phase 3 endpoints organized into folders

### Collection Variables

The collection uses the following variables:

| Variable | Description | Example Value |
|---|---|---|
| `baseUrl` | The API base URL | `http://localhost:5000` |
| `token` | JWT authentication token (set after login) | (leave empty initially) |
| `userId` | User ID for user-specific endpoints | (leave empty initially) |
| `productId` | Product ID for product-specific endpoints | (leave empty initially) |
| `orderId` | Order ID for order-specific endpoints | (leave empty initially) |

### Recommended Testing Order

1. **Auth**: Register → Verify OTP → Login (save the token to `{{token}}`)
2. **Users**: Add users, view profile, change password
3. **Products**: Create products, list products, get single product
4. **Cart**: Add items, apply coupon, view cart
5. **Wishlist**: Add products to wishlist
6. **Orders**: Create order from cart
7. **Payments**: Create payment intent (for Stripe orders)
8. **Admin**: Access admin endpoints with an admin token

---

## Architecture

The project follows the MVC (Model-View-Controller) pattern:

```
SEF-Commerce-API/
├── config/           # Cloudinary configuration
├── controllers/      # Business logic for each resource
├── DB/               # MongoDB connection
├── middleware/       # Auth guard, role check, upload, validation, error handling
├── models/           # Mongoose schemas and models
├── routes/           # Express route definitions
├── utils/            # Email sending, Cloudinary upload, token generation
├── validation/       # Joi request validation schemas
├── docs/             # Postman collection
├── index.js          # Application entry point
├── .env              # Environment variables (not committed)
└── vercel.json       # Vercel deployment configuration
```

### Database Models

| Model | What it stores |
|---|---|
| User | Customers and admins, with hashed passwords, addresses and email verification status |
| OTP | Temporary verification codes that expire automatically |
| Product | Product details, images, reviews, average rating and an auto-generated slug |
| Cart | One cart per user, with items, an applied coupon and totals computed on the fly |
| Wishlist | One wishlist per user with the saved products |
| Order | A purchase with a snapshot of the items, shipping address, payment details and status |

### API Groups

| Group | Base path | What it covers |
|---|---|---|
| Authentication | `/auth` | Register with OTP, verify OTP, login, logout, forgot-password OTP, current user |
| Users | `/users` | Add and list users, view and update users, update profile and role, delete users |
| Products | `/products` | Search products, update and delete products, manage product reviews |
| Cart | `/api/carts` | Apply and remove coupons, clear cart |
| Wishlist | `/api/wishlists` | View, add, remove and clear wishlist |
| Orders | `/api/orders` | Create orders |
| Payments | `/payments` | Create payment intent and handle Stripe webhook |
| Admin | `/admin` | Dashboard statistics, order management, carts and wishlist analytics |

## Project Phases

The project is split into four phases, one per week. Each phase builds on the previous one.

| Phase | Focus | What it delivers |
|---|---|---|
| 1 | Foundation (Week 1) | Project setup, MongoDB connection, error handling, validation, the six models, a README and a Postman collection |
| 2 | Authentication (Week 2) | Register with OTP email, verify OTP, login with JWT, protect and admin middleware, forgot and reset password, profile endpoints |
| 3 | Products, Cart and Wishlist (Week 3) | Product CRUD with Cloudinary uploads, search and filters, cart with stock management and coupons, wishlist endpoints |
| 4 | Orders, Payments and Admin (Week 4) | Order creation with transactions, Stripe payments and webhook, automated emails, admin order management and dashboard |

---

## Team

| Member | GitHub |
|---|---|
| Adel Mohamed Adel Ahmed | [@adelmhmd77](https://github.com/adelmhmd77) |
| Ahmed Nagah El-Sayed Sharaf | [@ahmednagahms-dot](https://github.com/ahmednagahms-dot) |
| Donia Mohamed Abu El-Saud | [@mohammed-donia](https://github.com/mohammed-donia) |
| Fatma Heshmat Shtewy Mohamed | [@fatma-heshmat](https://github.com/fatma-heshmat) |
| Jomana Hesham Abu Zarifa | [@hzjumana27-star](https://github.com/hzjumana27-star) |
| Kerolos Adel Aziz | [@keroadel14](https://github.com/keroadel14) |
| Manal Fathy Mongod Mahgoub | [@manalfathy620](https://github.com/manalfathy620) |
| Osama Ahmed El-Saeed El-Nady | [@OsamaAhmed444](https://github.com/OsamaAhmed444) |
| Safaa Ahmed Fahmy Abdallah | [@safaaa2024](https://github.com/safaaa2024) |
| Shahd El-Hussein Mohamed Mostafa | [@shahd-alhoussen](https://github.com/shahd-alhoussen) |
| Tasneem Mohamed Eid Hassan | [@tasneem-muhammad](https://github.com/tasneem-muhammad) |

---

## Training Program

This project was built as part of the **SEF Academy** 4-week backend training program.

### Contribution Guidelines

- Submit one pull request per task targeting the `dev` branch.
- Use descriptive branch names and commit messages.
- Each pull request should receive at least one team member review and approval before merging.

### Project Phases

- **Week 1 — Foundation:** Project setup, MongoDB connection, error handling, validation, and database models.
- **Week 2 — Authentication:** JWT, OTP email verification, login, authentication and admin middleware, and password recovery.
- **Week 3 — Products, Cart & Wishlist:** Product CRUD, Cloudinary uploads, search, cart stock management, coupons, and wishlist.
- **Week 4 — Orders, Payments & Admin:** Order creation with transactions, Stripe payments and webhooks, automated emails, and admin management.

---

## License

This project is part of the SEF Academy training program. Confidential - Internal Use Only.
