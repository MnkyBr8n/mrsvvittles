(function () {
  const listEl = document.getElementById("reviews-list");
  const summaryEl = document.getElementById("reviews-summary");
  const form = document.getElementById("review-form");
  const errorEl = document.getElementById("review-error");
  const submitBtn = document.getElementById("review-submit");
  const toast = document.getElementById("toast");

  function showToast(message, type) {
    toast.textContent = message;
    toast.className = "toast toast-" + type;
    setTimeout(() => toast.classList.add("hidden"), 4000);
  }

  function stars(n) {
    return "★".repeat(n) + "☆".repeat(5 - n);
  }

  function formatDate(iso) {
    return new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
  }

  function render(reviews) {
    if (reviews.length === 0) {
      summaryEl.textContent = "No reviews yet — be the first.";
      listEl.innerHTML = "";
      return;
    }
    const rated = reviews.filter((r) => r.rating);
    const avgPart = rated.length
      ? `${(rated.reduce((s, r) => s + r.rating, 0) / rated.length).toFixed(1)} average (${rated.length} rated) · `
      : "";
    summaryEl.textContent = `${avgPart}${reviews.length} review${reviews.length === 1 ? "" : "s"}`;

    listEl.innerHTML = reviews.map((r) => `
      <div class="review-card">
        <div class="review-top">
          <span class="review-name">${escapeHtml(r.name)}</span>
          <span class="review-date">${formatDate(r.createdAt)}</span>
        </div>
        ${r.rating ? `<div class="review-stars">${stars(r.rating)}</div>` : ""}
        <p class="review-comment">${escapeHtml(r.comment)}</p>
      </div>
    `).join("");
  }

  function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
  }

  const ratingInput = document.getElementById("review-rating");
  const starButtons = Array.from(document.querySelectorAll(".star-btn"));
  const starLabel = document.getElementById("star-rating-label");

  function paintStars(value) {
    starButtons.forEach((btn) => {
      btn.classList.toggle("filled", Number(btn.dataset.value) <= value);
    });
  }

  function setRating(value) {
    ratingInput.value = value ? String(value) : "";
    paintStars(value);
    starLabel.textContent = value ? `${value} star${value === 1 ? "" : "s"} selected` : "No rating (optional)";
  }

  starButtons.forEach((btn) => {
    const value = Number(btn.dataset.value);

    btn.addEventListener("click", () => {
      // Clicking the currently-selected star clears it — rating is optional.
      const current = Number(ratingInput.value) || 0;
      setRating(current === value ? 0 : value);
    });

    btn.addEventListener("mouseenter", () => paintStars(value));
  });

  document.getElementById("star-rating").addEventListener("mouseleave", () => {
    paintStars(Number(ratingInput.value) || 0);
  });

  async function loadReviews() {
    try {
      const res = await fetch(SHOP_CONFIG.reviewsEndpoint);
      const data = await res.json();
      render(data.reviews || []);
    } catch {
      summaryEl.textContent = "Could not load reviews.";
    }
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    errorEl.classList.add("hidden");
    submitBtn.disabled = true;
    submitBtn.textContent = "Posting…";

    const payload = {
      name: document.getElementById("review-name").value.trim(),
      rating: ratingInput.value,
      comment: document.getElementById("review-comment").value.trim()
    };

    try {
      const res = await fetch(SHOP_CONFIG.reviewsEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Could not post review.");

      form.reset();
      setRating(0);
      showToast("Review posted", "success");
      loadReviews();
    } catch (err) {
      errorEl.textContent = err.message;
      errorEl.classList.remove("hidden");
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = "Post Review";
    }
  });

  loadReviews();
})();
