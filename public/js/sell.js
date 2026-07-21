// sell.js
(function () {
  if (!Pivot.requireAuth()) return;
  Pivot.renderNavbar("listings");
  Pivot.initSocket();

  const catSelect = document.getElementById("f-category");
  CATEGORIES.forEach((c) => {
    const opt = document.createElement("option");
    opt.value = c; opt.textContent = c;
    catSelect.appendChild(opt);
  });

  document.getElementById("condition-group").innerHTML = CONDITION_OPTIONS.map((c, i) => `
    <label class="radio-option condition-option">
      <input type="radio" name="condition" value="${c.value}" ${c.value === "Good" ? "checked" : ""} />
      <span class="condition-option-text">
        <strong>${c.value === "Other" ? "Other (please specify)" : c.value}</strong>
        <span class="small muted condition-desc">${c.desc}</span>
      </span>
    </label>
  `).join("");
  document.querySelectorAll('input[name="condition"]').forEach((r) => {
    r.addEventListener("change", () => {
      document.getElementById("f-condition-other").style.display = r.value === "Other" && r.checked ? "block" : "none";
    });
  });

  const user = Pivot.getUser();
  document.getElementById("seller-preview").innerHTML = `
    <img src="${user.avatar}" class="avatar" alt="${user.name}" />
    <div>
      <div class="row gap-6" style="align-items:center;">
        <strong class="small">${user.name}</strong>
        ${user.verified ? `<span class="verified-badge"><svg width="9" height="9" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l2.4 6.6L21 9l-5 4.4L17.4 20 12 16.5 6.6 20 8 13.4 3 9l6.6-.4z"/></svg>Verified</span>` : ""}
      </div>
      <div class="small muted mono">ID: ${user.id.slice(0, 8)}</div>
    </div>
  `;

  const files = {};
  document.querySelectorAll("[data-slot-input]").forEach((input) => {
    input.addEventListener("change", (e) => {
      const slot = e.target.dataset.slotInput;
      const file = e.target.files[0];
      if (!file) return;
      files[slot] = file;
      const label = document.querySelector(`[data-slot="${slot}"]`);
      const reader = new FileReader();
      reader.onload = (ev) => {
        label.style.backgroundImage = "none";
        const existingImg = label.querySelector("img.preview");
        const img = existingImg || document.createElement("img");
        img.className = "preview";
        img.src = ev.target.result;
        if (!existingImg) label.prepend(img);
      };
      reader.readAsDataURL(file);
    });
  });

  document.getElementById("sell-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const title = document.getElementById("f-title").value.trim();
    const category = catSelect.value;
    const price = document.getElementById("f-price").value;
    if (!title || !category || !price) {
      Pivot.toast("Title, category and price are required", "error");
      return;
    }
    const btn = document.getElementById("publish-btn");
    btn.disabled = true;
    btn.textContent = "Publishing...";

    const fd = new FormData();
    fd.append("title", title);
    fd.append("category", category);
    fd.append("type", document.getElementById("f-type").value);
    fd.append("subject", document.getElementById("f-subject").value);
    fd.append("semester", document.getElementById("f-semester").value);
    fd.append("description", document.getElementById("f-description").value);
    fd.append("notes", document.getElementById("f-notes").value);
    fd.append("price", price);
    fd.append("condition", document.querySelector('input[name="condition"]:checked')?.value || "Good");
    fd.append("conditionOther", document.getElementById("f-condition-other").value);
    Object.values(files).forEach((f) => fd.append("images", f));

    try {
      const { listing } = await Pivot.api("/listings", { method: "POST", body: fd, isForm: true });
      Pivot.toast("Listing published!", "success");
      window.location.href = `/item.html?id=${listing.id}`;
    } catch (err) {
      Pivot.toast(err.message, "error");
      btn.disabled = false;
      btn.textContent = "Publish Listing";
    }
  });
})();
