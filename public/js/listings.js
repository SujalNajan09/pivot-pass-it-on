// listings.js
(async function () {
  if (!Pivot.requireAuth()) return;
  const params = new URLSearchParams(window.location.search);
  const browseMode = params.has("browse");
  const savedMode = params.has("saved");
  Pivot.renderNavbar(browseMode ? "browse" : "listings");
  Pivot.initSocket();

  const catSelect = document.getElementById("category-select");
  CATEGORIES.forEach((c) => {
    const opt = document.createElement("option");
    opt.value = c; opt.textContent = c;
    catSelect.appendChild(opt);
  });
  if (params.get("category")) catSelect.value = params.get("category");
  if (params.get("q")) document.getElementById("search-input").value = params.get("q");

  if (savedMode) {
    document.getElementById("listings-heading").textContent = "Saved Items";
    document.getElementById("listings-sub").textContent = "Everything you've bookmarked to come back to later.";
    document.getElementById("page-title").textContent = "Saved — Pivot";
    const filterBar = document.querySelector(".filter-bar");
    if (filterBar) filterBar.style.display = "none";
  } else if (!browseMode) {
    document.getElementById("listings-heading").textContent = "My Active Listings";
    document.getElementById("listings-sub").textContent = "Everything you currently have up for sale, rent, or donation.";
    document.getElementById("page-title").textContent = "My Listings — Pivot";
    document.getElementById("status-select").value = "All";
  } else {
    document.getElementById("listings-heading").textContent = "Browse the marketplace";
    document.getElementById("listings-sub").textContent = "Verified listings from students across campus.";
    document.getElementById("page-title").textContent = "Browse — Pivot";
  }

  const grid = document.getElementById("listings-grid");

  async function load() {
    skeletonGrid(grid, 9);
    if (savedMode) {
      try {
        const { listings } = await Pivot.api("/saved");
        const search = document.getElementById("search-input").value.trim().toLowerCase();
        const filtered = search ? listings.filter((l) => l.title.toLowerCase().includes(search)) : listings;
        await renderListingGrid(grid, filtered);
      } catch (e) {
        Pivot.toast(e.message, "error");
      }
      return;
    }
    const qs = new URLSearchParams();
    const search = document.getElementById("search-input").value.trim();
    const sort = document.getElementById("sort-select").value;
    const status = document.getElementById("status-select").value;
    const category = catSelect.value;
    if (search) qs.set("search", search);
    if (sort) qs.set("sort", sort);
    if (status !== "All") qs.set("status", status);
    if (category !== "All") qs.set("category", category);
    if (!browseMode) {
      qs.set("sellerId", Pivot.getUser().id);
      qs.set("status", status); // include All incl. Inactive when viewing own
    }
    try {
      const { listings } = await Pivot.api(`/listings?${qs.toString()}`);
      // Manage controls (edit/delete/status) show on any card the current
      // user owns, or on EVERY card if they're the developer/admin account —
      // this applies in both "My Listings" and the public Browse grid.
      await renderListingGrid(grid, listings, { manage: true, onChange: load });
    } catch (e) {
      Pivot.toast(e.message, "error");
    }
  }

  document.getElementById("sort-select").addEventListener("change", load);
  document.getElementById("status-select").addEventListener("change", load);
  catSelect.addEventListener("change", load);
  let searchTimer;
  document.getElementById("search-input").addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(load, 350);
  });

  load();
})();
