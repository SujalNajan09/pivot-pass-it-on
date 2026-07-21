// profile.js
(async function () {
  if (!Pivot.requireAuth()) return;
  Pivot.renderNavbar("profile");
  Pivot.initSocket();

  const me = Pivot.getUser();
  const params = new URLSearchParams(window.location.search);
  const profileId = params.get("id") || me.id;
  const isMe = profileId === me.id;
  const canManagePhotos = isMe || Pivot.isAdmin(); // seller (any logged-in student) or developer

  let profileUser = isMe ? me : null;
  if (!isMe) {
    try {
      const { user } = await Pivot.api(`/users/${profileId}`);
      profileUser = user;
    } catch (e) {
      document.getElementById("profile-header-card").innerHTML = `<div class="empty-state"><h3>Student not found</h3></div>`;
      return;
    }
  }

  document.getElementById("page-title").textContent = `${profileUser.name} — Pivot`;
  if (document.getElementById("tabs")) {
    document.querySelector('[data-tab="saved"]').style.display = isMe ? "inline-block" : "none";
  }

  const { listings: allListings } = await Pivot.api(`/listings?sellerId=${profileId}&status=All`);
  const { reviews } = await Pivot.api(`/reviews/user/${profileId}`);

  const soldCount = allListings.filter((l) => ["Sold", "Rented", "Donated"].includes(l.status)).length;
  const activeCount = allListings.filter((l) => l.status === "Active").length;

  const CAMERA_ICON = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>`;
  const TRASH_ICON = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 6"/></svg>`;

  function renderHeader() {
    document.getElementById("profile-header-card").innerHTML = `
      <div class="profile-cover" id="profile-cover" style="${profileUser.coverPhoto ? `background-image:url('${profileUser.coverPhoto}');` : ""}">
        ${!profileUser.coverPhoto ? `<div class="profile-cover-empty">No cover photo yet</div>` : ""}
        ${canManagePhotos ? `
          <input type="file" id="cover-input" accept="image/*" style="display:none;" />
          <button class="cover-edit-btn" id="cover-edit-btn" type="button">${CAMERA_ICON} ${profileUser.coverPhoto ? "Change cover" : "Add cover photo"}</button>
          ${profileUser.coverPhoto ? `<button class="cover-remove-btn" id="cover-remove-btn" type="button" title="Remove cover photo">${TRASH_ICON}</button>` : ""}
        ` : ""}
      </div>
      <div class="profile-header">
        <div class="avatar-edit-wrap">
          <img src="${profileUser.avatar}" class="avatar xl" alt="${profileUser.name}" id="profile-avatar-img" />
          ${canManagePhotos ? `
            <input type="file" id="avatar-input" accept="image/*" style="display:none;" />
            <button class="avatar-edit-btn" id="avatar-edit-btn" type="button" title="Change profile picture">${CAMERA_ICON}</button>
          ` : ""}
        </div>
        <div style="flex:1;">
          <div class="row gap-10" style="align-items:center; margin-bottom:6px;">
            <h1 style="font-size:1.5rem;">${profileUser.name}</h1>
            ${profileUser.verified ? `<span class="verified-badge"><svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l2.4 6.6L21 9l-5 4.4L17.4 20 12 16.5 6.6 20 8 13.4 3 9l6.6-.4z"/></svg>Verified Student</span>` : ""}
          </div>
          <p class="muted">${profileUser.university}${profileUser.department ? " · " + profileUser.department : ""}${profileUser.year ? " · " + profileUser.year : ""}</p>
          <p class="small muted" style="margin-top:6px;">⭐ ${profileUser.rating || "New"} rating (${profileUser.ratingCount || 0} reviews) · Member since ${new Date(profileUser.createdAt).toLocaleDateString(undefined, { month: "short", year: "numeric" })}</p>
          ${profileUser.bio ? `<p class="small" style="margin-top:10px;">${profileUser.bio}</p>` : ""}
        </div>
        <div class="stack gap-8">
          ${isMe
            ? `<button class="btn btn-outline" id="edit-profile-btn">Edit Profile</button><button class="btn btn-ghost" id="logout-btn">Log Out</button>`
            : `<button class="btn btn-primary" id="msg-seller-btn">Message</button><button class="btn btn-outline" id="review-btn">Leave a Review</button>`
          }
          ${!isMe && Pivot.isAdmin() ? `<button class="btn btn-outline" id="admin-edit-user-btn">Edit (Developer)</button><button class="btn btn-danger" id="admin-delete-user-btn">Delete Account</button>` : ""}
        </div>
      </div>
    `;

    document.getElementById("stat-grid").innerHTML = `
      <div class="stat-box"><div class="stat-num">${allListings.length}</div><div class="stat-label">Total Listings</div></div>
      <div class="stat-box"><div class="stat-num">${activeCount}</div><div class="stat-label">Active</div></div>
      <div class="stat-box"><div class="stat-num">${soldCount}</div><div class="stat-label">Completed Deals</div></div>
      <div class="stat-box"><div class="stat-num">${reviews.length}</div><div class="stat-label">Reviews</div></div>
    `;

    attachHeaderHandlers();
  }

  // ---------- Avatar / cover: upload immediately on file selection so the
  // change is never lost waiting on a separate "Save" step, with instant
  // visual feedback and no full page reload required. ----------
  function attachHeaderHandlers() {
    document.getElementById("logout-btn")?.addEventListener("click", Pivot.logout);
    document.getElementById("edit-profile-btn")?.addEventListener("click", openEditModal);
    document.getElementById("msg-seller-btn")?.addEventListener("click", async () => {
      const sellerListing = allListings.find((l) => l.status === "Active");
      if (!sellerListing) { Pivot.toast("This student has no active listing to message about right now.", "default"); return; }
      try {
        const { conversation } = await Pivot.api("/conversations", { method: "POST", body: { listingId: sellerListing.id } });
        window.location.href = `/messages.html?c=${conversation.id}`;
      } catch (e) { Pivot.toast(e.message, "error"); }
    });
    document.getElementById("review-btn")?.addEventListener("click", () => {
      Pivot.openReviewModal(profileUser.id, null, () => window.location.reload());
    });
    document.getElementById("admin-edit-user-btn")?.addEventListener("click", () => openEditModal(true));
    document.getElementById("admin-delete-user-btn")?.addEventListener("click", async () => {
      if (!confirm(`Permanently delete ${profileUser.name}'s account, listings and messages?`)) return;
      try {
        await Pivot.api(`/admin/users/${profileUser.id}`, { method: "DELETE" });
        Pivot.toast("Account deleted", "success");
        window.location.href = "/dashboard.html";
      } catch (e) { Pivot.toast(e.message, "error"); }
    });

    // Avatar upload — click the camera badge, pick a file, it uploads
    // straight away.
    const avatarBtn = document.getElementById("avatar-edit-btn");
    const avatarInput = document.getElementById("avatar-input");
    avatarBtn?.addEventListener("click", () => avatarInput.click());
    avatarInput?.addEventListener("change", async (e) => {
      const file = e.target.files[0];
      e.target.value = ""; // allow re-selecting the same file later
      const err = Pivot.validateImageFile(file);
      if (err) { Pivot.toast(err, "error"); return; }
      avatarBtn.disabled = true;
      avatarBtn.innerHTML = `<span class="spinner-sm"></span>`;
      try {
        const updatedUser = isMe
          ? await Pivot.uploadAvatar(file)
          : await Pivot.uploadAvatarFor(profileUser.id, file);
        profileUser.avatar = updatedUser.avatar;
        document.getElementById("profile-avatar-img").src = updatedUser.avatar;
        Pivot.renderNavbar("profile"); // keep the navbar avatar in sync too
        Pivot.toast("Profile picture updated", "success");
      } catch (err) {
        Pivot.toast(err.message, "error");
      } finally {
        avatarBtn.disabled = false;
        avatarBtn.innerHTML = CAMERA_ICON;
      }
    });

    // Cover photo upload — sellers manage their own; developers can manage
    // anyone's, from the same control.
    const coverBtn = document.getElementById("cover-edit-btn");
    const coverRemoveBtn = document.getElementById("cover-remove-btn");
    const coverInput = document.getElementById("cover-input");
    coverBtn?.addEventListener("click", () => coverInput.click());
    coverInput?.addEventListener("change", async (e) => {
      const file = e.target.files[0];
      e.target.value = "";
      const err = Pivot.validateImageFile(file);
      if (err) { Pivot.toast(err, "error"); return; }
      const label = coverBtn.innerHTML;
      coverBtn.disabled = true;
      coverBtn.innerHTML = `<span class="spinner-sm"></span> Uploading…`;
      try {
        const updatedUser = isMe
          ? await Pivot.uploadCover(file)
          : await Pivot.uploadCoverFor(profileUser.id, file);
        profileUser.coverPhoto = updatedUser.coverPhoto;
        Pivot.toast("Cover photo updated", "success");
        renderHeader();
      } catch (err) {
        Pivot.toast(err.message, "error");
        coverBtn.disabled = false;
        coverBtn.innerHTML = label;
      }
    });
    coverRemoveBtn?.addEventListener("click", async (e) => {
      e.stopPropagation();
      if (!confirm("Remove your cover photo?")) return;
      try {
        if (isMe) {
          const updatedUser = await Pivot.removeCover();
          profileUser.coverPhoto = updatedUser.coverPhoto;
        } else {
          // Developers manage another user's cover through the same PUT
          // endpoint used for the rest of the admin edit form.
          await Pivot.api(`/admin/users/${profileUser.id}`, { method: "PUT", body: { coverPhoto: null } });
          profileUser.coverPhoto = null;
        }
        Pivot.toast("Cover photo removed", "success");
        renderHeader();
      } catch (err) { Pivot.toast(err.message, "error"); }
    });
  }

  renderHeader();

  const tabContent = document.getElementById("tab-content");

  function renderReviews() {
    if (!reviews.length) {
      tabContent.innerHTML = `<div class="empty-state" style="grid-column:1/-1;"><h3>No reviews yet</h3><p>Reviews appear here after completed transactions.</p></div>`;
      return;
    }
    tabContent.className = "";
    tabContent.innerHTML = reviews.map((r) => `
      <div class="card" style="padding:16px; margin-bottom:14px;">
        <div class="row gap-10" style="align-items:center; margin-bottom:8px;">
          <img src="${r.from?.avatar}" class="avatar" style="width:32px; height:32px;" />
          <strong class="small">${r.from?.name || "Student"}</strong>
          <span class="small muted">${"⭐".repeat(r.rating)}</span>
        </div>
        <p class="small muted">${r.comment}</p>
      </div>
    `).join("");
  }

  async function renderSaved() {
    tabContent.className = "grid";
    try {
      const { listings } = await Pivot.api("/saved");
      await renderListingGrid(tabContent, listings);
    } catch (e) { Pivot.toast(e.message, "error"); }
  }

  async function renderListings() {
    tabContent.className = "grid";
    await renderListingGrid(tabContent, allListings, isMe || Pivot.isAdmin() ? { manage: true, onChange: () => window.location.reload() } : {});
  }

  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      if (btn.dataset.tab === "listings") renderListings();
      else if (btn.dataset.tab === "reviews") renderReviews();
      else renderSaved();
    });
  });

  renderListings();

  function openEditModal(asAdmin = false) {
    const overlay = document.createElement("div");
    overlay.style.cssText = "position:fixed; inset:0; background:rgba(15,23,42,0.5); display:flex; align-items:center; justify-content:center; z-index:200; overflow-y:auto; padding:24px 0;";
    overlay.innerHTML = `
      <div class="card" style="padding:26px; width:100%; max-width:400px;">
        <h3 style="margin-bottom:6px;">${asAdmin ? `Edit ${profileUser.name} (Admin)` : "Edit profile"}</h3>
        <p class="small muted" style="margin-bottom:18px;">Tip: your profile picture and cover photo now update instantly from the camera icons on your profile — no need to save here for those.</p>
        <div class="field"><label>Name</label><input type="text" id="edit-name" value="${profileUser.name}" /></div>
        <div class="field"><label>College</label><input type="text" id="edit-university" value="${profileUser.university || ""}" /></div>
        <div class="row gap-12">
          <div class="field" style="flex:1;"><label>Branch</label><input type="text" id="edit-department" value="${profileUser.department || ""}" /></div>
          <div class="field" style="flex:1;"><label>Year</label><input type="text" id="edit-year" value="${profileUser.year || ""}" /></div>
        </div>
        <div class="field"><label>Bio</label><textarea id="edit-bio">${profileUser.bio || ""}</textarea></div>
        ${asAdmin ? `
        <div class="field">
          <label><input type="checkbox" id="edit-verified" ${profileUser.verified ? "checked" : ""} /> Verified student</label>
        </div>` : ""}
        <div class="row gap-10">
          <button class="btn btn-outline btn-block" id="cancel-edit">Cancel</button>
          <button class="btn btn-primary btn-block" id="save-edit">Save</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    overlay.querySelector("#cancel-edit").addEventListener("click", () => overlay.remove());
    overlay.querySelector("#save-edit").addEventListener("click", async () => {
      try {
        const payload = {
          name: document.getElementById("edit-name").value,
          university: document.getElementById("edit-university").value,
          department: document.getElementById("edit-department").value,
          year: document.getElementById("edit-year").value,
          bio: document.getElementById("edit-bio").value
        };
        if (asAdmin) {
          payload.verified = document.getElementById("edit-verified").checked;
          await Pivot.api(`/admin/users/${profileUser.id}`, { method: "PUT", body: payload });
        } else {
          const { user } = await Pivot.api("/auth/me", { method: "PUT", body: payload });
          Pivot.setSession(Pivot.getToken(), user);
        }
        Pivot.toast("Profile updated", "success");
        overlay.remove();
        window.location.reload();
      } catch (e) { Pivot.toast(e.message, "error"); }
    });
  }
})();
