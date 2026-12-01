# CampusCart REST API (`campuscart-api`)

Backend RESTful API for **CampusCart**, a web-based campus e-commerce platform built with **NestJS**, **Prisma**, and **MySQL 8 (InnoDB)**.

## Features

- **17-table 3NF MySQL 8 Schema**: accounts (`roles`, `users`, `addresses`), catalog (`categories`, `products`, `product_images`), shopping (`carts`, `cart_items`), ordering (`orders`, `order_items`, `order_addresses`, `payments`, `order_statuses`, `payment_methods`, `payment_statuses`), and audit tracking (`order_status_history`, `inventory_movements`).
- **42 REST Endpoints**: full CRUD, shopping cart, atomic transactional checkout, order tracking & cancellation, payment recording & verification, inventory stock movements, and admin dashboard metrics.
- **Security & Privacy (RA 10173)**:
  - JWT Bearer authentication (`JwtAuthGuard`, `jwt.strategy` verifies `account_status === 'active'`)
  - Role-Based Access Control (`RolesGuard` + `@Roles('customer' | 'admin')`)
  - Strict ownership filtering (`user_id` derived from JWT token, never client input)
  - `bcrypt` password hashing, `helmet` HTTP headers, CORS, `@nestjs/throttler` rate limiting, global `ValidationPipe`, and standardized JSON envelope (`TransformInterceptor` & `AllExceptionsFilter`)
- **Documentation**: Interactive Swagger UI at `/api/docs` and importable Postman collection (`CampusCart.postman_collection.json`).

## Tech Stack

- **Framework**: NestJS 11 (TypeScript)
- **ORM & Migrations**: Prisma 6 (`prisma/schema.prisma`, `prisma/migrations/`)
- **Database**: MySQL 8 (InnoDB) — standalone DDL also provided in `campuscart_schema.sql`
- **Testing**: Jest (unit tests) & Supertest (e2e tests)

## Getting Started

### 1. Environment Setup

```bash
cp .env.example .env
```

Update `.env` with your MySQL 8 connection string and a strong `JWT_SECRET`:

```env
DATABASE_URL="mysql://root:password@localhost:3306/campuscart"
JWT_SECRET="replace-with-a-strong-random-secret-at-least-32-chars"
JWT_EXPIRES_IN="1h"
PORT=3000
```

### 2. Install Dependencies & Generate Prisma Client

```bash
npm install
npx prisma generate
```

### 3. Run Database Migrations & Seed Data

```bash
npx prisma migrate deploy
npx prisma db seed
```

> Or execute `campuscart_schema.sql` directly on a MySQL 8 server and then run `npx prisma db seed`.

Default seeded fictional accounts (for local/dev testing only):
- **Admin**: `admin@campuscart.example.com` / `Admin@123456`
- **Customer**: `jason.anderson@example.com` / `Customer@123456`

### 4. Start the Server

```bash
# Development (watch mode)
npm run start:dev

# Production
npm run build
npm run start:prod
```

Swagger API documentation will be available at: `http://localhost:3000/api/docs`

## Testing

```bash
# Unit tests
npm test

# End-to-end tests
npm run test:e2e
```

## Railway Deployment

1. Create a new project on [Railway](https://railway.app) and provision a **MySQL** service.
2. Connect the GitHub repository for the NestJS service.
3. Configure environment variables (`DATABASE_URL` linked from the MySQL service, `JWT_SECRET`, `JWT_EXPIRES_IN=1h`, `NODE_ENV=production`, `CORS_ORIGIN`).
4. Set the build & start commands:
   - **Build**: `npm install && npx prisma generate && npm run build`
   - **Start**: `npx prisma migrate deploy && npm run start:prod`
