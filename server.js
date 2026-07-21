// server.js
// Pivot - Pass It On
// Full backend: auth, listings, image upload, messaging (REST + realtime),
// saved items, reviews, and notifications.

const express = require("express");
const http = require("http");
const path = require("path");
const fs = require("fs");
const cors = require("cors");
const multer = require("multer");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const { v4: uuid } = require("uuid");
const { Server } = require("socket.io");

const db = require("./db");

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

const JWT_SECRET = process.env.JWT_SECRET || "pivot-hackathon-secret-change-me";
const PORT = process.env.PORT || 4000;
// Anyone who registers with this code gets full developer/admin privileges
// (edit or delete any listing, user, conversation, message or review).
// Change this before deploying for real.
const DEV_CODE = process.env.DEV_CODE || "PIVOT-DEV-2026";

// ---------- Middleware ----------
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// ---------- Uploads (multer → Cloudinary) ----------
// Images are uploaded straight to Cloudinary's free tier instead of local
// disk, so they persist across redeploys/restarts and don't need a paid
// disk plan. req.file.path / f.path below is the full Cloudinary URL.
const cloudinary = require("cloudinary").v2;
const { CloudinaryStorage } = require("multer-storage-cloudinary");

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});

const storage = new CloudinaryStorage({
  cloudinary,
  params: {
    folder: "pivot-uploads",
    public_id: (req, file) => uuid(),
    allowed_formats: ["jpg", "jpeg", "png", "gif", "webp"]
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 8 * 1024 * 1024 }, // 8MB per image
  fileFilter: (req, file, cb) => {
    if (/^image\//.test(file.mimetype)) cb(null, true);
    else cb(new Error("Only image files are allowed"));
  }
});

// ---------- College email verification ----------
// "Official college email" gate: registration only accepts addresses that
// are NOT a generic public inbox (gmail.com, yahoo.com, etc). Colleges that
// issue Google Workspace mail (e.g. name@vitstudent.ac.in) are still Gmail
// under the hood but live on the college's own domain, so this correctly
// lets those through while blocking a personal @gmail.com signup.
// Ops can also pin an explicit allow-list via ALLOWED_EMAIL_DOMAINS, e.g.
// "vitstudent.ac.in,vit.ac.in" (comma separated, no @).
const PERSONAL_EMAIL_DOMAINS = new Set([
  "gmail.com", "yahoo.com", "outlook.com", "hotmail.com", "live.com",
  "icloud.com", "aol.com", "protonmail.com", "proton.me", "rediffmail.com",
  "yandex.com", "mail.com", "zoho.com"
]);
const ALLOWED_EMAIL_DOMAINS = (process.env.ALLOWED_EMAIL_DOMAINS || "")
  .split(",").map((d) => d.trim().toLowerCase()).filter(Boolean);

function collegeEmailCheck(email) {
  const match = /^[^\s@]+@([^\s@]+\.[^\s@]+)$/.exec((email || "").trim());
  if (!match) return { ok: false, reason: "Enter a valid email address" };
  const domain = match[1].toLowerCase();
  if (ALLOWED_EMAIL_DOMAINS.length) {
    if (!ALLOWED_EMAIL_DOMAINS.includes(domain)) {
      return { ok: false, reason: "Please sign up with your official college email address" };
    }
    return { ok: true };
  }
  if (PERSONAL_EMAIL_DOMAINS.has(domain)) {
    return { ok: false, reason: "Please use your official college email address, not a personal inbox (e.g. name@yourcollege.ac.in)" };
  }
  // Heuristic: real college/university domains almost always contain one of
  // these tokens somewhere in the hostname.
  const looksAcademic = /(\.edu(\.|$)|\.ac\.[a-z]{2,}$|university|college|institute|vit|iit|nit)/i.test(domain);
  if (!looksAcademic) {
    return { ok: false, reason: "Please sign up with your official college email address (e.g. name@yourcollege.ac.in)" };
  }
  return { ok: true };
}

// ---------- Helpers ----------
function publicUser(u) {
  if (!u) return null;
  const { password, ...rest } = u;
  return rest;
}

function authRequired(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: "Not authenticated" });
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const data = db.get();
    const user = data.users.find((u) => u.id === payload.id);
    if (!user) return res.status(401).json({ error: "User not found" });
    req.user = user;
    next();
  } catch (e) {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
}

function adminRequired(req, res, next) {
  if (!req.user || !req.user.isAdmin) {
    return res.status(403).json({ error: "Developer/admin access required" });
  }
  next();
}

// True if the requester owns the resource OR is a developer/admin.
function canManage(user, ownerId) {
  return !!user && (user.isAdmin || user.id === ownerId);
}

function parseSearchQuery(q) {
  // Small helper: pulls out a likely category + cleaned keywords from a
  // free-text query, e.g. "cheap physics textbook under 500".
  const categories = ["Electronics", "Textbooks", "Drafters", "Kits", "Skills", "Notes", "Lab Equipment"];
  const lower = q.toLowerCase();
  const category = categories.find((c) => lower.includes(c.toLowerCase().split(" ")[0]));
  const priceMatch = lower.match(/under\s?\u20b9?\$?(\d+)/) || lower.match(/below\s?\u20b9?\$?(\d+)/);
  const maxPrice = priceMatch ? Number(priceMatch[1]) : null;
  const keywords = lower
    .replace(/under.*$/, "")
    .replace(/below.*$/, "")
    .replace(/cheap|affordable|good condition|please|find|me|a|an|the/g, "")
    .trim();
  return { category, maxPrice, keywords };
}

// ================= AUTH =================
app.post("/api/auth/register", (req, res) => {
  const { name, email, password, university, department, year, devCode } = req.body;
  if (!name || !email || !password) {
    return res.status(400).json({ error: "Name, email and password are required" });
  }
  const data = db.get();
  const normalizedEmail = email.trim().toLowerCase();
  // Each verified college email may only ever be used to create ONE student
  // account — this is what keeps the marketplace campus-only and trusted.
  if (data.users.find((u) => u.email.toLowerCase() === normalizedEmail)) {
    return res.status(409).json({ error: "An account with this college email already exists. Log in instead, or contact support if this wasn't you." });
  }
  // Only two roles exist: Developer and User. The single developer account
  // (the site owner) is created by signing up with the correct dev code;
  // everyone else is a full, normal User the moment they register — no
  // separate "demo"/limited account tier and no admin approval step.
  const isAdmin = !!devCode && devCode === DEV_CODE;
  // Developers are exempt from the college-domain check (they're managing
  // the platform, not necessarily enrolled), but every student account must
  // register with a verified official college email.
  if (!isAdmin) {
    const check = collegeEmailCheck(normalizedEmail);
    if (!check.ok) return res.status(400).json({ error: check.reason });
  }
  const user = {
    id: uuid(),
    name,
    email: normalizedEmail,
    password: bcrypt.hashSync(password, 10),
    university: university || "Unknown University",
    department: department || "",
    year: year || "",
    avatar: `https://api.dicebear.com/7.x/notionists/svg?seed=${encodeURIComponent(name)}`,
    coverPhoto: null,
    role: isAdmin ? "Developer" : "User",
    // Kept for display only ("Verified student" badge) — it no longer gates
    // any platform feature. Every user can sell, list, edit, review, etc.
    // the moment they sign up and log in.
    verified: true,
    isAdmin,
    rating: 0,
    ratingCount: 0,
    bio: "",
    createdAt: new Date().toISOString()
  };
  data.users.push(user);
  db.save();
  const token = jwt.sign({ id: user.id }, JWT_SECRET, { expiresIn: "7d" });
  res.json({ token, user: publicUser(user) });
});

app.post("/api/auth/login", (req, res) => {
  const { email, password } = req.body;
  const data = db.get();
  const user = data.users.find((u) => u.email.toLowerCase() === (email || "").toLowerCase());
  if (!user || !bcrypt.compareSync(password || "", user.password)) {
    return res.status(401).json({ error: "Invalid email or password" });
  }
  const token = jwt.sign({ id: user.id }, JWT_SECRET, { expiresIn: "7d" });
  res.json({ token, user: publicUser(user) });
});

app.get("/api/auth/me", authRequired, (req, res) => {
  res.json({ user: publicUser(req.user) });
});

app.put("/api/auth/me", authRequired, (req, res) => {
  const data = db.get();
  const user = data.users.find((u) => u.id === req.user.id);
  const editable = ["name", "university", "department", "year", "bio", "avatar", "coverPhoto"];
  editable.forEach((f) => {
    if (req.body[f] !== undefined) user[f] = req.body[f];
  });
  db.save();
  res.json({ user: publicUser(user) });
});

// Upload/replace the current user's display picture (dp).
app.post("/api/auth/me/avatar", authRequired, (req, res) => {
  upload.single("avatar")(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.message || "Could not upload image" });
    if (!req.file) return res.status(400).json({ error: "No image uploaded" });
    const data = db.get();
    const user = data.users.find((u) => u.id === req.user.id);
    user.avatar = req.file.path;
    db.save();
    res.json({ user: publicUser(user) });
  });
});

// Upload/replace the current user's cover/banner photo. Every registered
// user on Pivot is a potential seller, so any logged-in student can manage
// their own storefront cover photo — developers can manage anyone's (below).
app.post("/api/auth/me/cover", authRequired, (req, res) => {
  upload.single("cover")(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.message || "Could not upload image" });
    if (!req.file) return res.status(400).json({ error: "No image uploaded" });
    const data = db.get();
    const user = data.users.find((u) => u.id === req.user.id);
    user.coverPhoto = req.file.path;
    db.save();
    res.json({ user: publicUser(user) });
  });
});

app.delete("/api/auth/me/cover", authRequired, (req, res) => {
  const data = db.get();
  const user = data.users.find((u) => u.id === req.user.id);
  user.coverPhoto = null;
  db.save();
  res.json({ user: publicUser(user) });
});

// Developer-only: set/replace ANY user's display picture. This is what lets
// the developer fully manage another student's profile, photo included.
app.post("/api/admin/users/:id/avatar", authRequired, adminRequired, (req, res) => {
  upload.single("avatar")(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.message || "Could not upload image" });
    if (!req.file) return res.status(400).json({ error: "No image uploaded" });
    const data = db.get();
    const user = data.users.find((u) => u.id === req.params.id);
    if (!user) return res.status(404).json({ error: "User not found" });
    user.avatar = req.file.path;
    db.save();
    res.json({ user: publicUser(user) });
  });
});

// Developer-only: set/replace ANY user's cover/banner photo.
app.post("/api/admin/users/:id/cover", authRequired, adminRequired, (req, res) => {
  upload.single("cover")(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.message || "Could not upload image" });
    if (!req.file) return res.status(400).json({ error: "No image uploaded" });
    const data = db.get();
    const user = data.users.find((u) => u.id === req.params.id);
    if (!user) return res.status(404).json({ error: "User not found" });
    user.coverPhoto = req.file.path;
    db.save();
    res.json({ user: publicUser(user) });
  });
});

// ================= DEVELOPER / ADMIN =================
// Full control panel for the site owner: list, edit or delete any user,
// listing, conversation, message or review.
app.get("/api/admin/users", authRequired, adminRequired, (req, res) => {
  const data = db.get();
  res.json({ users: data.users.map(publicUser) });
});

app.put("/api/admin/users/:id", authRequired, adminRequired, (req, res) => {
  const data = db.get();
  const user = data.users.find((u) => u.id === req.params.id);
  if (!user) return res.status(404).json({ error: "User not found" });
  const editable = ["name", "university", "department", "year", "bio", "avatar", "coverPhoto", "verified", "isAdmin"];
  editable.forEach((f) => {
    if (req.body[f] !== undefined) user[f] = req.body[f];
  });
  db.save();
  res.json({ user: publicUser(user) });
});

app.delete("/api/admin/users/:id", authRequired, adminRequired, (req, res) => {
  const data = db.get();
  const idx = data.users.findIndex((u) => u.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: "User not found" });
  if (data.users[idx].id === req.user.id) {
    return res.status(400).json({ error: "You can't delete your own account from here" });
  }
  const userId = data.users[idx].id;
  data.users.splice(idx, 1);
  data.listings = data.listings.filter((l) => l.sellerId !== userId);
  data.reviews = data.reviews.filter((r) => r.fromUserId !== userId && r.toUserId !== userId);
  data.conversations = data.conversations.filter((c) => c.buyerId !== userId && c.sellerId !== userId);
  data.messages = data.messages.filter((m) => m.senderId !== userId && m.receiverId !== userId);
  data.saved = data.saved.filter((s) => s.userId !== userId);
  db.save();
  res.json({ ok: true });
});

app.get("/api/admin/listings", authRequired, adminRequired, (req, res) => {
  const data = db.get();
  const withSellers = data.listings.map((l) => ({
    ...l,
    seller: publicUser(data.users.find((u) => u.id === l.sellerId))
  }));
  res.json({ listings: withSellers });
});

// Full conversation list across the whole site, for the developer/admin panel.
app.get("/api/admin/conversations", authRequired, adminRequired, (req, res) => {
  const data = db.get();
  const enriched = data.conversations.map((c) => {
    const buyer = data.users.find((u) => u.id === c.buyerId);
    const seller = data.users.find((u) => u.id === c.sellerId);
    const listing = data.listings.find((l) => l.id === c.listingId);
    const msgs = data.messages.filter((m) => m.conversationId === c.id);
    return {
      id: c.id,
      buyer: publicUser(buyer),
      seller: publicUser(seller),
      listing: listing ? { id: listing.id, title: listing.title } : null,
      messageCount: msgs.length,
      lastMessageAt: msgs.length ? msgs[msgs.length - 1].createdAt : c.createdAt,
      createdAt: c.createdAt
    };
  });
  res.json({ conversations: enriched });
});

// Full review list across the whole site, for the developer/admin panel.
app.get("/api/admin/reviews", authRequired, adminRequired, (req, res) => {
  const data = db.get();
  const enriched = data.reviews.map((r) => ({
    ...r,
    from: publicUser(data.users.find((u) => u.id === r.fromUserId)),
    to: publicUser(data.users.find((u) => u.id === r.toUserId))
  }));
  res.json({ reviews: enriched });
});

// ================= LISTINGS =================
app.get("/api/listings", (req, res) => {
  const { search, category, status, sort, sellerId, minPrice, maxPrice } = req.query;
  const data = db.get();
  let results = [...data.listings];

  if (category && category !== "All") {
    results = results.filter((l) => l.category === category);
  }
  if (status && status !== "All") {
    results = results.filter((l) => l.status === status);
  } else if (!sellerId) {
    // default public browse hides sold/inactive unless viewing a seller's own list
    results = results.filter((l) => l.status !== "Inactive");
  }
  if (sellerId) {
    results = results.filter((l) => l.sellerId === sellerId);
  }
  if (minPrice) results = results.filter((l) => l.price >= Number(minPrice));
  if (maxPrice) results = results.filter((l) => l.price <= Number(maxPrice));

  if (search) {
    const { category: parsedCategory, maxPrice: parsedMax, keywords } = parseSearchQuery(search);
    if (parsedCategory) results = results.filter((l) => l.category === parsedCategory);
    if (parsedMax) results = results.filter((l) => l.price <= parsedMax);
    if (keywords) {
      const terms = keywords.split(/\s+/).filter(Boolean);
      results = results.filter((l) => {
        const haystack = `${l.title} ${l.description} ${l.subject} ${l.category}`.toLowerCase();
        return terms.some((t) => haystack.includes(t));
      });
    }
  }

  switch (sort) {
    case "price_asc":
      results.sort((a, b) => a.price - b.price);
      break;
    case "price_desc":
      results.sort((a, b) => b.price - a.price);
      break;
    case "popular":
      results.sort((a, b) => b.views - a.views);
      break;
    default:
      results.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }

  const withSellers = results.map((l) => ({
    ...l,
    seller: publicUser(data.users.find((u) => u.id === l.sellerId))
  }));

  res.json({ listings: withSellers });
});

app.get("/api/listings/:id", (req, res) => {
  const data = db.get();
  const listing = data.listings.find((l) => l.id === req.params.id);
  if (!listing) return res.status(404).json({ error: "Listing not found" });
  listing.views = (listing.views || 0) + 1;
  db.save();
  const seller = data.users.find((u) => u.id === listing.sellerId);
  res.json({ listing: { ...listing, seller: publicUser(seller) } });
});

app.post("/api/listings", authRequired, upload.array("images", 6), (req, res) => {
  const {
    title,
    category,
    subject,
    department,
    semester,
    price,
    condition,
    conditionOther,
    description,
    notes,
    type
  } = req.body;

  if (!title || !category || !price) {
    return res.status(400).json({ error: "Title, category and price are required" });
  }

  const images = (req.files || []).map((f) => f.path);

  const listing = {
    id: uuid(),
    sellerId: req.user.id,
    title,
    category,
    subject: subject || "",
    department: department || "",
    semester: semester || "",
    price: Number(price),
    condition: condition === "Other" ? conditionOther || "Other" : condition || "Good",
    description: description || "",
    notes: notes || "",
    type: type || "Sell", // Sell | Rent | Donate | Exchange
    images: images.length ? images : ["/img/placeholder.svg"],
    status: "Active",
    views: 0,
    createdAt: new Date().toISOString()
  };

  const data = db.get();
  data.listings.push(listing);
  db.save();
  res.status(201).json({ listing });
});

app.put("/api/listings/:id", authRequired, (req, res, next) => {
  // Only parse as multipart when the client is actually sending one (i.e.
  // it's managing images). Plain JSON edits (status change, price, etc.)
  // skip multer entirely.
  if ((req.headers["content-type"] || "").startsWith("multipart/form-data")) {
    return upload.array("images", 6)(req, res, (err) => {
      if (err) return res.status(400).json({ error: err.message || "Could not upload image" });
      next();
    });
  }
  next();
}, (req, res) => {
  const data = db.get();
  const listing = data.listings.find((l) => l.id === req.params.id);
  if (!listing) return res.status(404).json({ error: "Listing not found" });
  if (!canManage(req.user, listing.sellerId)) return res.status(403).json({ error: "Not your listing" });

  const editable = ["title", "price", "description", "condition", "status", "notes"];
  // Developers/admins can also correct category, subject and department.
  if (req.user.isAdmin) editable.push("category", "subject", "department", "semester", "type");
  editable.forEach((f) => {
    if (req.body[f] !== undefined) listing[f] = f === "price" ? Number(req.body[f]) : req.body[f];
  });

  // Full image management: the client sends `existingImages` — a JSON array
  // of the current /uploads URLs it wants to KEEP, already in the final
  // display order (removed ones simply aren't included, reordering is just
  // reordering the array) — plus any newly uploaded files, which are
  // appended after the kept images.
  if (req.body.existingImages !== undefined) {
    let kept = [];
    try {
      kept = JSON.parse(req.body.existingImages);
      if (!Array.isArray(kept)) kept = [];
    } catch (e) {
      kept = [];
    }
    // Only allow URLs that actually belonged to this listing, to prevent
    // arbitrary image injection.
    kept = kept.filter((url) => listing.images.includes(url));
    const newOnes = (req.files || []).map((f) => f.path);
    const finalImages = [...kept, ...newOnes];
    listing.images = finalImages.length ? finalImages : ["/img/placeholder.svg"];
  }

  db.save();
  res.json({ listing });
});

app.delete("/api/listings/:id", authRequired, (req, res) => {
  const data = db.get();
  const idx = data.listings.findIndex((l) => l.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: "Listing not found" });
  if (!canManage(req.user, data.listings[idx].sellerId)) return res.status(403).json({ error: "Not your listing" });
  data.listings.splice(idx, 1);
  db.save();
  res.json({ ok: true });
});

// ================= SAVED ITEMS =================
app.get("/api/saved", authRequired, (req, res) => {
  const data = db.get();
  const savedIds = data.saved.filter((s) => s.userId === req.user.id).map((s) => s.listingId);
  const listings = data.listings
    .filter((l) => savedIds.includes(l.id))
    .map((l) => ({ ...l, seller: publicUser(data.users.find((u) => u.id === l.sellerId)) }));
  res.json({ listings });
});

app.post("/api/saved/:listingId", authRequired, (req, res) => {
  const data = db.get();
  const exists = data.saved.find((s) => s.userId === req.user.id && s.listingId === req.params.listingId);
  if (!exists) {
    data.saved.push({ id: uuid(), userId: req.user.id, listingId: req.params.listingId });
    db.save();
  }
  res.json({ ok: true });
});

app.delete("/api/saved/:listingId", authRequired, (req, res) => {
  const data = db.get();
  data.saved = data.saved.filter((s) => !(s.userId === req.user.id && s.listingId === req.params.listingId));
  db.save();
  res.json({ ok: true });
});

// ================= CONVERSATIONS & MESSAGES =================
app.get("/api/conversations", authRequired, (req, res) => {
  const data = db.get();
  const mine = data.conversations.filter(
    (c) =>
      (c.buyerId === req.user.id || c.sellerId === req.user.id) &&
      !(c.deletedFor || []).includes(req.user.id)
  );
  const enriched = mine
    .map((c) => {
      const otherId = c.buyerId === req.user.id ? c.sellerId : c.buyerId;
      const other = data.users.find((u) => u.id === otherId);
      const listing = data.listings.find((l) => l.id === c.listingId);
      const msgs = data.messages.filter((m) => m.conversationId === c.id);
      const last = msgs[msgs.length - 1];
      const unread = msgs.filter((m) => m.senderId !== req.user.id && !m.read).length;
      return {
        id: c.id,
        listing: listing ? { id: listing.id, title: listing.title, image: listing.images[0], price: listing.price } : null,
        otherUser: publicUser(other),
        lastMessage: last ? last.text : null,
        lastMessageAt: last ? last.createdAt : c.createdAt,
        unread
      };
    })
    .sort((a, b) => new Date(b.lastMessageAt) - new Date(a.lastMessageAt));
  res.json({ conversations: enriched });
});

app.post("/api/conversations", authRequired, (req, res) => {
  const { listingId } = req.body;
  const data = db.get();
  const listing = data.listings.find((l) => l.id === listingId);
  if (!listing) return res.status(404).json({ error: "Listing not found" });
  if (listing.sellerId === req.user.id) {
    return res.status(400).json({ error: "You cannot message yourself about your own listing" });
  }
  let convo = data.conversations.find(
    (c) => c.listingId === listingId && c.buyerId === req.user.id && c.sellerId === listing.sellerId
  );
  if (!convo) {
    convo = {
      id: uuid(),
      listingId,
      buyerId: req.user.id,
      sellerId: listing.sellerId,
      deletedFor: [],
      createdAt: new Date().toISOString()
    };
    data.conversations.push(convo);
    db.save();
  } else if ((convo.deletedFor || []).length) {
    convo.deletedFor = convo.deletedFor.filter((id) => id !== req.user.id);
    db.save();
  }
  res.json({ conversation: convo });
});

// Delete a chat. Regular users only hide it from their own inbox (the other
// person keeps their copy); developers/admins can wipe it completely.
app.delete("/api/conversations/:id", authRequired, (req, res) => {
  const data = db.get();
  const convo = data.conversations.find((c) => c.id === req.params.id);
  if (!convo) return res.status(404).json({ error: "Conversation not found" });
  if (convo.buyerId !== req.user.id && convo.sellerId !== req.user.id && !req.user.isAdmin) {
    return res.status(403).json({ error: "Not part of this conversation" });
  }
  if (req.user.isAdmin) {
    data.conversations = data.conversations.filter((c) => c.id !== req.params.id);
    data.messages = data.messages.filter((m) => m.conversationId !== req.params.id);
  } else {
    convo.deletedFor = Array.from(new Set([...(convo.deletedFor || []), req.user.id]));
  }
  db.save();
  res.json({ ok: true });
});

app.get("/api/conversations/:id/messages", authRequired, (req, res) => {
  const data = db.get();
  const convo = data.conversations.find((c) => c.id === req.params.id);
  if (!convo) return res.status(404).json({ error: "Conversation not found" });
  if (convo.buyerId !== req.user.id && convo.sellerId !== req.user.id) {
    return res.status(403).json({ error: "Not part of this conversation" });
  }
  const msgs = data.messages.filter((m) => m.conversationId === req.params.id);
  msgs.forEach((m) => {
    if (m.senderId !== req.user.id) m.read = true;
  });
  db.save();
  res.json({ messages: msgs, conversation: convo });
});

app.post("/api/messages", authRequired, (req, res) => {
  const { conversationId, text } = req.body;
  if (!text || !text.trim()) return res.status(400).json({ error: "Message text required" });
  const data = db.get();
  const convo = data.conversations.find((c) => c.id === conversationId);
  if (!convo) return res.status(404).json({ error: "Conversation not found" });
  if (convo.buyerId !== req.user.id && convo.sellerId !== req.user.id) {
    return res.status(403).json({ error: "Not part of this conversation" });
  }
  const receiverId = convo.buyerId === req.user.id ? convo.sellerId : convo.buyerId;
  const message = {
    id: uuid(),
    conversationId,
    senderId: req.user.id,
    receiverId,
    text: text.trim(),
    read: false,
    createdAt: new Date().toISOString()
  };
  data.messages.push(message);

  data.notifications.push({
    id: uuid(),
    userId: receiverId,
    type: "message",
    text: `New message from ${req.user.name}`,
    read: false,
    createdAt: new Date().toISOString()
  });

  db.save();
  io.to(receiverId).emit("new_message", message);
  io.to(receiverId).emit("notification", { type: "message", from: req.user.name });
  res.status(201).json({ message });
});

// Sender can delete their own message; developers/admins can delete any.
app.delete("/api/messages/:id", authRequired, (req, res) => {
  const data = db.get();
  const idx = data.messages.findIndex((m) => m.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: "Message not found" });
  if (!canManage(req.user, data.messages[idx].senderId)) {
    return res.status(403).json({ error: "You can only delete your own messages" });
  }
  data.messages.splice(idx, 1);
  db.save();
  res.json({ ok: true });
});

// ================= REVIEWS =================
app.post("/api/reviews", authRequired, (req, res) => {
  const { toUserId, listingId, rating, comment } = req.body;
  if (!toUserId || !rating) return res.status(400).json({ error: "toUserId and rating are required" });
  if (toUserId === req.user.id) return res.status(400).json({ error: "You can't review yourself" });
  const data = db.get();
  const review = {
    id: uuid(),
    fromUserId: req.user.id,
    toUserId,
    listingId: listingId || null,
    rating: Math.max(1, Math.min(5, Number(rating))),
    comment: comment || "",
    createdAt: new Date().toISOString()
  };
  data.reviews.push(review);

  const target = data.users.find((u) => u.id === toUserId);
  if (target) {
    const total = target.rating * target.ratingCount + review.rating;
    target.ratingCount += 1;
    target.rating = Math.round((total / target.ratingCount) * 10) / 10;
  }
  db.save();
  res.status(201).json({ review });
});

app.delete("/api/reviews/:id", authRequired, (req, res) => {
  const data = db.get();
  const idx = data.reviews.findIndex((r) => r.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: "Review not found" });
  if (!canManage(req.user, data.reviews[idx].fromUserId)) {
    return res.status(403).json({ error: "Not your review" });
  }
  const review = data.reviews[idx];
  const target = data.users.find((u) => u.id === review.toUserId);
  data.reviews.splice(idx, 1);
  if (target) {
    const remaining = data.reviews.filter((r) => r.toUserId === target.id);
    target.ratingCount = remaining.length;
    target.rating = remaining.length
      ? Math.round((remaining.reduce((sum, r) => sum + r.rating, 0) / remaining.length) * 10) / 10
      : 0;
  }
  db.save();
  res.json({ ok: true });
});

app.get("/api/reviews/user/:userId", (req, res) => {
  const data = db.get();
  const reviews = data.reviews
    .filter((r) => r.toUserId === req.params.userId)
    .map((r) => ({ ...r, from: publicUser(data.users.find((u) => u.id === r.fromUserId)) }));
  res.json({ reviews });
});

// ================= NOTIFICATIONS =================
app.get("/api/notifications", authRequired, (req, res) => {
  const data = db.get();
  const notifs = data.notifications
    .filter((n) => n.userId === req.user.id)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  res.json({ notifications: notifs });
});

app.post("/api/notifications/:id/read", authRequired, (req, res) => {
  const data = db.get();
  const n = data.notifications.find((n) => n.id === req.params.id && n.userId === req.user.id);
  if (n) {
    n.read = true;
    db.save();
  }
  res.json({ ok: true });
});

// ================= UNIVERSITY RECOMMENDED RESOURCES =================
// "Books & Resources Recommended by University Syllabus" — fully managed by
// the developer. Students first pick a university, then browse that
// university's official/recommended books & materials organized by branch,
// semester and subject. Pivot never sells these itself — each card links
// out via an affiliate link.

// ---------- Universities ----------
app.get("/api/universities", (req, res) => {
  const data = db.get();
  const list = [...data.universities].sort((a, b) => a.name.localeCompare(b.name));
  // Attach a resource count so the picker page can show "42 resources" etc.
  const withCounts = list.map((u) => ({
    ...u,
    resourceCount: data.resources.filter((r) => r.universityId === u.id && r.visible).length
  }));
  res.json({ universities: withCounts });
});

app.get("/api/universities/:id", (req, res) => {
  const data = db.get();
  const uni = data.universities.find((u) => u.id === req.params.id);
  if (!uni) return res.status(404).json({ error: "University not found" });
  res.json({ university: uni });
});

app.post("/api/universities", authRequired, adminRequired, upload.single("logo"), (req, res) => {
  const { name, shortName, description } = req.body;
  if (!name) return res.status(400).json({ error: "University name is required" });
  const data = db.get();
  const university = {
    id: uuid(),
    name,
    shortName: shortName || name,
    description: description || "",
    logo: req.file ? req.file.path : (req.body.logo || "/img/textbook.svg"),
    createdAt: new Date().toISOString()
  };
  data.universities.push(university);
  db.save();
  res.status(201).json({ university });
});

app.put("/api/universities/:id", authRequired, adminRequired, upload.single("logo"), (req, res) => {
  const data = db.get();
  const uni = data.universities.find((u) => u.id === req.params.id);
  if (!uni) return res.status(404).json({ error: "University not found" });
  const editable = ["name", "shortName", "description"];
  editable.forEach((f) => {
    if (req.body[f] !== undefined) uni[f] = req.body[f];
  });
  if (req.file) uni.logo = req.file.path;
  db.save();
  res.json({ university: uni });
});

app.delete("/api/universities/:id", authRequired, adminRequired, (req, res) => {
  const data = db.get();
  const idx = data.universities.findIndex((u) => u.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: "University not found" });
  // Cascade: remove every resource that belonged to this university too, so
  // the admin always has full, clean control over this module.
  data.resources = data.resources.filter((r) => r.universityId !== req.params.id);
  data.universities.splice(idx, 1);
  db.save();
  res.json({ ok: true });
});

// ---------- Resources (books & study materials) ----------
// Public listing is scoped to one university at a time (students pick the
// university first). Hidden (visible:false) resources are only ever
// returned to the developer, never to students.
app.get("/api/universities/:universityId/resources", (req, res) => {
  const { branch, semester, subject, search } = req.query;
  const includeHidden = req.query.includeHidden === "1" && req.headers.authorization;
  const data = db.get();

  let results = data.resources.filter((r) => r.universityId === req.params.universityId);

  if (includeHidden) {
    // Only trust includeHidden if the caller is actually the developer.
    try {
      const token = req.headers.authorization.replace("Bearer ", "");
      const payload = jwt.verify(token, JWT_SECRET);
      const user = data.users.find((u) => u.id === payload.id);
      if (!user || !user.isAdmin) results = results.filter((r) => r.visible);
    } catch (e) {
      results = results.filter((r) => r.visible);
    }
  } else {
    results = results.filter((r) => r.visible);
  }

  if (branch && branch !== "All") results = results.filter((r) => r.branch === branch);
  if (semester && semester !== "All") results = results.filter((r) => r.semester === semester);
  if (subject && subject !== "All") results = results.filter((r) => r.subject === subject);
  if (search) {
    const q = search.toLowerCase();
    results = results.filter((r) => `${r.title} ${r.author} ${r.subject} ${r.description}`.toLowerCase().includes(q));
  }
  results.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  res.json({ resources: results });
});

app.get("/api/resources/:id", (req, res) => {
  const data = db.get();
  const resource = data.resources.find((r) => r.id === req.params.id);
  if (!resource) return res.status(404).json({ error: "Resource not found" });
  res.json({ resource });
});

app.post("/api/resources", authRequired, adminRequired, upload.single("image"), (req, res) => {
  const { universityId, branch, semester, subject, title, author, publisher, price, description, affiliateLink, badge, visible } = req.body;
  if (!universityId || !title || !affiliateLink) {
    return res.status(400).json({ error: "University, title and affiliate link are required" });
  }
  const data = db.get();
  if (!data.universities.find((u) => u.id === universityId)) {
    return res.status(400).json({ error: "Unknown university" });
  }
  const resource = {
    id: uuid(),
    universityId,
    branch: branch || "All Branches",
    semester: semester || "",
    subject: subject || "",
    title,
    author: author || "",
    publisher: publisher || "",
    price: price ? Number(price) : null,
    description: description || "",
    affiliateLink,
    badge: badge || "Recommended by University Syllabus",
    image: req.file ? req.file.path : (req.body.image || "/img/textbook.svg"),
    visible: visible === undefined ? true : visible === "true" || visible === true,
    createdAt: new Date().toISOString()
  };
  data.resources.push(resource);
  db.save();
  res.status(201).json({ resource });
});

app.put("/api/resources/:id", authRequired, adminRequired, upload.single("image"), (req, res) => {
  const data = db.get();
  const resource = data.resources.find((r) => r.id === req.params.id);
  if (!resource) return res.status(404).json({ error: "Resource not found" });
  if (req.body.universityId && !data.universities.find((u) => u.id === req.body.universityId)) {
    return res.status(400).json({ error: "Unknown university" });
  }
  const editable = ["universityId", "branch", "semester", "subject", "title", "author", "publisher", "description", "affiliateLink", "badge"];
  editable.forEach((f) => {
    if (req.body[f] !== undefined) resource[f] = req.body[f];
  });
  if (req.body.price !== undefined) resource.price = req.body.price ? Number(req.body.price) : null;
  if (req.body.visible !== undefined) resource.visible = req.body.visible === "true" || req.body.visible === true;
  if (req.file) resource.image = req.file.path;
  db.save();
  res.json({ resource });
});

app.delete("/api/resources/:id", authRequired, adminRequired, (req, res) => {
  const data = db.get();
  const idx = data.resources.findIndex((r) => r.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: "Resource not found" });
  data.resources.splice(idx, 1);
  db.save();
  res.json({ ok: true });
});

// ================= USERS (public profile) =================
app.get("/api/users/:id", (req, res) => {
  const data = db.get();
  const user = data.users.find((u) => u.id === req.params.id);
  if (!user) return res.status(404).json({ error: "User not found" });
  res.json({ user: publicUser(user) });
});

// ---------- SPA fallback for frontend pages ----------
app.get("*", (req, res, next) => {
  if (req.path.startsWith("/api") || req.path.startsWith("/uploads")) return next();
  const filePath = path.join(__dirname, "public", req.path);
  if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    return res.sendFile(filePath);
  }
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

// ---------- Socket.io realtime ----------
io.on("connection", (socket) => {
  socket.on("join", (userId) => {
    if (userId) socket.join(userId);
  });
});

// ---------- Global error handler ----------
// Catches multer errors (bad file type, over the size limit, etc.) and any
// other thrown/next(err) errors from routes above, and always responds with
// JSON so the frontend's toast messages show something meaningful instead
// of a raw HTML error page.
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  console.error(err);
  const status = err.status || 400;
  res.status(status).json({ error: err.message || "Something went wrong" });
});

db.init().then(() => {
  server.listen(PORT, () => {
    console.log(`\n  Pivot server running → http://localhost:${PORT}\n`);
  });
}).catch((err) => {
  console.error("Failed to start:", err);
  process.exit(1);
});
