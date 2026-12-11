# Royal Dulhe Raja (Shree Shyam Creation)

Full-stack Indian menswear catalog, bespoke custom-tailoring management, and WhatsApp/SMS customer broadcast platform built with **Next.js 16 (App Router, Turbopack)**, **React 19**, **TypeScript 5**, **Prisma 7**, **Neon PostgreSQL**, **AWS S3**, and **MSG91**.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| Framework | Next.js `16.4.6` (App Router, Turbopack, `cacheComponents: true`) |
| UI & Language | React `19.3.0`, TypeScript `5.9.3`, CSS Modules, Tailwind CSS v4 |
| ORM & Database | Prisma `7.10.1` (`prisma7.config.ts`) + Neon PostgreSQL (`@prisma/adapter-neon` / `@prisma/adapter-pg`) |
| Media Storage | AWS S3 (`@aws-sdk/client-s3` + presigned `PUT` URLs) |
| Messaging | MSG91 WhatsApp Business API (Image & Video templates) + MSG91 Flow SMS API |
| Validation | Zod `4.6.7` |
| Hosting & DNS | Vercel (`sin1` Singapore region via `vercel.json`) + Cloudflare DNS |

## Core Features

- **Storefront (`/`, `/products`, `/products/[id]`, `/wishlist`)**:
  - Occasion categories: **Sherwani** (`SHERWANI`), **Kurta/Pyjama** (`KURTA`), and **Indo-Western** (`INDO_WESTERN`).
  - Multi-select size filter, category/color/price/discount/in-stock filters, and sorting (`newest`, `discount_desc`, `price_asc`, `price_desc`, `oldest`).
  - Product detail page with color selector and full standard size matrix (available sizes enabled for single selection; unavailable or out-of-stock sizes visually cut and disabled).
  - Guest wishlist persisted in `localStorage` with live navbar counter.
  - Bespoke Custom Tailoring Slip in centimeters (`cm`) matching the Royal Dulhe Raja upper/lower slip codes plus Turban/Safa and Foot/Mojari sizes, linked directly to products.
- **Admin Dashboard (`/admin`)**:
  - Signed HTTP-only cookie authentication (`/api/auth/login`, `/api/auth/me`, `/api/auth/logout`).
  - **Products Tab**: Create/edit products with optional discount percentages, fabric suggestions (including **Art Silk**, Velvet, Raw Silk, Brocade, Jacquard Silk, Cotton Silk, Linen), direct-to-S3 image uploads, multi-select size variant builder with automatic SKU suffixing, and Catalog Inventory with primary image thumbnails.
  - **Custom Tailoring Tab**: Searchable, fit-filterable tailoring slip records linked to storefront products.
  - **Broadcasts Tab**: Targeted or all-subscriber WhatsApp (image or MP4 video up to 16 MB) & SMS campaigns, live preview bubbles, subscriber management (filter, toggle WhatsApp/SMS/Active status, permanently delete), real-time delivery status tracking via MSG91 webhook, and manual **Sync MSG91 Logs**.
  - **CSV Import/Export Tab**: Export `products.csv`, `variants.csv`, `images.csv`, `videos.csv`, `tailoring.csv`, `subscribers.csv`, and `campaigns.csv`, plus bulk CSV import with optional sync-delete.
- **API Documentation (`/api-docs`)**: Interactive OpenAPI / Swagger viewer backed by `src/lib/dulhe-raja-openapi.yaml`.

> **Note on Commerce Routes**: Shopping bag, checkout, orders, and Razorpay endpoints (`/api/cart`, `/api/orders`, `/api/payments/*`) are intentionally paused (returning HTTP `503`) with UI elements commented out in the codebase so they can be re-enabled cleanly later.

---

## Prerequisites

- **Node.js**: `>= 20.9.0` and `< 23` (enforced in `package.json` `engines`)
- **npm**: `>= 10`
- **Git**
- **PostgreSQL database**: [Neon](https://www.google.com/search?q=https%3A%2F%2Fneon.tech) (recommended region: `aws-ap-southeast-1` Singapore for low latency to India and Vercel `sin1`) or local PostgreSQL 15+
- **AWS S3 Bucket**: e.g. `royal-dulhe-raja-bucket` in `ap-south-1` (Mumbai)
- **MSG91 Account**: Auth key, approved WhatsApp integrated number, approved Image and Video WhatsApp templates, and (optionally) DLT-approved SMS Flow template

---

## Local Development Setup

### 1. Clone the Repository & Install Dependencies

```bash
git clone https://github.com/souravshaw2020/dulhe-raja.git
cd dulhe-raja
npm install
```

> `postinstall` automatically runs `npx prisma generate --config prisma7.config.ts || exit 0`.

### 2. Configure Environment Variables (`.env`)

Create a `.env` file in the project root. Never commit `.env` to Git.

```env
# --- App URL ---
NEXT_PUBLIC_APP_URL="http://localhost:3000"

# --- Database (Neon PostgreSQL) ---
# Pooled connection string (used at runtime by Next.js)
DATABASE_URL="postgresql://<user>:<password>@<pooled-host>.ap-southeast-1.aws.neon.tech/neondb?sslmode=verify-full"
# Direct / unpooled connection string (used by Prisma CLI migrations in prisma7.config.ts)
DIRECT_URL="postgresql://<user>:<password>@<direct-host>.ap-southeast-1.aws.neon.tech/neondb?sslmode=verify-full"

# --- Admin Authentication ---
ADMIN_EMAIL="admin@royaldulheraja.com"
ADMIN_PASSWORD="your-strong-admin-password"
# Generate with: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
AUTH_SECRET="your-64-char-hex-secret"

# --- AWS S3 (Product Images & Broadcast Videos) ---
AWS_REGION="ap-south-1"
AWS_S3_BUCKET_NAME="royal-dulhe-raja-bucket"
AWS_ACCESS_KEY_ID="your-aws-access-key-id"
AWS_SECRET_ACCESS_KEY="your-aws-secret-access-key"

# --- MSG91 (WhatsApp & SMS Broadcasts) ---
MSG91_AUTH_KEY="your-msg91-authkey"
# WhatsApp integrated number in international format without '+' (e.g. 9198XXXXXXXX)
MSG91_WHATSAPP_NUMBER="9198XXXXXXXX"
MSG91_WHATSAPP_TEMPLATE_NAME="dulhe_raja_promo_img_v2"
MSG91_WHATSAPP_VIDEO_TEMPLATE_NAME="dulhe_raja_promo_video"
MSG91_WHATSAPP_LANGUAGE="en"
# Optional: set only if your template requires a namespace
MSG91_WHATSAPP_NAMESPACE=""
# Optional: fallback HTTPS image URL when a campaign has no image
MSG91_WHATSAPP_DEFAULT_IMAGE_URL=""
# Optional: comma-separated named body params if your template uses named variables instead of positional {{1}},{{2}},{{3}}
MSG91_WHATSAPP_BODY_PARAM_NAMES=""
# Optional: override only if MSG91 changes the logs endpoint (default: https://control.msg91.com/api/v5/report/logs/wa)
MSG91_WHATSAPP_LOGS_URL=""
# Optional: shared secret verified against ?secret=... or x-webhook-secret header on /api/webhooks/msg91/whatsapp
MSG91_WEBHOOK_SECRET="your-webhook-secret"
# Optional: MSG91 Flow template ID for SMS (requires TRAI DLT approval in India)
MSG91_SMS_TEMPLATE_ID=""

# --- Razorpay (Optional — currently paused) ---
RAZORPAY_KEY_ID=""
RAZORPAY_KEY_SECRET=""
```

### Environment Variables Reference

| Variable | Required | Dev vs. Prod Notes |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_APP_URL` | Yes | Dev: `http://localhost:3000` · Prod: `https://www.royaldulheraja.com` |
| `DATABASE_URL` | Yes | Pooled Neon URL with `?sslmode=verify-full` (silences `pg` v8.23+ SSL warning) |
| `DIRECT_URL` | Recommended | Unpooled Neon URL used by `prisma7.config.ts` for schema migrations |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Yes | Credentials for `/admin` sign-in |
| `AUTH_SECRET` | Yes (Prod) | Required in production (`NODE_ENV=production`); HMAC-SHA256 signing key for admin session cookie |
| `AWS_REGION`, `AWS_S3_BUCKET_NAME`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | Yes | Used for presigned S3 uploads (`products/*` images, `broadcasts/*` videos) |
| `MSG91_AUTH_KEY`, `MSG91_WHATSAPP_NUMBER`, `MSG91_WHATSAPP_TEMPLATE_NAME` | For WhatsApp | Required for WhatsApp image broadcasts |
| `MSG91_WHATSAPP_VIDEO_TEMPLATE_NAME` | For Video | Required when broadcasting promotional MP4/3GPP videos |
| `MSG91_WHATSAPP_LANGUAGE` | Optional | Defaults to `en` — must match the approved Meta template language |
| `MSG91_WEBHOOK_SECRET` | Recommended | Secures `POST /api/webhooks/msg91/whatsapp` |
| `MSG91_SMS_TEMPLATE_ID` | For SMS | MSG91 Flow ID (India requires TRAI DLT registration) |

### 3. Run Database Migrations, Generate Client & Seed

> **Important (Prisma 7)**: Always pass `--config prisma7.config.ts` to every `npx prisma` CLI command.

**Development (apply existing migrations & generate client):**

```bash
npx prisma migrate dev --config prisma7.config.ts
npx prisma generate --config prisma7.config.ts
```

**Seed sample data (optional, for a fresh dev database):**

```bash
npx prisma db seed --config prisma7.config.ts
```

### 4. Start the Development Server

```bash
npm run dev
```

Open:
- Storefront: `http://localhost:3000`
- Catalog: `http://localhost:3000/products`
- Admin Dashboard: `http://localhost:3000/admin`
- API Docs: `http://localhost:3000/api-docs`
- Health Check: `http://localhost:3000/api/health`

---

## Prisma 7 Database & Migration Commands (Dev & Prod)

### Development Workflow

| Task | Command |
| :--- | :--- |
| Create & apply a new migration after editing `prisma/schema.prisma` | `npx prisma migrate dev --name <migration_name> --config prisma7.config.ts` |
| Regenerate Prisma Client after schema changes | `npx prisma generate --config prisma7.config.ts` |
| Check migration status | `npx prisma migrate status --config prisma7.config.ts` |
| Open Prisma Studio (GUI browser for DB) | `npx prisma studio --config prisma7.config.ts` |
| Reset local dev database (**destructive — dev only**) | `npx prisma migrate reset --config prisma7.config.ts` |

### Production Workflow (Neon PostgreSQL)

Never run `migrate dev` or `migrate reset` against production. Use `migrate deploy`:

```bash
npx prisma migrate deploy --config prisma7.config.ts
npx prisma generate --config prisma7.config.ts
```

**Windows PowerShell** (to target production Neon from your local machine without overwriting `.env`):

```powershell
$env:DIRECT_URL="postgresql://<prod-user>:<prod-pass>@<prod-direct-host>.ap-southeast-1.aws.neon.tech/neondb?sslmode=verify-full"
$env:DATABASE_URL=$env:DIRECT_URL
npx prisma migrate deploy --config prisma7.config.ts
npx prisma generate --config prisma7.config.ts
```

> If VS Code shows stale TypeScript errors after running `prisma generate`, open the Command Palette (`Ctrl+Shift+P`) and run **TypeScript: Restart TS Server**.

---

## AWS S3 Setup (Images & Broadcast Videos)

1. Create an S3 bucket in `ap-south-1` (e.g. `royal-dulhe-raja-bucket`).
2. Allow public read access for `products/*` and `broadcasts/*` (via Bucket Policy) so Next.js `<Image>` and WhatsApp/MSG91 can fetch uploaded media.
3. Configure **Bucket CORS** in **S3 → Permissions → Cross-origin resource sharing (CORS)**:

```json
[
  {
    "AllowedHeaders": ["*"],
    "AllowedMethods": ["GET", "PUT", "HEAD"],
    "AllowedOrigins": [
      "http://localhost:3000",
      "https://www.royaldulheraja.com",
      "https://royaldulheraja.com",
      "https://royaldulheraja.vercel.app"
    ],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3000
  }
]
```

4. Attach an IAM user policy granting `s3:PutObject`, `s3:GetObject`, and `s3:DeleteObject` on `arn:aws:s3:::royal-dulhe-raja-bucket/*`.
5. `src/lib/s3.ts` sets `requestChecksumCalculation: "WHEN_REQUIRED"` so AWS SDK v3 does not inject CRC32 checksum headers into browser presigned `PUT` URLs.

---

## MSG91 WhatsApp & SMS Setup

### 1. Approved WhatsApp Templates (Positional Variables)

Create two **Marketing** templates in MSG91 (Language: `English` / `en`, Positional variables `{{1}}`, `{{2}}`, `{{3}}`):

- **Image Template** (`MSG91_WHATSAPP_TEMPLATE_NAME`, e.g. `dulhe_raja_promo_img_v2`): Header = **Image**
- **Video Template** (`MSG91_WHATSAPP_VIDEO_TEMPLATE_NAME`, e.g. `dulhe_raja_promo_video`): Header = **Video** (MP4/3GPP H.264 + AAC, max 16 MB)

Body variables sent automatically by `src/lib/notifications.ts`:
- `{{1}}` (`body_1`): Campaign title
- `{{2}}` (`body_2`): Campaign details (including discount prefix if applicable)
- `{{3}}` (`body_3`): Storefront or campaign target URL

### 2. Real-Time Delivery Webhook

In **MSG91 → WhatsApp → Webhook (New)**:
- **Webhook URL**: `https://www.royaldulheraja.com/api/webhooks/msg91/whatsapp`
- **Method**: `POST`
- **Header** (if `MSG91_WEBHOOK_SECRET` is set): `x-webhook-secret: <your-webhook-secret>` (or append `?secret=<your-webhook-secret>`)

You can also pull the latest 3 days of delivery statuses on demand using **Sync MSG91 Logs** in Admin → Broadcasts (`POST /api/notifications/sync-logs` → `GET https://control.msg91.com/api/v5/report/logs/wa`).

### 3. SMS (India)

SMS broadcasts use `POST https://control.msg91.com/api/v5/flow` with `VAR1`, `VAR2`, `VAR3`. Sending SMS in India requires **TRAI DLT** entity and template registration before setting `MSG91_SMS_TEMPLATE_ID`.

---

## Production Deployment (Vercel + Cloudflare DNS)

### 1. Vercel Configuration

- Connect `https://github.com/souravshaw2020/dulhe-raja` in Vercel.
- **Function Region**: Already pinned to `sin1` (Singapore) in `vercel.json` to sit alongside Neon `ap-southeast-1`.
- **Build Command**: `npm run build` (runs `npx prisma generate --config prisma7.config.ts && next build`).
- **Environment Variables**: Add all production variables from the table above in **Vercel → Project Settings → Environment Variables** (`NEXT_PUBLIC_APP_URL="https://www.royaldulheraja.com"`, production `DATABASE_URL`, `DIRECT_URL`, `AUTH_SECRET`, AWS, and MSG91 keys).
- **Database Migrations**: Run `npx prisma migrate deploy --config prisma7.config.ts` against production Neon whenever a new folder is added under `prisma/migrations/`.

### 2. Cloudflare DNS Configuration

Point your custom domain (`royaldulheraja.com` and `www.royaldulheraja.com`) to Vercel using the CNAME target provided by Vercel (e.g. `ae9adf85e842535a.vercel-dns-017.com`).

- Set Proxy Status to **DNS only (Grey Cloud)** on both apex (`royaldulheraja.com`) and `www` records. Keeping Cloudflare's Orange Cloud (**Proxied**) enabled in front of Vercel causes SSL handshake loops and `502 Bad Gateway` errors.

---

## Scripts Reference

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Next.js development server with Turbopack (`http://localhost:3000`) |
| `npm run build` | Generate Prisma 7 client and build production Next.js bundle |
| `npm run start` | Start production Next.js server locally after `npm run build` |
| `npm run lint` | Run ESLint across the project |

---

## Troubleshooting

- **AWS S3 `Signature expired` on Windows**: Local system clock is skewed from UTC. Run in an elevated PowerShell prompt:
  ```powershell
  w32tm /resync /force
  ```
- **S3 image/video upload fails in browser**: Verify bucket CORS includes your exact origin (`http://localhost:3000` or `https://www.royaldulheraja.com`) and `PUT` method.
- **Cloudflare `502 Bad Gateway` on custom domain**: Switch `royaldulheraja.com` and `www.royaldulheraja.com` in Cloudflare DNS from **Proxied** to **DNS only**, then flush local DNS (`ipconfig /flushdns`).
- **MSG91 `template name (...) does not exist in en`**: Ensure the template is **Approved** by Meta, belongs to the same `MSG91_WHATSAPP_NUMBER`, and matches `MSG91_WHATSAPP_LANGUAGE` (`en` vs `en_US`).
- **MSG91 `131049: This message was not delivered to maintain healthy ecosystem engagement`**: Meta's per-user marketing frequency cap. Wait 24–48 hours before resending to that phone number, or reply from the test phone to open a 24-hour engagement window.
- **`pg` SSL mode deprecation warning**: Ensure `DATABASE_URL` and `DIRECT_URL` end with `?sslmode=verify-full`.
