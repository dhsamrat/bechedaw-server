

# Bechedaw.com — Server

Backend REST API for Bechedaw.com, a community Buy & Sell Marketplace.

## Live API

- API Base URL: **[Add deployed server URL]**
- Frontend URL: **[Add deployed client URL]**

## Repository

https://github.com/dhsamrat/bechedaw-server

## Features

- Express.js REST API.
- MongoDB database integration.
- Better Auth authentication.
- Role-based authorization.
- User and seller management.
- Product CRUD and approval workflows.
- Search, filtering, sorting, and pagination.
- Wishlist management.
- Order creation and management.
- Stripe Checkout integration.
- Stripe webhook payment verification.
- Refund and transaction management.
- Reviews and ratings.
- Admin dashboard APIs and analytics.
- Gemini API integration (currently under testing).

## Technology Stack

- Node.js
- Express.js 5
- TypeScript
- MongoDB
- Better Auth
- Stripe
- Google Gemini API
- Zod

## Getting Started

### 1. Clone the repository

```bash
git clone https://github.com/dhsamrat/bechedaw-server.git
cd bechedaw-server
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Create `.env` in the project root:

```env
PORT=5000
CLIENT_URL=http://localhost:3000

MONGODB_URI=your_mongodb_connection_string
DB_NAME=bechedaw

BETTER_AUTH_SECRET=your_better_auth_secret
BETTER_AUTH_URL=http://localhost:5000

STRIPE_SECRET_KEY=your_stripe_secret_key
STRIPE_WEBHOOK_SECRET=your_stripe_webhook_secret
STRIPE_CURRENCY=bdt

GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=your_supported_gemini_model
```

Never commit `.env` or expose API keys, database credentials, or Stripe secrets.

### 4. Start development server

```bash
npm run dev
```

The backend runs at:

http://localhost:5000

### 5. Production build

```bash
npm run build
npm start
```

## Stripe Webhook

Webhook endpoint:

```text
POST /api/payments/webhook
```

For local testing with Stripe CLI:

```bash
stripe listen --events checkout.session.completed,checkout.session.async_payment_succeeded,checkout.session.async_payment_failed,checkout.session.expired --forward-to localhost:5000/api/payments/webhook
```

Use the webhook signing secret provided by Stripe CLI in your local `.env`.

## Frontend

Client repository:

https://github.com/dhsamrat/bechedaw-client

## Test Credentials

No shared demo credentials are currently configured.

Use registration to create a regular account. Seller and Admin testing requires the appropriate account roles and approval.

## Deployment

- Backend hosting: **[Add hosting provider and live API URL]**
- Frontend hosting: **[Add hosting provider and live URL]**
- Database: MongoDB Atlas

