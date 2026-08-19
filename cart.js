(function () {
  const cfg = SHOP_CONFIG;
  let qty = 1;

  const qtyValue = document.getElementById("qty-value");
  const qtyMinus = document.getElementById("qty-minus");
  const qtyPlus = document.getElementById("qty-plus");
  const totalPrice = document.getElementById("total-price");
  const form = document.getElementById("order-form");
  const paymentMethodInput = document.getElementById("payment-method-input");
  const quantityInput = document.getElementById("quantity-input");
  const cashappCheckbox = document.getElementById("pm-cashapp");
  const paypalCheckbox = document.getElementById("pm-paypal");
  const cashappInfo = document.getElementById("cashapp-info");
  const paypalInfo = document.getElementById("paypal-info");
  const cashappAmount = document.getElementById("cashapp-amount");
  const paypalAmount = document.getElementById("paypal-amount");
  const paymentSelectError = document.getElementById("payment-select-error");
  const submitBtn = document.getElementById("submit-order");
  const errorEl = document.getElementById("order-error");
  const confirmationEl = document.getElementById("order-confirmation");
  const productNameDisplay = document.getElementById("product-name-display");
  const cashtagDisplay = document.getElementById("cashtag-display");
  const paypalLink = document.getElementById("paypal-link");
  const cashappQrImg = document.getElementById("cashapp-qr-img");
  const toast = document.getElementById("toast");

  // Populate from config
  productNameDisplay.textContent = cfg.productName;
  cashtagDisplay.textContent = cfg.cashtag;
  paypalLink.href = cfg.paypalLink;

  function updateTotal() {
    const amount = (cfg.price * qty).toFixed(2);
    totalPrice.textContent = amount;
    cashappAmount.textContent = "$" + amount;
    paypalAmount.textContent = "$" + amount;
    quantityInput.value = String(qty);

    // Cash App's real payment link supports a pre-filled amount: cash.app/$cashtag/AMOUNT
    const cashAppLink = "https://cash.app/" + cfg.cashtag + "/" + amount;
    const qr = qrcode(0, "M");
    qr.addData(cashAppLink);
    qr.make();
    cashappQrImg.src = qr.createDataURL(6, 4);
  }
  updateTotal();

  function selectPayment(method) {
    if (method === "cashapp") {
      paypalCheckbox.checked = false;
      paypalInfo.classList.add("hidden");
      cashappInfo.classList.toggle("hidden", !cashappCheckbox.checked);
    } else {
      cashappCheckbox.checked = false;
      cashappInfo.classList.add("hidden");
      paypalInfo.classList.toggle("hidden", !paypalCheckbox.checked);
    }
    paymentMethodInput.value = cashappCheckbox.checked
      ? "cashapp"
      : paypalCheckbox.checked
      ? "paypal"
      : "";
    if (paymentMethodInput.value) paymentSelectError.classList.add("hidden");
  }

  cashappCheckbox.addEventListener("change", () => selectPayment("cashapp"));
  paypalCheckbox.addEventListener("change", () => selectPayment("paypal"));

  let toastTimer = null;
  function showToast(message, type) {
    clearTimeout(toastTimer);
    toast.textContent = message;
    toast.className = "toast toast-" + type;
    toastTimer = setTimeout(() => toast.classList.add("hidden"), 5000);
  }

  qtyMinus.addEventListener("click", () => {
    if (qty > 1) qty -= 1;
    qtyValue.textContent = qty;
    updateTotal();
  });
  qtyPlus.addEventListener("click", () => {
    qty += 1;
    qtyValue.textContent = qty;
    updateTotal();
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    errorEl.classList.add("hidden");

    if (!paymentMethodInput.value) {
      paymentSelectError.classList.remove("hidden");
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = "Placing order…";

    const payload = {
      firstName: document.getElementById("first-name-input").value.trim(),
      lastName: document.getElementById("last-name-input").value.trim(),
      location: document.getElementById("location-input").value.trim(),
      note: document.getElementById("note-input").value.trim(),
      paymentMethod: paymentMethodInput.value,
      quantity: qty,
      unitPrice: cfg.price,
      total: Number((cfg.price * qty).toFixed(2)),
      product: cfg.productName
    };

    try {
      const res = await fetch(cfg.orderEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      const data = await res.json().catch(() => ({}));

      if (res.ok && data.ok) {
        // Backend confirmed the Telegram notification sent (within its 3 internal attempts).
        showToast("Order sent — verified ✓", "success");
        form.classList.add("hidden");
        confirmationEl.classList.remove("hidden");
      } else if (data.queued) {
        // Backend tried 3 times, could not confirm delivery, order is queued for automatic retry.
        showToast("Couldn't confirm delivery after 3 tries — we'll keep retrying automatically.", "warning");
        form.classList.add("hidden");
        confirmationEl.classList.remove("hidden");
      } else {
        throw new Error(data.error || "Request failed");
      }
    } catch (err) {
      showToast("Order could not be sent. Please try again.", "error");
      errorEl.textContent = "Order could not be sent. Please try again.";
      errorEl.classList.remove("hidden");
      submitBtn.disabled = false;
      submitBtn.textContent = "Place Order";
    }
  });
})();
