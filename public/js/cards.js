// cards.js — shared listing-card rendering + save/wishlist toggle logic.

const CATEGORY_ICONS = {
  Electronics: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="2" width="16" height="20" rx="2"/><path d="M12 18h.01"/></svg>`,
  Textbooks: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V4H6.5A2.5 2.5 0 0 0 4 6.5z"/></svg>`,
  Drafters: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m14 7 5 5-9 9H5v-5z"/><path d="m18 3 3 3"/></svg>`,
  Kits: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>`,
  Skills: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/></svg>`,
  Notes: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>`,
  "Lab Equipment": `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 2v6l-5 10a2 2 0 0 0 2 3h12a2 2 0 0 0 2-3L15 8V2"/></svg>`
};

const CATEGORIES = ["Electronics", "Textbooks", "Drafters", "Kits", "Skills", "Notes", "Lab Equipment"];

// Shared condition scale with plain-language guidance, used on both the
// "List New Item" form and the listing edit modal so buyers get a
// consistent, well-understood grading system across the whole site.
const CONDITION_OPTIONS = [
  { value: "Like New", desc: "Barely used, no visible wear — looks and works brand new" },
  { value: "Good", desc: "Light signs of use, fully functional, no damage" },
  { value: "Okay", desc: "Noticeable wear and tear, but works as expected" },
  { value: "Fair", desc: "Heavily used with some cosmetic damage, still usable" },
  { value: "Bad", desc: "Significant damage or missing parts — sold as-is" },
  { value: "Other", desc: "Doesn't fit the scale above — describe it yourself" }
];

function renderCategoryStrip(container, onSelect) {
  container.innerHTML = CATEGORIES.map((c) => `
    <a class="category-pill" data-cat="${c}" href="/listings.html?browse=1&category=${encodeURIComponent(c)}">
      <span class="icon-circle">${CATEGORY_ICONS[c]}</span>
      <span>${c}</span>
    </a>
  `).join("");
  if (onSelect) {
    container.querySelectorAll(".category-pill").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.preventDefault();
        onSelect(el.dataset.cat);
      });
    });
  }
}

let savedIdsCache = null;
async function getSavedIds() {
  if (!Pivot.isLoggedIn()) return new Set();
  if (savedIdsCache) return savedIdsCache;
  try {
    const { listings } = await Pivot.api("/saved");
    savedIdsCache = new Set(listings.map((l) => l.id));
  } catch (e) {
    savedIdsCache = new Set();
  }
  return savedIdsCache;
}

function invalidateSavedCache() { savedIdsCache = null; }

function listingCardHTML(listing, saved) {
  const img = (listing.images && listing.images[0]) || "/img/placeholder.svg";
  return `
    <div class="listing-card" data-id="${listing.id}">
      <a href="/item.html?id=${listing.id}" class="listing-thumb" style="position:relative; display:block;">
        <span class="listing-status status-${listing.status}">${listing.status}</span>
        <img src="${img}" alt="${listing.title}" loading="lazy" />
      </a>
      <button class="save-btn ${saved ? "saved" : ""}" data-save="${listing.id}" title="Save item">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="${saved ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>
      </button>
      <a href="/item.html?id=${listing.id}" class="listing-body">
        <span class="listing-cat">${listing.category}</span>
        <span class="listing-title">${listing.title}</span>
        <div class="listing-meta">
          <span class="listing-price">₹${listing.price}</span>
          <span class="listing-views">${listing.views || 0} views</span>
        </div>
      </a>
    </div>
  `;
}

// Renders a grid of listing cards. Pass { manage: true, onChange } to attach
// edit/delete/status controls to any card the current user can manage
// (their own listing, or ANY listing if they're the developer/admin).
async function renderListingGrid(container, listings, opts = {}) {
  const savedIds = await getSavedIds();
  if (!listings.length) {
    container.innerHTML = `<div class="empty-state" style="grid-column:1/-1;"><h3>Nothing here yet</h3><p>Try a different search or category.</p></div>`;
    return;
  }
  container.innerHTML = listings.map((l) => listingCardHTML(l, savedIds.has(l.id))).join("");
  container.querySelectorAll("[data-save]").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!Pivot.requireAuth()) return;
      const id = btn.dataset.save;
      const isSaved = btn.classList.contains("saved");
      try {
        if (isSaved) {
          await Pivot.api(`/saved/${id}`, { method: "DELETE" });
          btn.classList.remove("saved");
          btn.querySelector("svg").setAttribute("fill", "none");
        } else {
          await Pivot.api(`/saved/${id}`, { method: "POST" });
          btn.classList.add("saved");
          btn.querySelector("svg").setAttribute("fill", "currentColor");
          Pivot.toast("Saved to your wishlist", "success");
        }
        invalidateSavedCache();
      } catch (err) {
        Pivot.toast(err.message, "error");
      }
    });
  });

  if (opts.manage) attachManageBars(container, listings, opts.onChange);
}

function attachManageBars(container, listings, onChange) {
  const me = Pivot.getUser();
  if (!me) return;
  const byId = Object.fromEntries(listings.map((l) => [l.id, l]));
  container.querySelectorAll(".listing-card").forEach((card) => {
    const id = card.dataset.id;
    const listing = byId[id];
    if (!Pivot.canManageListing(listing)) return;

    if (me.isAdmin && listing.sellerId !== me.id) {
      const tag = document.createElement("span");
      tag.className = "manage-owner-tag";
      tag.textContent = `Developer view · seller: ${listing.seller?.name || "Unknown"}`;
      card.appendChild(tag);
    }

    const bar = document.createElement("div");
    bar.className = "manage-bar";
    bar.innerHTML = `
      <select data-status-for="${id}">
        ${["Active", "Pending", "Sold", "Rented", "Donated", "Inactive"].map((s) => `<option value="${s}">${s}</option>`).join("")}
      </select>
      <button class="btn btn-outline btn-sm" data-edit="${id}">Edit</button>
      <button class="btn btn-danger btn-sm" data-delete="${id}">Delete</button>
    `;
    card.appendChild(bar);

    const sel = bar.querySelector(`[data-status-for="${id}"]`);
    sel.value = listing.status || "Active";
    sel.addEventListener("click", (e) => e.stopPropagation());
    sel.addEventListener("change", async (e) => {
      e.stopPropagation();
      try {
        await Pivot.api(`/listings/${id}`, { method: "PUT", body: { status: sel.value } });
        Pivot.toast("Listing updated", "success");
        if (onChange) onChange();
      } catch (err) { Pivot.toast(err.message, "error"); }
    });

    bar.querySelector("[data-edit]").addEventListener("click", (e) => {
      e.preventDefault(); e.stopPropagation();
      openListingEditModal(listing, () => { if (onChange) onChange(); });
    });

    bar.querySelector("[data-delete]").addEventListener("click", async (e) => {
      e.preventDefault(); e.stopPropagation();
      if (!confirm(`Delete "${listing.title}"? This can't be undone.`)) return;
      try {
        await Pivot.api(`/listings/${id}`, { method: "DELETE" });
        Pivot.toast("Listing deleted", "success");
        if (onChange) onChange();
      } catch (err) { Pivot.toast(err.message, "error"); }
    });
  });
}

// Shared quick-edit modal for a listing — used from the browse grid, "My
// Listings", profile, and the item detail page. Owners can edit the usual
// fields; developers/admins additionally get category/subject/department.
function openListingEditModal(listing, onSaved) {
  const me = Pivot.getUser();
  const isAdmin = !!me?.isAdmin;
  const TRASH_ICON = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 6"/></svg>`;
  const LEFT_ICON = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>`;
  const RIGHT_ICON = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg>`;
  const PLUS_ICON = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>`;

  // Working copy of image state for this modal session: existing kept
  // images (real /uploads URLs, in display order) + newly picked File
  // objects (with local object URLs for instant preview) appended after.
  let existingImages = (listing.images || []).filter((src) => src !== "/img/placeholder.svg");
  let newFiles = []; // { file, previewUrl }

  const overlay = document.createElement("div");
  overlay.style.cssText = "position:fixed; inset:0; background:rgba(15,23,42,0.5); display:flex; align-items:center; justify-content:center; z-index:200; overflow-y:auto; padding:24px 0;";
  overlay.innerHTML = `
    <div class="card" style="padding:26px; width:100%; max-width:480px;">
      <h3 style="margin-bottom:16px;">${isAdmin && listing.sellerId !== me.id ? "Edit listing (Developer)" : "Edit listing"}</h3>

      <div class="field">
        <label>Photos</label>
        <p class="small muted" style="margin:0 0 10px;">The first photo is used as the cover image on your listing card. Use the arrows to reorder, or the star to set a new cover.</p>
        <div class="image-manager-grid" id="le-image-grid"></div>
        <input type="file" id="le-image-input" accept="image/*" multiple style="display:none;" />
      </div>

      <div class="field"><label>Title</label><input type="text" id="le-title" value="${(listing.title || "").replace(/"/g, "&quot;")}" /></div>
      <div class="row gap-12">
        <div class="field" style="flex:1;"><label>Price (₹)</label><input type="number" id="le-price" value="${listing.price}" min="0" /></div>
        <div class="field" style="flex:1;">
          <label>Condition</label>
          <select id="le-condition">
            ${CONDITION_OPTIONS.map((c) => `<option value="${c.value}" ${listing.condition === c.value ? "selected" : ""}>${c.value === "Other" ? "Other" : c.value}</option>`).join("")}
          </select>
          <div class="hint" id="le-condition-hint"></div>
        </div>
      </div>
      ${isAdmin ? `
      <div class="row gap-12">
        <div class="field" style="flex:1;"><label>Category</label>
          <select id="le-category">${CATEGORIES.map((c) => `<option ${listing.category === c ? "selected" : ""}>${c}</option>`).join("")}</select>
        </div>
        <div class="field" style="flex:1;"><label>Subject</label><input type="text" id="le-subject" value="${listing.subject || ""}" /></div>
      </div>` : ""}
      <div class="field"><label>Description</label><textarea id="le-description">${listing.description || ""}</textarea></div>
      <div class="field">
        <label>Status</label>
        <select id="le-status">
          ${["Active", "Pending", "Sold", "Rented", "Donated", "Inactive"].map((s) => `<option ${listing.status === s ? "selected" : ""}>${s}</option>`).join("")}
        </select>
      </div>
      <div class="row gap-10">
        <button class="btn btn-outline btn-block" id="le-cancel">Cancel</button>
        <button class="btn btn-primary btn-block" id="le-save">Save changes</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  const grid = overlay.querySelector("#le-image-grid");
  const imageInput = overlay.querySelector("#le-image-input");

  function allImageEntries() {
    // Unified list so drag/reorder math is simple: each entry knows its
    // display src and where it lives (existing vs newly-added).
    return [
      ...existingImages.map((src, i) => ({ kind: "existing", src, idx: i })),
      ...newFiles.map((nf, i) => ({ kind: "new", src: nf.previewUrl, idx: i }))
    ];
  }

  function moveExisting(from, to) {
    if (to < 0 || to >= existingImages.length) return;
    const [item] = existingImages.splice(from, 1);
    existingImages.splice(to, 0, item);
    renderImageGrid();
  }

  function renderImageGrid() {
    const entries = allImageEntries();
    grid.innerHTML = entries.map((entry, pos) => `
      <div class="image-manager-tile" data-kind="${entry.kind}" data-idx="${entry.idx}">
        ${pos === 0 ? `<span class="image-cover-badge">Cover</span>` : ""}
        <img src="${entry.src}" alt="" />
        <div class="image-manager-controls">
          ${entry.kind === "existing" ? `
            <button type="button" class="im-ctrl" data-action="left" title="Move earlier" ${pos === 0 ? "disabled" : ""}>${LEFT_ICON}</button>
            <button type="button" class="im-ctrl im-remove" data-action="remove" title="Remove photo">${TRASH_ICON}</button>
            <button type="button" class="im-ctrl" data-action="right" title="Move later" ${entry.idx === existingImages.length - 1 && newFiles.length === 0 ? "disabled" : ""}>${RIGHT_ICON}</button>
          ` : `
            <span class="small" style="color:#fff; font-weight:600;">New</span>
            <button type="button" class="im-ctrl im-remove" data-action="remove-new" title="Remove photo">${TRASH_ICON}</button>
          `}
        </div>
      </div>
    `).join("") + (entries.length < 6 ? `
      <label class="image-manager-add" id="le-image-add">
        ${PLUS_ICON}
        <span class="small">Add photo</span>
      </label>
    ` : "");

    grid.querySelectorAll("[data-action]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        const tile = btn.closest(".image-manager-tile");
        const kind = tile.dataset.kind;
        const idx = Number(tile.dataset.idx);
        const action = btn.dataset.action;
        if (kind === "existing" && action === "left") moveExisting(idx, idx - 1);
        else if (kind === "existing" && action === "right") moveExisting(idx, idx + 1);
        else if (kind === "existing" && action === "remove") {
          existingImages.splice(idx, 1);
          renderImageGrid();
        } else if (kind === "new" && action === "remove-new") {
          newFiles.splice(idx, 1);
          renderImageGrid();
        }
      });
    });
    grid.querySelector("#le-image-add")?.addEventListener("click", () => imageInput.click());
  }

  imageInput.addEventListener("change", (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    for (const file of files) {
      const err = Pivot.validateImageFile(file);
      if (err) { Pivot.toast(err, "error"); continue; }
      if (allImageEntries().length >= 6) { Pivot.toast("You can have up to 6 photos per listing", "default"); break; }
      newFiles.push({ file, previewUrl: URL.createObjectURL(file) });
    }
    renderImageGrid();
  });

  renderImageGrid();

  const condHint = overlay.querySelector("#le-condition-hint");
  const condSelect = overlay.querySelector("#le-condition");
  function updateCondHint() {
    condHint.textContent = CONDITION_OPTIONS.find((c) => c.value === condSelect.value)?.desc || "";
  }
  condSelect.addEventListener("change", updateCondHint);
  updateCondHint();

  overlay.querySelector("#le-cancel").addEventListener("click", () => overlay.remove());
  overlay.querySelector("#le-save").addEventListener("click", async () => {
    const saveBtn = overlay.querySelector("#le-save");
    saveBtn.disabled = true;
    saveBtn.textContent = "Saving...";
    try {
      const fd = new FormData();
      fd.append("title", document.getElementById("le-title").value.trim());
      fd.append("price", document.getElementById("le-price").value);
      fd.append("condition", document.getElementById("le-condition").value);
      fd.append("description", document.getElementById("le-description").value);
      fd.append("status", document.getElementById("le-status").value);
      if (isAdmin) {
        const catEl = document.getElementById("le-category");
        const subEl = document.getElementById("le-subject");
        if (catEl) fd.append("category", catEl.value);
        if (subEl) fd.append("subject", subEl.value);
      }
      fd.append("existingImages", JSON.stringify(existingImages));
      newFiles.forEach((nf) => fd.append("images", nf.file));

      await Pivot.api(`/listings/${listing.id}`, { method: "PUT", body: fd, isForm: true });
      Pivot.toast("Listing saved", "success");
      overlay.remove();
      if (onSaved) onSaved();
    } catch (e) {
      Pivot.toast(e.message, "error");
      saveBtn.disabled = false;
      saveBtn.textContent = "Save changes";
    }
  });
}

function skeletonGrid(container, n = 8) {
  container.innerHTML = Array.from({ length: n }).map(() => `
    <div class="listing-card">
      <div class="skeleton" style="aspect-ratio:1/1;"></div>
      <div style="padding:14px 16px;">
        <div class="skeleton" style="height:12px; width:60%; margin-bottom:10px;"></div>
        <div class="skeleton" style="height:16px; width:90%; margin-bottom:10px;"></div>
        <div class="skeleton" style="height:14px; width:40%;"></div>
      </div>
    </div>
  `).join("");
}
