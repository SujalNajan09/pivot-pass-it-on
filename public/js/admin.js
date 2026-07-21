// admin.js — developer/admin control panel: full visibility + edit/delete
// over every user, listing, conversation and review on the site.
(async function () {
  if (!Pivot.requireAuth()) return;
  const me = Pivot.getUser();
  if (!me.isAdmin) {
    Pivot.toast("Developer access required.", "error");
    window.location.href = "/dashboard.html";
    return;
  }
  Pivot.renderNavbar("admin");
  Pivot.initSocket();

  const content = document.getElementById("admin-content");
  let active = "users";

  document.querySelectorAll(".admin-tabs button").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".admin-tabs button").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      active = btn.dataset.tab;
      render();
    });
  });

  function skeleton() {
    content.innerHTML = `<div class="skeleton" style="height:200px; margin:16px;"></div>`;
  }

  async function render() {
    skeleton();
    if (active === "users") return renderUsers();
    if (active === "listings") return renderListings();
    if (active === "conversations") return renderConversations();
    if (active === "reviews") return renderReviews();
  }

  // ---------- Users ----------
  async function renderUsers() {
    const { users } = await Pivot.api("/admin/users");
    content.innerHTML = `
      <table class="admin-table">
        <thead><tr><th>Student</th><th>College</th><th>Branch / Year</th><th>Verified</th><th>Rating</th><th></th></tr></thead>
        <tbody>
          ${users.map((u) => `
            <tr data-user="${u.id}">
              <td>
                <div class="admin-cell-user">
                  <img src="${u.avatar}" class="avatar" style="width:30px;height:30px;" />
                  <div>
                    <div class="small" style="font-weight:600;">${u.name} ${u.isAdmin ? `<span class="admin-pill" style="margin-left:6px;">Dev</span>` : ""}</div>
                    <div class="small muted">${u.email}</div>
                  </div>
                </div>
              </td>
              <td class="small">${u.university || ""}</td>
              <td class="small">${u.department || ""} ${u.year ? "· " + u.year : ""}</td>
              <td class="small">${u.verified ? "✅" : "—"}</td>
              <td class="small">⭐ ${u.rating || "New"}</td>
              <td>
                <div class="row gap-8">
                  <button class="btn btn-outline btn-sm" data-edit-user="${u.id}">Edit</button>
                  ${u.id !== me.id ? `<button class="btn btn-danger btn-sm" data-delete-user="${u.id}">Delete</button>` : ""}
                </div>
              </td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    `;
    content.querySelectorAll("[data-edit-user]").forEach((btn) => {
      btn.addEventListener("click", () => openUserEditModal(users.find((u) => u.id === btn.dataset.editUser)));
    });
    content.querySelectorAll("[data-delete-user]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const u = users.find((x) => x.id === btn.dataset.deleteUser);
        if (!confirm(`Permanently delete ${u.name}'s account, listings, chats and reviews?`)) return;
        try {
          await Pivot.api(`/admin/users/${u.id}`, { method: "DELETE" });
          Pivot.toast("Account deleted", "success");
          renderUsers();
        } catch (e) { Pivot.toast(e.message, "error"); }
      });
    });
  }

  function openUserEditModal(user) {
    const overlay = document.createElement("div");
    overlay.style.cssText = "position:fixed; inset:0; background:rgba(15,23,42,0.5); display:flex; align-items:center; justify-content:center; z-index:200; overflow-y:auto; padding:24px 0;";
    overlay.innerHTML = `
      <div class="card" style="padding:26px; width:100%; max-width:400px;">
        <h3 style="margin-bottom:18px;">Edit ${user.name} (Developer)</h3>
        <div class="field"><label>Name</label><input type="text" id="au-name" value="${user.name}" /></div>
        <div class="field"><label>College</label><input type="text" id="au-university" value="${user.university || ""}" /></div>
        <div class="row gap-12">
          <div class="field" style="flex:1;"><label>Branch</label><input type="text" id="au-department" value="${user.department || ""}" /></div>
          <div class="field" style="flex:1;"><label>Year</label><input type="text" id="au-year" value="${user.year || ""}" /></div>
        </div>
        <div class="field"><label><input type="checkbox" id="au-verified" ${user.verified ? "checked" : ""} /> Verified student</label></div>
        <div class="field"><label><input type="checkbox" id="au-admin" ${user.isAdmin ? "checked" : ""} ${user.id === me.id ? "disabled" : ""} /> Developer / admin access</label></div>
        <div class="row gap-10">
          <button class="btn btn-outline btn-block" id="au-cancel">Cancel</button>
          <button class="btn btn-primary btn-block" id="au-save">Save</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    overlay.querySelector("#au-cancel").addEventListener("click", () => overlay.remove());
    overlay.querySelector("#au-save").addEventListener("click", async () => {
      const body = {
        name: document.getElementById("au-name").value,
        university: document.getElementById("au-university").value,
        department: document.getElementById("au-department").value,
        year: document.getElementById("au-year").value,
        verified: document.getElementById("au-verified").checked
      };
      if (user.id !== me.id) body.isAdmin = document.getElementById("au-admin").checked;
      try {
        await Pivot.api(`/admin/users/${user.id}`, { method: "PUT", body });
        Pivot.toast("Student updated", "success");
        overlay.remove();
        renderUsers();
      } catch (e) { Pivot.toast(e.message, "error"); }
    });
  }

  // ---------- Listings ----------
  async function renderListings() {
    const { listings } = await Pivot.api("/admin/listings");
    content.innerHTML = `
      <table class="admin-table">
        <thead><tr><th>Listing</th><th>Seller</th><th>Category</th><th>Price</th><th>Status</th><th></th></tr></thead>
        <tbody>
          ${listings.map((l) => `
            <tr data-listing="${l.id}">
              <td><a href="/item.html?id=${l.id}" class="small" style="font-weight:600;">${l.title}</a></td>
              <td class="small">${l.seller?.name || "Unknown"}</td>
              <td class="small">${l.category}</td>
              <td class="small">₹${l.price}</td>
              <td class="small">${l.status}</td>
              <td>
                <div class="row gap-8">
                  <button class="btn btn-outline btn-sm" data-edit-listing="${l.id}">Edit</button>
                  <button class="btn btn-danger btn-sm" data-delete-listing="${l.id}">Delete</button>
                </div>
              </td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    `;
    content.querySelectorAll("[data-edit-listing]").forEach((btn) => {
      btn.addEventListener("click", () => {
        openListingEditModal(listings.find((l) => l.id === btn.dataset.editListing), renderListings);
      });
    });
    content.querySelectorAll("[data-delete-listing]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const l = listings.find((x) => x.id === btn.dataset.deleteListing);
        if (!confirm(`Delete "${l.title}"? This can't be undone.`)) return;
        try {
          await Pivot.api(`/listings/${l.id}`, { method: "DELETE" });
          Pivot.toast("Listing deleted", "success");
          renderListings();
        } catch (e) { Pivot.toast(e.message, "error"); }
      });
    });
  }

  // ---------- Conversations ----------
  async function renderConversations() {
    const { conversations } = await Pivot.api("/admin/conversations");
    content.innerHTML = `
      <table class="admin-table">
        <thead><tr><th>Buyer</th><th>Seller</th><th>Listing</th><th>Messages</th><th>Last activity</th><th></th></tr></thead>
        <tbody>
          ${conversations.length ? conversations.map((c) => `
            <tr data-convo="${c.id}">
              <td class="small">${c.buyer?.name || "Unknown"}</td>
              <td class="small">${c.seller?.name || "Unknown"}</td>
              <td class="small">${c.listing ? `<a href="/item.html?id=${c.listing.id}">${c.listing.title}</a>` : "—"}</td>
              <td class="small">${c.messageCount}</td>
              <td class="small">${Pivot.timeAgo(c.lastMessageAt)}</td>
              <td><button class="btn btn-danger btn-sm" data-delete-convo="${c.id}">Delete chat</button></td>
            </tr>
          `).join("") : `<tr><td colspan="6" class="small muted" style="padding:20px;">No conversations yet.</td></tr>`}
        </tbody>
      </table>
    `;
    content.querySelectorAll("[data-delete-convo]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!confirm("Permanently delete this entire chat for both people?")) return;
        try {
          await Pivot.api(`/conversations/${btn.dataset.deleteConvo}`, { method: "DELETE" });
          Pivot.toast("Chat deleted", "success");
          renderConversations();
        } catch (e) { Pivot.toast(e.message, "error"); }
      });
    });
  }

  // ---------- Reviews ----------
  async function renderReviews() {
    const { reviews } = await Pivot.api("/admin/reviews");
    content.innerHTML = `
      <table class="admin-table">
        <thead><tr><th>From</th><th>To</th><th>Rating</th><th>Comment</th><th></th></tr></thead>
        <tbody>
          ${reviews.length ? reviews.map((r) => `
            <tr data-review="${r.id}">
              <td class="small">${r.from?.name || "Unknown"}</td>
              <td class="small">${r.to?.name || "Unknown"}</td>
              <td class="small">${"⭐".repeat(r.rating)}</td>
              <td class="small muted">${r.comment || "—"}</td>
              <td><button class="btn btn-danger btn-sm" data-delete-review="${r.id}">Delete</button></td>
            </tr>
          `).join("") : `<tr><td colspan="5" class="small muted" style="padding:20px;">No reviews yet.</td></tr>`}
        </tbody>
      </table>
    `;
    content.querySelectorAll("[data-delete-review]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!confirm("Delete this review?")) return;
        try {
          await Pivot.api(`/reviews/${btn.dataset.deleteReview}`, { method: "DELETE" });
          Pivot.toast("Review deleted", "success");
          renderReviews();
        } catch (e) { Pivot.toast(e.message, "error"); }
      });
    });
  }

  render();
})();
