// api.js — shared across every page: auth/session, fetch wrapper, navbar, toasts.

const Pivot = (() => {
  const TOKEN_KEY = "pivot_token";
  const USER_KEY = "pivot_user";
  let socket = null;

  function getToken() { return localStorage.getItem(TOKEN_KEY); }
  function getUser() {
    try { return JSON.parse(localStorage.getItem(USER_KEY)); } catch (e) { return null; }
  }
  function setSession(token, user) {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  }
  function clearSession() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  }
  function isLoggedIn() { return !!getToken(); }
  function isAdmin() { return !!getUser()?.isAdmin; }
  // Only two roles exist: Developer and User. Every logged-in user — of
  // either role — can sell, list, edit their own listings, edit their
  // profile, and use all normal platform features automatically.
  function canSell() { return isLoggedIn(); }
  function canManageListing(listing) {
    const u = getUser();
    if (!u || !listing) return false;
    return !!u.isAdmin || u.id === listing.sellerId;
  }

  async function api(path, { method = "GET", body, isForm = false } = {}) {
    const headers = {};
    const token = getToken();
    if (token) headers["Authorization"] = `Bearer ${token}`;
    if (!isForm && body) headers["Content-Type"] = "application/json";

    const res = await fetch(`/api${path}`, {
      method,
      headers,
      body: isForm ? body : body ? JSON.stringify(body) : undefined
    });

    let data = {};
    try { data = await res.json(); } catch (e) { /* no body */ }

    if (!res.ok) {
      if (res.status === 401 && path !== "/auth/login") {
        clearSession();
      }
      throw new Error(data.error || "Something went wrong");
    }
    return data;
  }

  function toast(message, type = "default") {
    let root = document.getElementById("toast-root");
    if (!root) {
      root = document.createElement("div");
      root.id = "toast-root";
      document.body.appendChild(root);
    }
    const el = document.createElement("div");
    el.className = `toast ${type}`;
    el.textContent = message;
    root.appendChild(el);
    setTimeout(() => el.remove(), 3600);
  }

  function requireAuth() {
    if (!isLoggedIn()) {
      window.location.href = "/index.html";
      return false;
    }
    return true;
  }

  function timeAgo(iso) {
    const diff = (Date.now() - new Date(iso).getTime()) / 1000;
    if (diff < 60) return "Just now";
    if (diff < 3600) return `${Math.floor(diff / 60)} min ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)} hr ago`;
    if (diff < 172800) return "Yesterday";
    return new Date(iso).toLocaleDateString();
  }

  function initials(name) {
    return (name || "?").split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  }

  const NAV_ICONS = {
    bell: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>`,
    msg: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`
  };

  function renderNavbar(active) {
    const root = document.getElementById("navbar-root");
    if (!root) return;
    const user = getUser();
    const links = [
      { href: "/dashboard.html", label: "Dashboard", key: "dashboard" },
      { href: "/listings.html", label: "My Listings", key: "listings", mineOnly: true },
      { href: "/listings.html?browse=1", label: "Browse", key: "browse" },
      { href: "/resources.html", label: "Recommended Resources", key: "resources" },
      { href: "/messages.html", label: "Messages", key: "messages" },
      { href: "/profile.html", label: "Profile", key: "profile" }
    ];
    if (user?.isAdmin) links.push({ href: "/admin.html", label: "Admin", key: "admin" });

    root.innerHTML = `
      <div class="navbar">
        <div class="navbar-inner">
          <a href="/dashboard.html" class="brand">
            <span class="brand-mark">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 3v6h-6"/></svg>
            </span>
            <span class="brand-text">
              <h1 class="brand-h1">Pivot</h1>
              <h6 class="brand-tagline">Pass it on</h6>
            </span>
            ${user?.isAdmin ? `<span class="admin-pill">Developer</span>` : ""}
          </a>
          <div class="nav-links">
            ${links.filter(l => !l.mineOnly || true).map(l => `<a href="${l.href}" class="${active === l.key ? "active" : ""}">${l.label}</a>`).join("")}
          </div>
          <div class="nav-right">
            <a href="/sell.html" class="btn btn-primary btn-sm">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>
              Sell Now
            </a>
            <button class="icon-btn" id="nav-notif-btn" title="Notifications">
              ${NAV_ICONS.bell}
              <span class="badge-dot" id="notif-dot" style="display:none"></span>
            </button>
            <a href="/profile.html">
              ${user?.avatar ? `<img src="${user.avatar}" class="avatar" alt="${user.name}"/>` : `<div class="avatar row" style="align-items:center;justify-content:center;font-weight:700;color:var(--blue)">${initials(user?.name)}</div>`}
            </a>
          </div>
        </div>
      </div>
    `;

    document.getElementById("nav-notif-btn")?.addEventListener("click", () => {
      window.location.href = "/messages.html";
    });

    if (isLoggedIn()) refreshNotifDot();
  }

  async function refreshNotifDot() {
    try {
      const { notifications } = await api("/notifications");
      const dot = document.getElementById("notif-dot");
      if (dot) dot.style.display = notifications.some((n) => !n.read) ? "block" : "none";
    } catch (e) { /* ignore */ }
  }

  function initSocket() {
    if (socket || !isLoggedIn() || typeof io === "undefined") return null;
    socket = io();
    socket.emit("join", getUser()?.id);
    socket.on("notification", () => refreshNotifDot());
    return socket;
  }

  function logout() {
    clearSession();
    window.location.href = "/index.html";
  }

  async function uploadAvatar(file) {
    const fd = new FormData();
    fd.append("avatar", file);
    const { user } = await api("/auth/me/avatar", { method: "POST", body: fd, isForm: true });
    setSession(getToken(), user);
    return user;
  }

  // Developer-only: upload/replace another user's avatar.
  async function uploadAvatarFor(userId, file) {
    const fd = new FormData();
    fd.append("avatar", file);
    const { user } = await api(`/admin/users/${userId}/avatar`, { method: "POST", body: fd, isForm: true });
    return user;
  }

  // Cover/banner photo — every logged-in student is a potential seller and
  // can manage their own storefront cover; developers can manage anyone's.
  async function uploadCover(file) {
    const fd = new FormData();
    fd.append("cover", file);
    const { user } = await api("/auth/me/cover", { method: "POST", body: fd, isForm: true });
    setSession(getToken(), user);
    return user;
  }

  async function uploadCoverFor(userId, file) {
    const fd = new FormData();
    fd.append("cover", file);
    const { user } = await api(`/admin/users/${userId}/cover`, { method: "POST", body: fd, isForm: true });
    return user;
  }

  async function removeCover() {
    const { user } = await api("/auth/me/cover", { method: "DELETE" });
    setSession(getToken(), user);
    return user;
  }

  // Shared client-side guard before any image upload — catches bad
  // files immediately instead of letting a vague server error surface.
  function validateImageFile(file) {
    if (!file) return "No file selected";
    if (!/^image\//.test(file.type)) return "Please choose an image file (JPG, PNG, WEBP, etc.)";
    if (file.size > 8 * 1024 * 1024) return "Image is too large — please choose one under 8MB";
    return null;
  }

  // Reusable "leave a review" modal — used on seller profiles and item pages.
  function openReviewModal(toUserId, listingId, onSubmitted) {
    if (!requireAuth()) return;
    if (getUser()?.id === toUserId) { toast("You can't review yourself.", "error"); return; }
    const overlay = document.createElement("div");
    overlay.style.cssText = "position:fixed; inset:0; background:rgba(15,23,42,0.5); display:flex; align-items:center; justify-content:center; z-index:200;";
    overlay.innerHTML = `
      <div class="card" style="padding:26px; width:100%; max-width:380px;">
        <h3 style="margin-bottom:14px;">Leave a review</h3>
        <div class="star-picker" id="star-picker" style="font-size:1.7rem; letter-spacing:4px; cursor:pointer; margin-bottom:14px;">
          ${[1, 2, 3, 4, 5].map((n) => `<span data-star="${n}" style="opacity:0.3;">★</span>`).join("")}
        </div>
        <div class="field"><label>Comment</label><textarea id="review-comment" placeholder="How was the transaction?"></textarea></div>
        <div class="row gap-10">
          <button class="btn btn-outline btn-block" id="review-cancel">Cancel</button>
          <button class="btn btn-primary btn-block" id="review-submit">Submit</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    let rating = 5;
    const stars = overlay.querySelectorAll("[data-star]");
    function paint() {
      stars.forEach((s) => { s.style.opacity = Number(s.dataset.star) <= rating ? "1" : "0.3"; });
    }
    paint();
    stars.forEach((s) => s.addEventListener("click", () => { rating = Number(s.dataset.star); paint(); }));
    overlay.querySelector("#review-cancel").addEventListener("click", () => overlay.remove());
    overlay.querySelector("#review-submit").addEventListener("click", async () => {
      try {
        await api("/reviews", {
          method: "POST",
          body: { toUserId, listingId: listingId || null, rating, comment: document.getElementById("review-comment").value.trim() }
        });
        toast("Review submitted", "success");
        overlay.remove();
        if (onSubmitted) onSubmitted();
      } catch (e) { toast(e.message, "error"); }
    });
  }

  return {
    api, toast, getToken, getUser, setSession, clearSession, isLoggedIn, isAdmin,
    canSell, canManageListing,
    requireAuth, timeAgo, initials, renderNavbar, initSocket, logout,
    uploadAvatar, uploadAvatarFor, uploadCover, uploadCoverFor, removeCover,
    validateImageFile, openReviewModal
  };
})();
