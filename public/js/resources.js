// resources.js — University picker for "Books & Resources Recommended by
// University Syllabus". Students choose their university here, then land
// on university-resources.html to browse that university's materials.
(async function () {
  if (!Pivot.requireAuth()) return;
  Pivot.renderNavbar("resources");
  Pivot.initSocket();

  const me = Pivot.getUser();
  const grid = document.getElementById("universities-grid");

  if (me.isAdmin) {
    document.getElementById("add-university-btn").style.display = "inline-flex";
    document.getElementById("add-university-btn").addEventListener("click", () => openUniversityModal(null, load));
  }

  function universityCardHTML(u) {
    return `
      <div class="card" data-id="${u.id}" style="padding:20px; display:flex; flex-direction:column; gap:12px; cursor:pointer;">
        <div class="row gap-12" style="align-items:center;">
          <img src="${u.logo}" alt="${u.name}" style="width:48px; height:48px; border-radius:10px; object-fit:cover; background:var(--bg-soft);" />
          <div style="flex:1; min-width:0;">
            <strong style="display:block;">${u.shortName || u.name}</strong>
            <span class="small muted">${u.resourceCount} resource${u.resourceCount === 1 ? "" : "s"}</span>
          </div>
        </div>
        <p class="small muted" style="margin:0; line-height:1.4; min-height:34px;">${u.description || ""}</p>
        <a href="/university-resources.html?id=${u.id}" class="btn btn-outline btn-block open-university-link">View Resources →</a>
      </div>
    `;
  }

  async function load() {
    grid.innerHTML = Array.from({ length: 6 }).map(() => `<div class="card" style="padding:20px;"><div class="skeleton" style="height:110px;"></div></div>`).join("");
    try {
      const { universities } = await Pivot.api("/universities");
      if (!universities.length) {
        grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;"><h3>No universities yet</h3><p>${me.isAdmin ? "Add one with the button above." : "Check back soon."}</p></div>`;
        return;
      }
      grid.innerHTML = universities.map(universityCardHTML).join("");

      // Clicking the card itself (outside the manage buttons) opens the university.
      grid.querySelectorAll(".card").forEach((card) => {
        card.addEventListener("click", (e) => {
          if (e.target.closest("[data-edit], [data-delete]")) return;
          window.location.href = `/university-resources.html?id=${card.dataset.id}`;
        });
      });

      if (me.isAdmin) {
        universities.forEach((u) => {
          const card = grid.querySelector(`[data-id="${u.id}"]`);
          const bar = document.createElement("div");
          bar.className = "row gap-8";
          bar.innerHTML = `
            <button class="btn btn-outline btn-sm" style="flex:1;" data-edit>Edit</button>
            <button class="btn btn-danger btn-sm" style="flex:1;" data-delete>Delete</button>
          `;
          card.appendChild(bar);
          bar.querySelector("[data-edit]").addEventListener("click", (e) => { e.stopPropagation(); openUniversityModal(u, load); });
          bar.querySelector("[data-delete]").addEventListener("click", async (e) => {
            e.stopPropagation();
            if (!confirm(`Delete "${u.name}"? This will also delete all of its resources.`)) return;
            try {
              await Pivot.api(`/universities/${u.id}`, { method: "DELETE" });
              Pivot.toast("University deleted", "success");
              load();
            } catch (err) { Pivot.toast(err.message, "error"); }
          });
        });
      }
    } catch (e) {
      Pivot.toast(e.message, "error");
    }
  }

  function openUniversityModal(university, onSaved) {
    const isEdit = !!university;
    const overlay = document.createElement("div");
    overlay.style.cssText = "position:fixed; inset:0; background:rgba(15,23,42,0.5); display:flex; align-items:center; justify-content:center; z-index:200; overflow-y:auto; padding:24px 0;";
    overlay.innerHTML = `
      <div class="card" style="padding:26px; width:100%; max-width:420px;">
        <h3 style="margin-bottom:16px;">${isEdit ? "Edit university (Developer)" : "Add university (Developer)"}</h3>
        <div class="row gap-10" style="align-items:center; margin-bottom:14px;">
          <img id="uni-preview" src="${university?.logo || "/img/textbook.svg"}" class="avatar" style="width:56px; height:56px; border-radius:10px;" />
          <div>
            <input type="file" id="uni-logo" accept="image/*" style="display:none;" />
            <button type="button" class="btn btn-outline btn-sm" id="uni-logo-btn">Change logo</button>
          </div>
        </div>
        <div class="field"><label>Full name</label><input type="text" id="uni-name" value="${(university?.name || "").replace(/"/g, "&quot;")}" placeholder="e.g. Savitribai Phule Pune University" /></div>
        <div class="field"><label>Short name (shown on cards)</label><input type="text" id="uni-shortname" value="${(university?.shortName || "").replace(/"/g, "&quot;")}" placeholder="e.g. SPPU" /></div>
        <div class="field"><label>Description</label><textarea id="uni-description">${university?.description || ""}</textarea></div>
        <div class="row gap-10">
          <button class="btn btn-outline btn-block" id="uni-cancel">Cancel</button>
          <button class="btn btn-primary btn-block" id="uni-save">${isEdit ? "Save changes" : "Add university"}</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    let newLogoFile = null;
    overlay.querySelector("#uni-logo-btn").addEventListener("click", () => overlay.querySelector("#uni-logo").click());
    overlay.querySelector("#uni-logo").addEventListener("change", (e) => {
      const file = e.target.files[0];
      if (!file) return;
      newLogoFile = file;
      const reader = new FileReader();
      reader.onload = (ev) => { overlay.querySelector("#uni-preview").src = ev.target.result; };
      reader.readAsDataURL(file);
    });

    overlay.querySelector("#uni-cancel").addEventListener("click", () => overlay.remove());
    overlay.querySelector("#uni-save").addEventListener("click", async () => {
      const name = document.getElementById("uni-name").value.trim();
      if (!name) { Pivot.toast("University name is required", "error"); return; }

      const fd = new FormData();
      fd.append("name", name);
      fd.append("shortName", document.getElementById("uni-shortname").value.trim() || name);
      fd.append("description", document.getElementById("uni-description").value.trim());
      if (newLogoFile) fd.append("logo", newLogoFile);

      try {
        if (isEdit) {
          await Pivot.api(`/universities/${university.id}`, { method: "PUT", body: fd, isForm: true });
        } else {
          await Pivot.api("/universities", { method: "POST", body: fd, isForm: true });
        }
        Pivot.toast(isEdit ? "University updated" : "University added", "success");
        overlay.remove();
        if (onSaved) onSaved();
      } catch (e) { Pivot.toast(e.message, "error"); }
    });
  }

  load();
})();
