# Pivot — Pass It On

An AI-powered marketplace ecosystem exclusively for verified college students —
buy, sell, rent, donate, and exchange textbooks, electronics, lab equipment,
drafting tools, notes, and skills, all inside one trusted campus network.

This is a **complete, working full-stack app**: real authentication, a real
database (file-based, zero setup), real image uploads, and real-time chat.
Nothing here is a static mockup — every button in the UI calls a real API.

---

## What's included

- **Backend**: Node.js + Express REST API, JWT authentication, bcrypt password
  hashing, Multer image uploads, Socket.io for real-time messaging.
- **Database**: a lightweight JSON file store (`data/db.json`) — no external
  database server to install. Swap in Postgres/Mongo later without touching
  the frontend, since everything goes through the REST API.
- **Frontend**: plain HTML/CSS/JS (no build step) served directly by the
  same Express server. Pages: login/signup, dashboard, browse & filter
  marketplace, item detail page, list-a-new-item form with multi-photo
  upload, real-time messages/chat, and student profiles.
- **AI helpers**: a fair-price suggestion engine (category + condition based
  heuristic pricing model) and a small natural-language search parser that
  understands queries like *"cheap physics textbook under 500"*.
- **Seed data**: five demo student accounts and ~19 realistic listings so the
  app feels alive the moment you open it.

## Quick start

Requires [Node.js](https://nodejs.org) 18+.

```bash
cd pivot
npm install        # only needed if you deleted node_modules
node server.js
```

Then open **http://localhost:4000** in your browser.

The `node_modules` folder is already included in this zip, so in most cases
you can skip straight to `node server.js`.

### Demo accounts

The database ships pre-seeded. Log in with any of these (all use the same
password):

| Email | Password |
|---|---|
| alex.r@vit.ac.in | password123 |
| sarah.k@vit.ac.in | password123 |
| david.k@vit.ac.in | password123 |
| anjali.r@vit.ac.in | password123 |
| miller@vit.ac.in | password123 |

Or click **Sign Up** on the login screen to create a brand new verified
student account.

### Resetting the demo data

```bash
node seed.js
```

This wipes `data/db.json` and regenerates the original demo students and
listings — handy before a live demo/pitch.

---

## How the pieces fit together

```
pivot/
├── server.js        # Express app: all REST routes + Socket.io + static hosting
├── db.js             # tiny JSON-file persistence layer
├── seed.js           # populates demo data
├── data/db.json       # the "database" (created on first run)
├── uploads/           # uploaded listing photos land here
└── public/            # the entire frontend (served statically by server.js)
    ├── index.html      # login / sign up
    ├── dashboard.html   # home feed, AI price tool, categories
    ├── listings.html    # browse marketplace OR "my listings" (same page, two modes)
    ├── item.html         # item detail + connect-with-seller
    ├── sell.html          # list a new item, multi-photo upload
    ├── messages.html       # conversations + real-time chat
    ├── profile.html         # student profile, stats, reviews, saved items
    ├── css/style.css         # design system
    └── js/                    # one script per page + shared helpers (api.js, cards.js)
```

### The core user journey (all working end to end)

1. **Sign up / log in** with a college email → JWT issued, stored client-side.
2. **Dashboard** → browse categories, see recent listings, try the AI price
   estimator, search in plain English.
3. Click a listing → **Item Details Page** with a full photo gallery,
   condition meter, AI fair-price badge, and seller card with verification
   badge + rating.
4. Click **Connect with Seller** → creates (or reopens) a conversation and
   drops you straight into **real-time chat** — messages arrive instantly via
   Socket.io, no refresh needed.
5. **Sell Now** → upload up to 3 photos (front/top/side), pick a condition,
   get an AI price suggestion, publish. It appears immediately in the
   marketplace and on your profile.
6. **Profile** → see your stats (listings, completed deals, reviews), manage
   or delete your own listings, view items you've saved.

### API surface (for reference)

- `POST /api/auth/register`, `POST /api/auth/login`, `GET/PUT /api/auth/me`
- `GET /api/listings` (search, category, status, sort, sellerId filters),
  `GET/POST/PUT/DELETE /api/listings/:id`
- `POST /api/ai/price-suggestion` — heuristic fair-price engine
- `GET/POST/DELETE /api/saved` — wishlist
- `GET/POST /api/conversations`, `GET /api/conversations/:id/messages`,
  `POST /api/messages` — messaging, mirrored over Socket.io for real-time push
- `POST /api/reviews`, `GET /api/reviews/user/:id`
- `GET /api/notifications`, `POST /api/notifications/:id/read`

## Notes for extending this

- **Real college-email verification**: `isCollegeEmail()` in `server.js` is a
  simple regex placeholder (`.edu`, `.ac.xx`) — swap in a real magic-link or
  OTP-to-college-email flow for production.
- **Real AI**: the price suggestion and search parsing are deterministic
  heuristics so the demo works with zero API keys. Swap `aiSuggestPrice()`
  and `parseSearchQuery()` in `server.js` for a real LLM/embeddings call when
  you're ready — the rest of the app doesn't need to change.
- **Database**: `db.js` is intentionally simple (single JSON file) so this
  runs anywhere with zero setup. For real traffic, swap it for Postgres or
  MongoDB behind the same function signatures.
