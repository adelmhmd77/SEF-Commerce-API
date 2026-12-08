# SEF Commerce API

A full-featured RESTful e-commerce API built with Node.js, Express and MongoDB. It covers the whole life of an online store: user registration with email OTP, product management with image uploads, a smart shopping cart with coupons and stock handling, orders with online payments, and an admin dashboard with real statistics.

It is built by an 11-member team as part of the **SEF Academy** 4-week backend training program.

## About the Project

The goal is to build a production-style backend from scratch and practice the tools and patterns used in real Node.js projects: REST API design, MongoDB schema design, authentication and authorization, file uploads, atomic database operations, online payments, automated emails and aggregation-based analytics.

## What the API Does

- **Authentication and roles:** JWT login, bcrypt password hashing, email verification by OTP, password reset, and role-based access (`customer` and `admin`).
- **Products:** full CRUD with image upload to Cloudinary, auto-generated slugs, reviews with an automatic average rating, and advanced search, filtering and sorting.
- **Smart cart:** stock is reserved when an item is added and returned when it is removed. Totals are computed on the fly, and coupons are supported.
- **Wishlist:** one wishlist per user with full product details.
- **Orders and payments:** orders are created inside a Mongoose transaction, so a failed step rolls everything back. Payment is cash or online through Stripe, with webhooks.
- **Automated emails:** OTP, order confirmation and order status updates through Nodemailer.
- **Admin dashboard:** revenue, order counts, top products, daily revenue and customer totals using MongoDB aggregation pipelines.

## Tech Stack

| Technology | Purpose |
|---|---|
| Node.js | Server-side JavaScript runtime |
| Express | Routing, middleware and error handling |
| MongoDB and Mongoose | Database, schemas, validation, hooks and methods |
| JWT and bcryptjs | Authentication tokens and password hashing |
| Cloudinary and Multer | Image storage and file uploads |
| Stripe | Online payments and webhooks |
| Nodemailer | Transactional emails |
| Joi | Request validation |
| Slugify | URL-friendly product slugs |
| dotenv, cors, cookie-parser, morgan | Configuration, CORS, cookies and request logging |
| Vercel | Deployment |

## Architecture

The project follows the MVC pattern with a clear separation between layers.

```
SEF-Commerce-API/
├── DB/               # MongoDB connection
├── config/           # Cloudinary setup
├── controllers/      # Business logic for every resource
├── middleware/       # Auth guard, role check, upload, error handler, validation
├── models/           # User, Product, Order, Cart, Wishlist, OTP
├── routes/           # Express route definitions
├── utils/            # Email sending, Cloudinary upload, Joi schemas
├── docs/             # Postman collection
└── index.js          # App entry point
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
| Authentication | `/auth` | Register with OTP, verify OTP, login, logout, forgot and reset password, current user |
| Users | `/users` | Admin user management and profile updates |
| Products | `/products` | List, search, create, update and delete products, plus reviews |
| Cart | `/carts` | View cart, add, update and remove items, apply and remove coupons, clear cart |
| Wishlist | `/wishlists` | View, add, remove and clear saved products |
| Orders | `/orders` | Place, list, view and cancel orders |
| Admin | `/admin` | Dashboard statistics, order management, carts and wishlist analytics |

## Project Phases

The project is split into four phases, one per week. Each phase builds on the previous one.

| Phase | Focus | What it delivers |
|---|---|---|
| 1 | Foundation (Week 1) | Project setup, MongoDB connection, error handling, validation, the six models, a README and a Postman collection |
| 2 | Authentication (Week 2) | Register with OTP email, verify OTP, login with JWT, protect and admin middleware, forgot and reset password, profile endpoints |
| 3 | Products, Cart and Wishlist (Week 3) | Product CRUD with Cloudinary uploads, search and filters, cart with stock management and coupons, wishlist endpoints |
| 4 | Orders, Payments and Admin (Week 4) | Order creation with transactions, Stripe payments and webhook, automated emails, admin order management and dashboard |


## Team

| Member | GitHub |
|---|---|
| Tasneem Mohamed Eid Hassan (تسنيم محمد عيد حسن) | [@tasneem-muhammad](https://github.com/tasneem-muhammad) |
| Manal Fathy Mongod Mahgoub (منال فتحي منجود محجوب) | [@manalfathy620](https://github.com/manalfathy620) |
| Fatma Heshmat Shtewy Mohamed (فاطمة حشمت شتيوي محمد) | [@fatma-heshmat](https://github.com/fatma-heshmat) |
| Adel Mohamed Adel Ahmed (عادل محمد عادل احمد) | [@adelmhmd77](https://github.com/adelmhmd77) |
| Osama Ahmed El-Saeed El-Nady (اسامه احمد السعيد النادي) | [@OsamaAhmed444](https://github.com/OsamaAhmed444) |
| Kerolos Adel Aziz (كيرلس عادل عزيز) | [@keroadel14](https://github.com/keroadel14) |
| Ahmed Nagah El-Sayed Sharaf (احمد نجاح السيد شرف) | [@ahmednagahms-dot](https://github.com/ahmednagahms-dot) |
| Donia Mohamed Abu El-Saud (دنيا محمد ابو السعود) | [@mohammed-donia](https://github.com/mohammed-donia) |
| Jomana Hesham Abu Zarifa (جومانا هشام ابوظريفة) | [@hzjumana27-star](https://github.com/hzjumana27-star) |
| Shahd El-Hussein Mohamed Mostafa (شهد الحسين محمد مصطفى) | [@shahd-alhoussen](https://github.com/shahd-alhoussen) |
| Safaa Ahmed Fahmy Abdallah (صفاء احمد فهمي عبدللا) | [@safaaa2024](https://github.com/safaaa2024) |

---

Training program by **SEF Academy**.

## Team Workflow

- Submit one pull request per task targeting the `dev` branch.
- Use descriptive branch names and commit messages.
- Each pull request should receive at least one team member review and approval before merging.


## Authorization (`Auth`)

In this module, we implemented a complete authentication and authorization flow using **JWT (JSON Web Tokens)**, **bcryptjs**, and **Nodemailer**.

### What Was Implemented:
* **User Registration & Verification:** Users can register a new account, and a verification **OTP (One-Time Password)** is sent to their email via **Nodemailer** to verify the account.
* **Password Security:** Passwords are encrypted and hashed before saving to the database using **bcryptjs**.
* **Login & Token Generation:** Authenticated users receive a signed **JWT** upon login to access protected routes (`Authorization: Bearer <token>`).
* **Password Reset Flow:** Implemented Forgot Password and Reset Password endpoints using OTP verification via email.
* **Protected Routes & Role-Based Access:** Added authentication middleware to verify JWTs and restrict endpoints based on user roles (`user` / `admin`).
* **API Documentation:** Tested and documented all auth endpoints, request bodies, and response examples (success & error cases) in the **Postman Collection**.

### Auth Endpoints Overview:
| Method | Endpoint | Description | Access |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/send-otp` | Register a new user & send verification OTP | Public |
| `POST` | `/api/auth/verify-otp` | Verify user email using the sent OTP | Public |
| `POST` | `/api/auth/login` | Authenticate user & return JWT token | Public |
| `POST` | `/api/auth/forgot-password/send-otp` | Send OTP to reset forgotten password | Public |
| `POST` | `/api/auth/reset-password/verify-otp` | Verify OTP and set a new password | Public |
| `GET` | `/api/auth/me` | Get current logged-in user profile | Private (Bearer Token) |

### Environment Variables (`.env`) Required for Auth:
Make sure to configure the following variables in your `.env` file:
```env
JWT_SECRET
JWT_EXPIRES_IN
EMAIL_USER
EMAIL_PASS

-

## Admin Dashboard

Implemented the admin dashboard statistics endpoint (`GET /admin/dashboard`) protected with authentication (`protect`) and role authorization (`adminOnly`), running independent MongoDB aggregations and queries in parallel via `Promise.all`.

### What Was Implemented:
- **Revenue Analytics:** Calculates total revenue, current month revenue, previous month revenue, and month-over-month growth percentage (rounded to one decimal place, or `null` when previous month revenue is `0`), counting only orders with `paymentStatus: 'paid'`.
- **Orders by Status:** Returns counts for all statuses (`pending`, `confirmed`, `processing`, `shipped`, `delivered`, `cancelled`, `returned`), including `0` for statuses with no orders.
- **Top Products:** Returns the top 5 best-selling products (`unitsSold` and `revenue`) using `$unwind` and `$group`, excluding `cancelled` and `returned` orders.
- **Daily Revenue:** Returns daily revenue and order counts for the last 7 days, filling days with no orders or revenue with `0`.
- **Recent Orders & Customers:** Returns the 5 most recent orders with populated `user` details (`username`, `email`) and total customers count (`role: 'customer'`).

### Admin Dashboard Endpoint:
| Method | Endpoint | Description | Access |
| :--- | :--- | :--- | :--- |
| `GET` | `/admin/dashboard` | Get store overview statistics (revenue, orders, top products, daily revenue, recent orders, total customers) | Private (Admin only) |