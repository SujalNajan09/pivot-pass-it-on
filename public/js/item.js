// item.js
(async function () {
  if (!Pivot.requireAuth()) return;
  Pivot.renderNavbar("browse");
  Pivot.initSocket();

  const params = new URLSearchParams(window.location.search);
  const id = params.get("id");
  const root = document.getElementById("item-root");
  if (!id) { root.innerHTML = `<div class="empty-state"><h3>Item not found</h3></div>`; return; }

  const CONDITION_ORDER = ["Damaged", "Bad", "Fair", "Okay", "Good", "Like New"];

  let listing;
  try {
    const res = await Pivot.api(`/listings/${id}`);
    listing = res.listing;
  } catch (e) {
    root.innerHTML = `<div class="empty-state"><h3>This listing isn't available</h3><p>${e.message}</p></div>`;
    return;
  }

  document.getElementById("page-title").textContent = `${listing.title} — Pivot`;
  const me = Pivot.getUser();
  const isMine = listing.sellerId === me.id;
  const canManage = Pivot.canManageListing(listing);
  const savedIds = await getSavedIds();
  const isSaved = savedIds.has(listing.id);
  const condIdx = CONDITION_ORDER.indexOf(listing.condition);

  const [{ reviews }] = await Promise.all([
    Pivot.api(`/reviews/user/${listing.sellerId}`).catch(() => ({ reviews: [] }))
  ]);

  root.innerHTML = `
    <a href="/listings.html?browse=1" class="row gap-8 muted small" style="margin-bottom:18px;">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m15 18-6-6 6-6"/></svg>
      Back to browsing
    </a>
    <div class="split">
      <div>
        <div class="gallery-main">
          <img id="main-img" src="${listing.images[0]}" alt="${listing.title}" />
        </div>
        <div class="gallery-thumbs" id="thumbs">
          ${listing.images.map((img, i) => `<img src="${img}" class="${i === 0 ? "active" : ""}" data-src="${img}" />`).join("")}
        </div>

        <div class="card" style="padding:22px; margin-top:28px;">
          <h3 style="margin-bottom:12px;">Description</h3>
          <p class="muted" style="line-height:1.6;">${listing.description || "No description provided."}</p>
          ${listing.notes ? `<div style="margin-top:14px; padding:14px; background:var(--mist); border-radius:10px;"><strong class="small">Seller's note:</strong><p class="small muted" style="margin-top:4px;">${listing.notes}</p></div>` : ""}
        </div>
      </div>

      <div>
        <div class="row between" style="align-items:flex-start;">
          <span class="listing-cat">${listing.category}${listing.subject ? " · " + listing.subject : ""}</span>
          <span class="listing-status status-${listing.status}">${listing.status}</span>
        </div>
        <h1 style="font-size:1.7rem; margin:8px 0 14px;">${listing.title}</h1>

        <div class="row gap-12" style="align-items:baseline; margin-bottom:6px;">
          <span class="listing-price" style="font-size:2rem;">₹${listing.price}</span>
        </div>
        <p class="small muted" style="margin-bottom:20px;">${listing.views} views · Listed ${Pivot.timeAgo(listing.createdAt)}</p>

        <div class="card" style="padding:18px; margin-bottom:18px;">
          <div class="row between" style="margin-bottom:6px;">
            <span class="small" style="font-weight:600;">Condition</span>
            <span class="small muted">${listing.condition}</span>
          </div>
          <div class="condition-scale">
            ${CONDITION_ORDER.map((c, i) => `<span class="${i <= condIdx ? "on" : ""}"></span>`).join("")}
          </div>
          <div class="row gap-16" style="margin-top:14px; flex-wrap:wrap;">
            ${listing.department ? `<div class="small muted">Dept: <strong style="color:var(--ink)">${listing.department}</strong></div>` : ""}
            ${listing.semester ? `<div class="small muted">Semester: <strong style="color:var(--ink)">${listing.semester}</strong></div>` : ""}
            <div class="small muted">Type: <strong style="color:var(--ink)">${listing.type}</strong></div>
          </div>
        </div>

        <div class="card seller-card" style="margin-bottom:18px;">
          <a href="/profile.html?id=${listing.seller.id}">
            <img src="${listing.seller.avatar}" class="avatar lg" alt="${listing.seller.name}" />
          </a>
          <div style="flex:1;">
            <div class="row gap-8" style="align-items:center;">
              <a href="/profile.html?id=${listing.seller.id}"><strong>${listing.seller.name}</strong></a>
              ${listing.seller.verified ? `<span class="verified-badge"><svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l2.4 6.6L21 9l-5 4.4L17.4 20 12 16.5 6.6 20 8 13.4 3 9l6.6-.4z"/></svg>Verified</span>` : ""}
            </div>
            <div class="small muted">${listing.seller.university}${listing.seller.department ? " · " + listing.seller.department : ""}</div>
            <div class="small muted">⭐ ${listing.seller.rating || "New"} ${reviews.length ? `(${reviews.length} reviews)` : ""}</div>
          </div>
        </div>

        <div class="row gap-12" style="margin-bottom:12px;">
          ${!isMine ? `<button class="btn btn-primary btn-block" id="connect-btn">Connect with Seller</button>` : ""}
        </div>
        <div class="row gap-12" style="margin-bottom:12px;">
          <button class="btn btn-outline" id="save-btn" style="flex:1;">${isSaved ? "♥ Saved" : "♡ Save"}</button>
          <button class="btn btn-outline" id="share-btn" style="flex:1;">Share</button>
          ${!isMine ? `<button class="btn btn-outline" id="review-seller-btn" style="flex:1;">Leave a Review</button>` : `<button class="btn btn-outline" id="report-btn" style="flex:1;">Report</button>`}
        </div>
        ${canManage ? `
        <div class="row gap-12">
          <button class="btn btn-outline btn-block" id="edit-listing-btn">${isMine ? "Edit listing" : "Edit (Developer)"}</button>
          <button class="btn btn-danger btn-block" id="delete-listing-btn">${isMine ? "Delete listing" : "Delete (Developer)"}</button>
        </div>` : ""}

        <div class="card" style="padding:20px; margin-top:24px;">
          <h3 style="margin-bottom:14px;">Reviews for ${listing.seller.name}</h3>
          <div id="reviews-list">
            ${reviews.length ? reviews.map((r) => `
              <div style="padding:12px 0; border-top:1px solid var(--line);">
                <div class="row gap-8" style="align-items:center; margin-bottom:4px;">
                  <img src="${r.from?.avatar}" class="avatar" style="width:26px; height:26px;" />
                  <strong class="small">${r.from?.name || "Student"}</strong>
                  <span class="small muted">${"⭐".repeat(r.rating)}</span>
                </div>
                ${r.comment ? `<p class="small muted">${r.comment}</p>` : ""}
              </div>
            `).join("") : `<p class="small muted">No reviews yet.</p>`}
          </div>
        </div>
      </div>
    </div>
  `;

  document.querySelectorAll("#thumbs img").forEach((t) => {
    t.addEventListener("click", () => {
      document.getElementById("main-img").src = t.dataset.src;
      document.querySelectorAll("#thumbs img").forEach((x) => x.classList.remove("active"));
      t.classList.add("active");
    });
  });

  document.getElementById("connect-btn")?.addEventListener("click", async () => {
    try {
      const { conversation } = await Pivot.api("/conversations", { method: "POST", body: { listingId: listing.id } });
      window.location.href = `/messages.html?c=${conversation.id}`;
    } catch (e) {
      Pivot.toast(e.message, "error");
    }
  });

  document.getElementById("save-btn")?.addEventListener("click", async (e) => {
    const btn = e.target;
    const nowSaved = btn.textContent.includes("Saved");
    try {
      if (nowSaved) {
        await Pivot.api(`/saved/${listing.id}`, { method: "DELETE" });
        btn.textContent = "♡ Save";
      } else {
        await Pivot.api(`/saved/${listing.id}`, { method: "POST" });
        btn.textContent = "♥ Saved";
        Pivot.toast("Saved to your wishlist", "success");
      }
      invalidateSavedCache();
    } catch (err) { Pivot.toast(err.message, "error"); }
  });

  document.getElementById("share-btn")?.addEventListener("click", () => {
    navigator.clipboard?.writeText(window.location.href);
    Pivot.toast("Link copied to clipboard", "success");
  });

  document.getElementById("report-btn")?.addEventListener("click", () => {
    Pivot.toast("Thanks — our team will review this listing.", "success");
  });

  document.getElementById("edit-listing-btn")?.addEventListener("click", () => {
    openListingEditModal(listing, () => window.location.reload());
  });

  document.getElementById("delete-listing-btn")?.addEventListener("click", async () => {
    if (!confirm(`Delete "${listing.title}"? This can't be undone.`)) return;
    try {
      await Pivot.api(`/listings/${listing.id}`, { method: "DELETE" });
      Pivot.toast("Listing deleted", "success");
      window.location.href = isMine ? "/listings.html" : "/listings.html?browse=1";
    } catch (e) {
      Pivot.toast(e.message, "error");
    }
  });

  document.getElementById("review-seller-btn")?.addEventListener("click", () => {
    Pivot.openReviewModal(listing.seller.id, listing.id, () => window.location.reload());
  });
})();
