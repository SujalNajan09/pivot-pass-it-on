// dashboard.js
(async function () {
  if (!Pivot.requireAuth()) return;
  Pivot.renderNavbar("dashboard");
  Pivot.initSocket();

  const user = Pivot.getUser();
  document.getElementById("hero-eyebrow").innerHTML = `
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M12 2l2.4 7.2H22l-6 4.6 2.4 7.2-6-4.6-6 4.6 2.4-7.2-6-4.6h7.6z"/></svg>
    Welcome back, ${user.name.split(" ")[0]}
  `;

  renderCategoryStrip(document.getElementById("category-strip"), (cat) => {
    window.location.href = `/listings.html?browse=1&category=${encodeURIComponent(cat)}`;
  });

  const grid = document.getElementById("recent-grid");
  skeletonGrid(grid, 8);
  try {
    const { listings } = await Pivot.api("/listings?sort=newest");
    await renderListingGrid(grid, listings.slice(0, 8));
  } catch (e) {
    Pivot.toast(e.message, "error");
  }

  // Top sellers (verified network) — derived from current listings' sellers
  try {
    const { listings } = await Pivot.api("/listings");
    const bySeller = {};
    listings.forEach((l) => {
      if (!l.seller) return;
      bySeller[l.seller.id] = bySeller[l.seller.id] || { seller: l.seller, count: 0 };
      bySeller[l.seller.id].count += 1;
    });
    const top = Object.values(bySeller).sort((a, b) => b.count - a.count).slice(0, 4);
    document.getElementById("top-sellers").innerHTML = top.map(({ seller, count }) => `
      <a href="/profile.html?id=${seller.id}" class="row gap-12" style="text-decoration:none;">
        <img src="${seller.avatar}" class="avatar" alt="${seller.name}" />
        <div style="flex:1;">
          <div class="row gap-8" style="align-items:center;">
            <strong style="font-size:0.92rem;">${seller.name}</strong>
            ${seller.verified ? `<span class="verified-badge"><svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l2.4 6.6L21 9l-5 4.4L17.4 20 12 16.5 6.6 20 8 13.4 3 9l6.6-.4z"/></svg>Verified</span>` : ""}
          </div>
          <div class="small muted">${count} active listing${count > 1 ? "s" : ""} · ⭐ ${seller.rating || "New"}</div>
        </div>
      </a>
    `).join("");
  } catch (e) { /* ignore */ }

  // Search bar → jump to Browse with the query
  document.getElementById("dash-search").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target.value.trim()) {
      window.location.href = `/listings.html?browse=1&q=${encodeURIComponent(e.target.value.trim())}`;
    }
  });

  // FAQ accordion
  const faqs = [
    ["What are Recommended Resources?", "A curated list of official books, reference material and lab manuals matched to your university's syllabus — organized by branch, semester and subject, with links to buy them online."],
    ["Is my payment secure?", "Pivot doesn't process or hold payments — you agree on a price in-app and exchange it directly with the other verified student, in person, so there's no third-party payment risk."],
    ["How do I meet a seller?", "Use in-app messaging to agree on a price, then arrange a safe, public on-campus meeting spot like the library or student center."],
    ["What is the refund policy?", "Since trades happen directly between students, refunds are arranged between the two of you. If an item isn't as described, you can report the listing and your rating history helps keep the whole network accountable."]
  ];
  document.getElementById("faq-wrap").innerHTML = faqs.map(([q, a], i) => `
    <div class="faq-item" style="border-bottom:${i < faqs.length - 1 ? "1px solid var(--line)" : "none"};">
      <button class="faq-q" data-i="${i}" style="width:100%; text-align:left; padding:18px 22px; background:none; border:none; font-weight:600; display:flex; justify-content:space-between; align-items:center;">
        ${q}
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m6 9 6 6 6-6"/></svg>
      </button>
      <div class="faq-a" style="display:none; padding:0 22px 18px; color:var(--slate); font-size:0.9rem; line-height:1.5;">${a}</div>
    </div>
  `).join("");
  document.querySelectorAll(".faq-q").forEach((btn) => {
    btn.addEventListener("click", () => {
      const answer = btn.nextElementSibling;
      answer.style.display = answer.style.display === "block" ? "none" : "block";
    });
  });
})();
