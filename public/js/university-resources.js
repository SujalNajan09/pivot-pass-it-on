// university-resources.js — books & materials recommended for one specific
// university, organized by branch/semester/subject. Developer can fully
// manage resources here (add/edit/delete/visibility); students just browse.
(async function () {
  if (!Pivot.requireAuth()) return;
  Pivot.renderNavbar("resources");
  Pivot.initSocket();

  const me = Pivot.getUser();
  const params = new URLSearchParams(window.location.search);
  const universityId = params.get("id");

  if (!universityId) {
    window.location.href = "/resources.html";
    return;
  }

  const grid = document.getElementById("resources-grid");
  const branchSelect = document.getElementById("branch-select");
  const semesterSelect = document.getElementById("semester-select");
  const subjectSelect = document.getElementById("subject-select");
  const searchInput = document.getElementById("search-input");

  const BADGES = ["Recommended by University Syllabus", "Official University Recommended"];
  const SEMESTERS = ["Semester 1", "Semester 2", "Semester 3", "Semester 4", "Semester 5", "Semester 6", "Semester 7", "Semester 8"];

  let university = null;
  try {
    const res = await Pivot.api(`/universities/${universityId}`);
    university = res.university;
    document.getElementById("page-title").textContent = `${university.shortName || university.name} Resources — Pivot`;
    document.getElementById("university-name").textContent = university.shortName || university.name;
    document.getElementById("university-description").textContent = university.description || "";
    document.getElementById("university-logo").src = university.logo;
  } catch (e) {
    Pivot.toast("University not found", "error");
    window.location.href = "/resources.html";
    return;
  }

  if (me.isAdmin) {
    document.getElementById("add-resource-btn").style.display = "inline-flex";
    document.getElementById("add-resource-btn").addEventListener("click", () => openResourceModal(null, load));
  }

  SEMESTERS.forEach((s) => {
    const opt = document.createElement("option");
    opt.value = s; opt.textContent = s;
    semesterSelect.appendChild(opt);
  });

  function resourceCardHTML(r) {
    return `
      <div class="listing-card" data-id="${r.id}" style="${r.visible ? "" : "opacity:0.55;"}">
        <div class="listing-thumb">
          <img src="${r.image}" alt="${r.title}" loading="lazy" />
          <span class="badge-recommend">${r.badge}</span>
          ${!r.visible ? `<span class="badge-hidden">Hidden from students</span>` : ""}
        </div>
        <div class="listing-body">
          <span class="listing-cat">${r.branch}${r.semester ? " · " + r.semester : ""}${r.subject ? " · " + r.subject : ""}</span>
          <span class="listing-title">${r.title}</span>
          <p class="small muted" style="margin:0;">${r.author ? "by " + r.author : ""}${r.publisher ? " · " + r.publisher : ""}</p>
          <p class="small muted" style="margin:0; line-height:1.4; max-height:38px; overflow:hidden;">${r.description || ""}</p>
          <div class="listing-meta">
            <span class="listing-price">${r.price ? "₹" + r.price : "View price"}</span>
            <span class="small muted">${university.shortName || university.name}</span>
          </div>
          <a href="${r.affiliateLink}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm btn-block" style="margin-top:4px;">Buy Now →</a>
        </div>
      </div>
    `;
  }

  async function load() {
    skeletonGrid(grid, 8);
    const qs = new URLSearchParams();
    if (branchSelect.value !== "All") qs.set("branch", branchSelect.value);
    if (semesterSelect.value !== "All") qs.set("semester", semesterSelect.value);
    if (subjectSelect.value !== "All") qs.set("subject", subjectSelect.value);
    if (searchInput.value.trim()) qs.set("search", searchInput.value.trim());
    if (me.isAdmin) qs.set("includeHidden", "1");

    try {
      const { resources } = await Pivot.api(`/universities/${universityId}/resources?${qs.toString()}`);

      // Keep branch/subject filters in sync with what's actually available.
      const branches = Array.from(new Set(resources.map((r) => r.branch).filter(Boolean))).sort();
      const subjects = Array.from(new Set(resources.map((r) => r.subject).filter(Boolean))).sort();
      const curBranch = branchSelect.value, curSubject = subjectSelect.value;
      branchSelect.innerHTML = `<option value="All">Branch: All</option>` + branches.map((b) => `<option ${b === curBranch ? "selected" : ""}>${b}</option>`).join("");
      subjectSelect.innerHTML = `<option value="All">Subject: All</option>` + subjects.map((s) => `<option ${s === curSubject ? "selected" : ""}>${s}</option>`).join("");

      if (!resources.length) {
        grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;"><h3>No resources yet</h3><p>${me.isAdmin ? "Add one with the button above." : "Check back soon for recommended books and materials."}</p></div>`;
        return;
      }
      grid.innerHTML = resources.map(resourceCardHTML).join("");

      if (me.isAdmin) {
        resources.forEach((r) => {
          const card = grid.querySelector(`[data-id="${r.id}"]`);
          const bar = document.createElement("div");
          bar.className = "manage-bar";
          bar.innerHTML = `
            <button class="btn btn-outline btn-sm" data-edit>Edit</button>
            <button class="btn btn-outline btn-sm" data-toggle>${r.visible ? "Hide" : "Show"}</button>
            <button class="btn btn-danger btn-sm" data-delete>Delete</button>
          `;
          card.appendChild(bar);
          bar.querySelector("[data-edit]").addEventListener("click", () => openResourceModal(r, load));
          bar.querySelector("[data-toggle]").addEventListener("click", async () => {
            try {
              const fd = new FormData();
              fd.append("visible", (!r.visible).toString());
              await Pivot.api(`/resources/${r.id}`, { method: "PUT", body: fd, isForm: true });
              Pivot.toast(r.visible ? "Resource hidden from students" : "Resource is now visible", "success");
              load();
            } catch (e) { Pivot.toast(e.message, "error"); }
          });
          bar.querySelector("[data-delete]").addEventListener("click", async () => {
            if (!confirm(`Delete "${r.title}"?`)) return;
            try {
              await Pivot.api(`/resources/${r.id}`, { method: "DELETE" });
              Pivot.toast("Resource deleted", "success");
              load();
            } catch (e) { Pivot.toast(e.message, "error"); }
          });
        });
      }
    } catch (e) {
      Pivot.toast(e.message, "error");
    }
  }

  branchSelect.addEventListener("change", load);
  semesterSelect.addEventListener("change", load);
  subjectSelect.addEventListener("change", load);
  let searchTimer;
  searchInput.addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(load, 350);
  });

  function openResourceModal(resource, onSaved) {
    const isEdit = !!resource;
    const overlay = document.createElement("div");
    overlay.style.cssText = "position:fixed; inset:0; background:rgba(15,23,42,0.5); display:flex; align-items:center; justify-content:center; z-index:200; overflow-y:auto; padding:24px 0;";
    overlay.innerHTML = `
      <div class="card" style="padding:26px; width:100%; max-width:460px;">
        <h3 style="margin-bottom:16px;">${isEdit ? "Edit resource (Developer)" : "Add resource (Developer)"}</h3>
        <div class="row gap-10" style="align-items:center; margin-bottom:14px;">
          <img id="res-preview" src="${resource?.image || "/img/textbook.svg"}" class="avatar" style="width:56px; height:56px; border-radius:10px;" />
          <div>
            <input type="file" id="res-image" accept="image/*" style="display:none;" />
            <button type="button" class="btn btn-outline btn-sm" id="res-image-btn">Change cover</button>
          </div>
        </div>
        <div class="field"><label>Title</label><input type="text" id="res-title" value="${(resource?.title || "").replace(/"/g, "&quot;")}" /></div>
        <div class="row gap-12">
          <div class="field" style="flex:1;"><label>Author</label><input type="text" id="res-author" value="${(resource?.author || "").replace(/"/g, "&quot;")}" /></div>
          <div class="field" style="flex:1;"><label>Publisher</label><input type="text" id="res-publisher" value="${(resource?.publisher || "").replace(/"/g, "&quot;")}" /></div>
        </div>
        <div class="row gap-12">
          <div class="field" style="flex:1;"><label>Branch</label><input type="text" id="res-branch" placeholder="e.g. Computer Engineering" value="${(resource?.branch || "").replace(/"/g, "&quot;")}" /></div>
          <div class="field" style="flex:1;"><label>Semester</label>
            <select id="res-semester">
              <option value="">—</option>
              ${SEMESTERS.map((s) => `<option ${resource?.semester === s ? "selected" : ""}>${s}</option>`).join("")}
            </select>
          </div>
        </div>
        <div class="row gap-12">
          <div class="field" style="flex:1;"><label>Subject</label><input type="text" id="res-subject" value="${(resource?.subject || "").replace(/"/g, "&quot;")}" /></div>
          <div class="field" style="flex:1;"><label>Price (₹, optional)</label><input type="number" id="res-price" value="${resource?.price ?? ""}" min="0" /></div>
        </div>
        <div class="field"><label>Badge</label>
          <select id="res-badge">${BADGES.map((b) => `<option ${resource?.badge === b ? "selected" : ""}>${b}</option>`).join("")}</select>
        </div>
        <div class="field"><label>Description</label><textarea id="res-description">${resource?.description || ""}</textarea></div>
        <div class="field"><label>Affiliate link (Amazon, etc.)</label><input type="url" id="res-link" placeholder="https://amazon.in/..." value="${resource?.affiliateLink || ""}" /></div>
        <label class="row gap-8" style="align-items:center; margin-bottom:16px; cursor:pointer;">
          <input type="checkbox" id="res-visible" ${resource?.visible !== false ? "checked" : ""} style="width:auto;" />
          <span class="small">Visible to students</span>
        </label>
        <div class="row gap-10">
          <button class="btn btn-outline btn-block" id="res-cancel">Cancel</button>
          <button class="btn btn-primary btn-block" id="res-save">${isEdit ? "Save changes" : "Add resource"}</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    let newImageFile = null;
    overlay.querySelector("#res-image-btn").addEventListener("click", () => overlay.querySelector("#res-image").click());
    overlay.querySelector("#res-image").addEventListener("change", (e) => {
      const file = e.target.files[0];
      if (!file) return;
      newImageFile = file;
      const reader = new FileReader();
      reader.onload = (ev) => { overlay.querySelector("#res-preview").src = ev.target.result; };
      reader.readAsDataURL(file);
    });

    overlay.querySelector("#res-cancel").addEventListener("click", () => overlay.remove());
    overlay.querySelector("#res-save").addEventListener("click", async () => {
      const title = document.getElementById("res-title").value.trim();
      const affiliateLink = document.getElementById("res-link").value.trim();
      if (!title || !affiliateLink) { Pivot.toast("Title and affiliate link are required", "error"); return; }

      const fd = new FormData();
      fd.append("universityId", universityId);
      fd.append("title", title);
      fd.append("author", document.getElementById("res-author").value.trim());
      fd.append("publisher", document.getElementById("res-publisher").value.trim());
      fd.append("branch", document.getElementById("res-branch").value.trim() || "All Branches");
      fd.append("semester", document.getElementById("res-semester").value);
      fd.append("subject", document.getElementById("res-subject").value.trim());
      fd.append("price", document.getElementById("res-price").value);
      fd.append("badge", document.getElementById("res-badge").value);
      fd.append("description", document.getElementById("res-description").value.trim());
      fd.append("affiliateLink", affiliateLink);
      fd.append("visible", document.getElementById("res-visible").checked.toString());
      if (newImageFile) fd.append("image", newImageFile);

      try {
        if (isEdit) {
          await Pivot.api(`/resources/${resource.id}`, { method: "PUT", body: fd, isForm: true });
        } else {
          await Pivot.api("/resources", { method: "POST", body: fd, isForm: true });
        }
        Pivot.toast(isEdit ? "Resource updated" : "Resource added", "success");
        overlay.remove();
        if (onSaved) onSaved();
      } catch (e) { Pivot.toast(e.message, "error"); }
    });
  }

  load();
})();
