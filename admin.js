/* =========================================================
   INTERNAL ADMIN PORTAL — HOÀNG LONG ĐỨC HIẾU
   - Car Wash Logging, Service & Pricing Editor,
     Hoàng Sơn Parts Uploader, Import/Export Inventory,
     CSV/Excel & JSON Export, Supabase Cloud Sync Setup
   ========================================================= */

(() => {
  const Store = window.HLDHStore;
  const { CAR_TYPES, CARE_CAT_NAMES } = Store;

  let isUnlocked = false;
  let activeTab = "dashboard";
  let uploadedPartImg = "./assets/parts-brake.jpg";
  let partSearchFilter = "";
  let txTypeFilter = "all";
  let datePreset = "all";
  let dateFrom = "";
  let dateTo = "";
  let hsHlMode = "catalog";
  let hsHlSearch = "";

  const DIVISION_LABELS = {
    "duc-hieu": "AUTO Đức Hiếu",
    "hoang-son": "Phụ tùng Hoàng Sơn",
    "hoang-long": "Bơm kim Hoàng Long",
    "hoang-son-to-hoang-long": "Hoàng Sơn → Bơm kim HL",
  };

  function toLocalYMD(d) {
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  function applyDatePreset(preset) {
    datePreset = preset || "all";
    const now = new Date();
    if (datePreset === "today") {
      const ymd = toLocalYMD(now);
      dateFrom = ymd;
      dateTo = ymd;
    } else if (datePreset === "7d") {
      const start = new Date(now);
      start.setDate(start.getDate() - 6);
      dateFrom = toLocalYMD(start);
      dateTo = toLocalYMD(now);
    } else if (datePreset === "month") {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      dateFrom = toLocalYMD(start);
      dateTo = toLocalYMD(now);
    } else if (datePreset === "all") {
      dateFrom = "";
      dateTo = "";
    }
    const fromEl = document.getElementById("dashDateFrom");
    const toEl = document.getElementById("dashDateTo");
    if (fromEl) fromEl.value = dateFrom;
    if (toEl) toEl.value = dateTo;
    document.querySelectorAll("#datePresetGroup [data-date-preset]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.datePreset === datePreset);
    });
  }

  function getDateFilteredTransactions() {
    const all = Store.getTransactions();
    if (!dateFrom && !dateTo) return all;
    const startMs = dateFrom ? new Date(`${dateFrom}T00:00:00`).getTime() : -Infinity;
    const endMs = dateTo ? new Date(`${dateTo}T23:59:59.999`).getTime() : Infinity;
    return all.filter((t) => {
      const ms = new Date(t.createdAt).getTime();
      return ms >= startMs && ms <= endMs;
    });
  }

  function getDateRangeLabel() {
    if (datePreset === "today") return `Hôm nay (${dateFrom.split("-").reverse().join("/")})`;
    if (datePreset === "7d") return `7 ngày gần nhất (${dateFrom.split("-").reverse().join("/")} – ${dateTo.split("-").reverse().join("/")})`;
    if (datePreset === "month") return `Tháng ${new Date().getMonth() + 1}/${new Date().getFullYear()}`;
    if (dateFrom || dateTo) {
      const f = dateFrom ? dateFrom.split("-").reverse().join("/") : "...";
      const t = dateTo ? dateTo.split("-").reverse().join("/") : "...";
      return `${f} – ${t}`;
    }
    return "Toàn thời gian";
  }

  function getDateRangeFileSuffix() {
    if (dateFrom && dateTo && dateFrom === dateTo) return dateFrom;
    if (dateFrom && dateTo) return `${dateFrom}_den_${dateTo}`;
    return new Date().toISOString().slice(0, 10);
  }

  async function withBusy(btn, busyLabel, task) {
    if (!btn) return task();
    if (btn.disabled) return;
    const prevText = btn.textContent;
    btn.disabled = true;
    if (busyLabel) btn.textContent = busyLabel;
    try {
      return await task();
    } finally {
      btn.disabled = false;
      if (busyLabel) btn.textContent = prevText;
    }
  }

  function formatVND(amount) {
    return new Intl.NumberFormat("vi-VN").format(Number(amount) || 0) + "đ";
  }

  function formatDateTime(iso) {
    const d = new Date(iso);
    const pad = (n) => String(n).padStart(2, "0");
    return `${pad(d.getHours())}:${pad(d.getMinutes())} ${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
  }

  function escapeHTML(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 3200);
  }

  function notifySyncOutcome(baseMsg, res) {
    if (!Store.getCloudConfig().enabled) {
      showToast(baseMsg);
      return;
    }
    if (res?.cloudSynced) {
      showToast(`${baseMsg} · Đã đồng bộ lên Cloud!`);
    } else if (res?.reason === "no_auth") {
      showToast(`${baseMsg} (Lưu trên máy — Hãy đăng nhập Cloud ở tab Đồng bộ Cloud để đẩy lên mạng)`);
    } else if (res?.reason && res.reason !== "local") {
      showToast(`${baseMsg} (Lỗi đồng bộ Cloud: ${res.reason})`);
    } else {
      showToast(baseMsg);
    }
  }

  // ================= THEME =================
  function applyTheme(t) {
    const valid = t === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", valid);
    const toggleBtn = document.getElementById("admThemeToggle");
    if (toggleBtn) {
      const nextLabel = valid === "dark" ? "Chuyển sang chế độ Sáng" : "Chuyển sang chế độ Tối";
      toggleBtn.setAttribute("aria-label", nextLabel);
      toggleBtn.setAttribute("title", nextLabel);
    }
  }
  applyTheme(Store.getTheme());

  document.getElementById("admThemeToggle")?.addEventListener("click", () => {
    const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    Store.setTheme(next);
    applyTheme(next);
  });

  // ================= AUTH GATE =================
  const pinGate = document.getElementById("pinGate");
  const adminWorkspace = document.getElementById("adminWorkspace");
  const pinForm = document.getElementById("pinForm");
  const pinInput = document.getElementById("pinInput");
  const pinError = document.getElementById("pinError");
  const logoutBtn = document.getElementById("admLogoutBtn");

  async function unlockAdmin() {
    isUnlocked = true;
    pinGate.hidden = true;
    adminWorkspace.hidden = false;
    logoutBtn.hidden = false;

    try {
      await Store.syncFromCloud({ includeTransactions: true });
    } catch {
      // stay local if offline or not configured
    }
    renderAll();
  }

  pinForm?.addEventListener("submit", (e) => {
    e.preventDefault();
    if (pinInput.value.trim() === Store.getPin()) {
      pinError.hidden = true;
      unlockAdmin();
      showToast("Đã mở Cổng Quản Lý Nội Bộ");
    } else {
      pinError.hidden = false;
      pinInput.select();
    }
  });

  logoutBtn?.addEventListener("click", () => {
    isUnlocked = false;
    adminWorkspace.hidden = true;
    pinGate.hidden = false;
    logoutBtn.hidden = true;
    pinInput.value = "";
    pinInput.focus();
  });

  // ================= TAB NAVIGATION =================
  function switchTab(tabId) {
    activeTab = tabId || "dashboard";
    document.querySelectorAll(".adm-tab").forEach((t) => {
      const active = t.dataset.tab === activeTab;
      t.classList.toggle("active", active);
      t.setAttribute("aria-selected", active ? "true" : "false");
    });
    document.querySelectorAll(".adm-panel").forEach((p) => p.classList.toggle("active", p.id === `panel-${activeTab}`));
    renderActivePanel();
  }

  document.querySelector(".adm-tabs")?.addEventListener("click", (e) => {
    const btn = e.target.closest(".adm-tab");
    if (btn) switchTab(btn.dataset.tab);
  });

  // ================= SYNC BADGE =================
  function updateSyncBadge() {
    const badge = document.getElementById("syncStatusBadge");
    const warnBanner = document.getElementById("cloudWarnBanner");
    const cfg = Store.getCloudConfig();
    const sess = Store.getCloudSession();
    if (badge) {
      if (cfg.enabled && sess) {
        badge.textContent = `Cloud Đã kết nối · ${sess.user?.email || "Admin"}`;
        badge.classList.add("cloud-on");
      } else if (cfg.enabled) {
        badge.textContent = "Cloud Sẵn sàng (Chưa đăng nhập Admin)";
        badge.classList.remove("cloud-on");
      } else {
        badge.textContent = "Cục bộ · Tự đồng bộ cùng máy";
        badge.classList.remove("cloud-on");
      }
    }
    if (warnBanner) {
      warnBanner.hidden = !(cfg.enabled && !sess);
    }
  }

  document.getElementById("jumpCloudAuthBtn")?.addEventListener("click", () => {
    switchTab("cloud");
    setTimeout(() => document.getElementById("cloudAuthEmail")?.focus(), 80);
  });

  // ================= RENDER DASHBOARD & TRANSACTIONS =================
  function renderDashboard() {
    const txs = getDateFilteredTransactions();
    const parts = Store.getParts();
    const care = Store.getCareProducts();

    const rangeBadge = document.getElementById("dashRangeBadge");
    if (rangeBadge) rangeBadge.textContent = getDateRangeLabel();

    const gsCfg = Store.getGoogleSheetConfig();
    const linkedLink = document.getElementById("openLinkedSheetLink");
    const gsHint = document.getElementById("gsheetStatusHint");
    if (linkedLink) {
      if (gsCfg.sheetUrl && /^https?:\/\//i.test(gsCfg.sheetUrl)) {
        linkedLink.href = gsCfg.sheetUrl;
        linkedLink.hidden = false;
      } else {
        linkedLink.hidden = true;
      }
    }
    if (gsHint) {
      gsHint.textContent = gsCfg.webhookUrl
        ? "Đã liên kết Google Sheet công ty — bấm 'Đẩy thẳng lên Google Sheet công ty' để cập nhật cả 3 bảng trong 1 chạm."
        : "Chọn bảng để mở & dán nhanh (Cmd/Ctrl+V) hoặc gắn URL Apps Script ở tab Đồng bộ Cloud để đẩy thẳng 1 chạm.";
    }

    const washTxs = txs.filter((t) => t.txType === "wash");
    const expTxs = txs.filter((t) => t.txType === "export");
    const hsHlTxs = txs.filter((t) => t.division === "hoang-son-to-hoang-long");
    const impTxs = txs.filter((t) => t.txType === "import" && t.division !== "hoang-son-to-hoang-long");

    const washRev = washTxs.reduce((s, t) => s + (t.totalAmount || 0), 0);
    const expRev = expTxs.reduce((s, t) => s + (t.totalAmount || 0), 0);
    const expQty = expTxs.reduce((s, t) => s + (t.quantity || 0), 0);
    const impCost = impTxs.reduce((s, t) => s + (t.totalAmount || 0), 0);
    const impQty = impTxs.reduce((s, t) => s + (t.quantity || 0), 0);
    const hsHlQty = hsHlTxs.reduce((s, t) => s + (t.quantity || 0), 0);

    const totalStock = parts.reduce((s, p) => s + (Number(p.stockQty) || 0), 0) + care.reduce((s, c) => s + (Number(c.stockQty) || 0), 0);
    const lowCount = parts.filter((p) => (Number(p.stockQty) || 0) <= 2).length + care.filter((c) => (Number(c.stockQty) || 0) <= 3).length;

    document.getElementById("kpiWashCount").textContent = washTxs.length;
    document.getElementById("kpiWashRev").textContent = `Thu rửa & DV: ${formatVND(washRev)}`;
    document.getElementById("kpiExportCount").textContent = expQty;
    document.getElementById("kpiExportRev").textContent = `Doanh thu xuất: ${formatVND(expRev)}`;
    document.getElementById("kpiImportCount").textContent = impQty;
    document.getElementById("kpiImportCost").textContent = hsHlQty > 0
      ? `Chi nhập: ${formatVND(impCost)} · HS→HL: ${hsHlQty}`
      : `Chi nhập hàng: ${formatVND(impCost)}`;
    document.getElementById("kpiTotalStock").textContent = totalStock;
    document.getElementById("kpiLowStockNote").textContent = `${parts.length} phụ tùng · ${care.length} đồ chăm sóc (${lowCount} sắp hết)`;

    const filteredTxs = txs.filter((t) => {
      if (txTypeFilter === "all") return true;
      if (txTypeFilter === "hs-to-hl") return t.division === "hoang-son-to-hoang-long";
      if (txTypeFilter === "import") return t.txType === "import" && t.division !== "hoang-son-to-hoang-long";
      return t.txType === txTypeFilter;
    });
    const tbody = document.getElementById("recentTxBody");
    const typeBadges = {
      wash: `<span class="badge badge-wash">Rửa / DV</span>`,
      import: `<span class="badge badge-import">Nhập kho</span>`,
      export: `<span class="badge badge-export">Xuất / Bán</span>`,
      "hs-to-hl": `<span class="badge badge-hshl">HS → Bơm kim HL</span>`,
    };

    tbody.innerHTML = filteredTxs.length
      ? filteredTxs
          .slice(0, 80)
          .map(
            (t) => `
          <tr>
            <td>${formatDateTime(t.createdAt)}</td>
            <td>${t.division === "hoang-son-to-hoang-long" ? typeBadges["hs-to-hl"] : typeBadges[t.txType] || escapeHTML(t.txType)}</td>
            <td><strong>${escapeHTML(t.itemName)}</strong>${t.itemCode ? ` <span class="sku-pill">${escapeHTML(t.itemCode)}</span>` : ""}</td>
            <td>${t.txType === "wash" ? escapeHTML(t.carType || "-") : `x${t.quantity}${t.carType ? ` · ${escapeHTML(t.carType)}` : ""}`}</td>
            <td><strong>${formatVND(t.totalAmount)}</strong></td>
            <td>${escapeHTML(t.note || "-")}</td>
            <td><button type="button" class="mini-btn del" data-del-tx="${escapeHTML(t.id)}">Xóa</button></td>
          </tr>`
          )
          .join("")
      : `<tr><td colspan="7" class="muted">Không có giao dịch nào trong khoảng thời gian đã chọn.</td></tr>`;
  }

  document.getElementById("datePresetGroup")?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-date-preset]");
    if (!btn) return;
    applyDatePreset(btn.dataset.datePreset);
    renderDashboard();
  });

  ["dashDateFrom", "dashDateTo"].forEach((id) => {
    document.getElementById(id)?.addEventListener("change", () => {
      datePreset = "custom";
      dateFrom = document.getElementById("dashDateFrom").value || "";
      dateTo = document.getElementById("dashDateTo").value || "";
      document.querySelectorAll("#datePresetGroup [data-date-preset]").forEach((btn) => btn.classList.remove("active"));
      renderDashboard();
    });
  });

  document.getElementById("txFilterSelect")?.addEventListener("change", (e) => {
    txTypeFilter = e.target.value;
    renderDashboard();
  });

  function sanitizeImageUrl(url, fallback = "./assets/parts-brake.jpg") {
    const clean = String(url || "").trim();
    if (!clean) return fallback;
    if (/^(https?:\/\/|\.\/assets\/|assets\/|data:image\/(png|jpeg|jpg|webp|gif);base64,)/i.test(clean)) {
      return clean;
    }
    return fallback;
  }

  function getWashPriceForCar(carKey) {
    const washSvc = Store.getServices().find((s) => s.id === "wash");
    const dynamicPrice = Number(washSvc?.prices?.[carKey]);
    if (dynamicPrice > 0) return dynamicPrice;
    return CAR_TYPES[carKey]?.washPrice || 0;
  }

  function buildServiceTiers(prices, existingTiers) {
    const carOrder = [
      { key: "sedan", label: "Sedan" },
      { key: "cuv", label: "CUV" },
      { key: "suv", label: "SUV" },
      { key: "mpv", label: "MPV" },
      { key: "pickup", label: "Bán tải" },
    ];
    const groups = [];
    for (const car of carOrder) {
      const val = Number(prices?.[car.key]) || 0;
      const prev = groups[groups.length - 1];
      if (prev && prev.val === val) {
        prev.labels.push(car.label);
      } else {
        groups.push({ val, labels: [car.label] });
      }
    }
    const fmtPrice = (val) => (val > 0 ? formatVND(val) : "Liên hệ báo giá");
    const baseTiers = groups.map((g) => ({
      label: g.labels.join(" / "),
      price: fmtPrice(g.val),
      highlight: g.val > 0,
    }));

    const vehicleTierRe = /^(Sedan|CUV|SUV|MPV|Bán tải)(\s*\/\s*(Sedan|CUV|SUV|MPV|Bán tải))*(\s*\(từ\))?$/i;
    const extraTiers = Array.isArray(existingTiers)
      ? existingTiers.filter((t) => !vehicleTierRe.test(String(t.label || "").trim()) && !/^Film cách nhiệt/i.test(String(t.label || "").trim()))
      : [];

    return [...baseTiers, ...extraTiers];
  }

  // ================= WASHED CARS & CUSTOM SERVICES =================
  function renderCarsPanel() {
    document.querySelectorAll("#quickWashGrid [data-car-wash]").forEach((btn) => {
      const key = btn.dataset.carWash;
      const priceSpan = btn.querySelector("span");
      if (priceSpan && CAR_TYPES[key]) {
        priceSpan.textContent = formatVND(getWashPriceForCar(key));
      }
    });

    const washTxs = Store.getTransactions().filter((t) => t.txType === "wash");
    const breakdownEl = document.getElementById("washBreakdownList");
    breakdownEl.innerHTML = Object.entries(CAR_TYPES)
      .map(([key, info]) => {
        const matched = washTxs.filter((t) => t.carType.toLowerCase() === info.label.toLowerCase() && t.itemId === `wash_${key}`);
        const sum = matched.reduce((s, t) => s + (t.totalAmount || 0), 0);
        const unitPrice = getWashPriceForCar(key);
        return `
        <div class="breakdown-row">
          <div><strong>${escapeHTML(info.label)}</strong> <span class="muted">(${formatVND(unitPrice)}/xe)</span></div>
          <div><strong>${matched.length} xe</strong> · ${formatVND(sum)}</div>
        </div>`;
      })
      .join("");

    const tbody = document.getElementById("washHistoryBody");
    tbody.innerHTML = washTxs.length
      ? washTxs
          .slice(0, 40)
          .map(
            (t) => `
          <tr>
            <td>${formatDateTime(t.createdAt)}</td>
            <td><strong>${escapeHTML(t.itemName)}</strong> (${escapeHTML(t.carType || "-")})</td>
            <td><strong>${formatVND(t.totalAmount)}</strong></td>
            <td>${escapeHTML(t.note || "-")}</td>
            <td><button type="button" class="mini-btn del" data-del-tx="${escapeHTML(t.id)}" aria-label="Xóa dòng này"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg></button></td>
          </tr>`
          )
          .join("")
      : `<tr><td colspan="5" class="muted">Chưa ghi nhận lượt rửa xe nào.</td></tr>`;
  }

  document.getElementById("quickWashGrid")?.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-car-wash]");
    if (!btn || btn.disabled) return;
    const key = btn.dataset.carWash;
    const car = CAR_TYPES[key];
    if (!car) return;

    const price = getWashPriceForCar(key);
    const plate = document.getElementById("washPlateInput").value.trim().toUpperCase();

    await withBusy(btn, null, async () => {
      const res = await Store.recordTransaction({
        txType: "wash",
        division: "duc-hieu",
        itemId: `wash_${key}`,
        itemName: "Rửa xe tiêu chuẩn",
        carType: car.label,
        quantity: 1,
        unitPrice: price,
        note: plate,
      });
      document.getElementById("washPlateInput").value = "";
      renderAll();
      notifySyncOutcome(`Đã ghi nhận +1 xe ${car.label} (${formatVND(price)})`, res);
    });
  });

  document.getElementById("customServiceLogForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const submitBtn = e.target.querySelector('button[type="submit"]');
    const division = document.getElementById("logSvcDivision").value;
    const carType = document.getElementById("logSvcCarType").value;
    const name = document.getElementById("logSvcName").value.trim();
    const amount = parseInt(document.getElementById("logSvcAmount").value, 10) || 0;
    const note = document.getElementById("logSvcNote").value.trim();
    if (!name) return;

    await withBusy(submitBtn, "Đang ghi...", async () => {
      const res = await Store.recordTransaction({
        txType: "wash",
        division,
        itemId: `svc_${Date.now()}`,
        itemName: name,
        carType,
        quantity: 1,
        unitPrice: amount,
        note,
      });
      e.target.reset();
      renderAll();
      notifySyncOutcome(`Đã ghi nhận dịch vụ: ${name}`, res);
    });
  });

  document.getElementById("clearWashTxBtn")?.addEventListener("click", async () => {
    if (!confirm("Xóa toàn bộ lịch sử xe đã rửa & dịch vụ?")) return;
    const res = await Store.clearTransactions("wash");
    renderAll();
    notifySyncOutcome("Đã xóa lịch sử rửa xe", res);
  });

  // ================= SERVICES & PRICING CRUD =================
  function renderServicesPanel() {
    const list = Store.getServices();
    const tbody = document.getElementById("adminServicesBody");
    tbody.innerHTML = list
      .map(
        (s) => `
      <tr>
        <td><strong>${escapeHTML(s.name)}</strong><div class="muted small-txt">${escapeHTML(s.categoryLabel)}</div></td>
        <td>${formatVND(s.prices?.sedan)} / ${formatVND(s.prices?.suv)}</td>
        <td>${formatVND(s.prices?.mpv)} / ${formatVND(s.prices?.pickup)}</td>
        <td>${escapeHTML(s.time || "-")}</td>
        <td class="tbl-actions">
          <button type="button" class="mini-btn" data-edit-svc="${escapeHTML(s.id)}">Sửa giá</button>
          ${s.id !== "wash" ? `<button type="button" class="mini-btn del" data-del-svc="${escapeHTML(s.id)}">Xóa</button>` : ""}
        </td>
      </tr>`
      )
      .join("");
  }

  function resetSvcForm() {
    document.getElementById("serviceForm").reset();
    document.getElementById("editSvcId").value = "";
    document.getElementById("svcFormHeading").textContent = "Thêm hoặc Cập nhật Dịch vụ & Bảng giá";
    document.getElementById("submitSvcBtn").textContent = "Lưu dịch vụ lên Web Khách";
    document.getElementById("cancelSvcEditBtn").hidden = true;
  }

  document.getElementById("cancelSvcEditBtn")?.addEventListener("click", resetSvcForm);

  document.getElementById("serviceForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const submitBtn = document.getElementById("submitSvcBtn");
    const editId = document.getElementById("editSvcId").value;
    const existing = Store.getServices().find((s) => s.id === editId);

    const prices = {
      sedan: parseInt(document.getElementById("svcPriceSedan").value, 10) || 0,
      cuv: parseInt(document.getElementById("svcPriceCuv").value, 10) || 0,
      suv: parseInt(document.getElementById("svcPriceSuv").value, 10) || 0,
      mpv: parseInt(document.getElementById("svcPriceMpv").value, 10) || 0,
      pickup: parseInt(document.getElementById("svcPricePickup").value, 10) || 0,
    };

    const items = document
      .getElementById("svcItemsText")
      .value.split("\n")
      .map((x) => x.trim())
      .filter(Boolean);

    const svcObj = {
      id: editId || `svc_${Date.now()}`,
      name: document.getElementById("svcName").value.trim(),
      categoryLabel: document.getElementById("svcCatLabel").value.trim(),
      time: document.getElementById("svcTime").value.trim(),
      shortDesc: document.getElementById("svcDesc").value.trim(),
      prices,
      items: items.length ? items : existing?.items || [],
      tiers: buildServiceTiers(prices, existing?.tiers),
      sortOrder: existing?.sortOrder || Store.getServices().length + 1,
    };

    await withBusy(submitBtn, "Đang lưu...", async () => {
      const res = await Store.upsertService(svcObj);
      resetSvcForm();
      renderAll();
      notifySyncOutcome(`Đã cập nhật dịch vụ "${svcObj.name}"`, res);
    });
  });

  document.getElementById("adminServicesBody")?.addEventListener("click", async (e) => {
    const editBtn = e.target.closest("[data-edit-svc]");
    if (editBtn) {
      const svc = Store.getServices().find((s) => s.id === editBtn.dataset.editSvc);
      if (!svc) return;
      document.getElementById("editSvcId").value = svc.id;
      document.getElementById("svcName").value = svc.name;
      document.getElementById("svcCatLabel").value = svc.categoryLabel;
      document.getElementById("svcTime").value = svc.time || "";
      document.getElementById("svcDesc").value = svc.shortDesc || "";
      document.getElementById("svcPriceSedan").value = svc.prices?.sedan || 0;
      document.getElementById("svcPriceCuv").value = svc.prices?.cuv || 0;
      document.getElementById("svcPriceSuv").value = svc.prices?.suv || 0;
      document.getElementById("svcPriceMpv").value = svc.prices?.mpv || 0;
      document.getElementById("svcPricePickup").value = svc.prices?.pickup || 0;
      document.getElementById("svcItemsText").value = (svc.items || []).join("\n");
      document.getElementById("svcFormHeading").textContent = `Đang sửa dịch vụ: ${svc.name}`;
      document.getElementById("submitSvcBtn").textContent = "Lưu cập nhật bảng giá";
      document.getElementById("cancelSvcEditBtn").hidden = false;
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    const delBtn = e.target.closest("[data-del-svc]");
    if (delBtn) {
      if (!confirm("Xóa dịch vụ này khỏi Web Khách?")) return;
      const res = await Store.deleteService(delBtn.dataset.delSvc);
      renderAll();
      notifySyncOutcome("Đã xóa dịch vụ", res);
    }
  });

  // ================= HOÀNG SƠN PARTS UPLOADER =================
  function compressImageToBlob(file, maxSide = 760, quality = 0.8) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (ev) => {
        const img = new Image();
        img.onload = () => {
          let w = img.width;
          let h = img.height;
          if (w > maxSide || h > maxSide) {
            if (w >= h) {
              h = Math.round((h * maxSide) / w);
              w = maxSide;
            } else {
              w = Math.round((w * maxSide) / h);
              h = maxSide;
            }
          }
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          canvas.getContext("2d").drawImage(img, 0, 0, w, h);

          const toBlobWithMime = (mime) =>
            new Promise((res) => {
              canvas.toBlob((blob) => res(blob), mime, quality);
            });

          toBlobWithMime("image/webp").then(async (blob) => {
            if (blob && blob.type === "image/webp") {
              resolve({ blob, dataUrl: canvas.toDataURL("image/webp", quality) });
            } else {
              const jpgBlob = await toBlobWithMime("image/jpeg");
              resolve({ blob: jpgBlob, dataUrl: canvas.toDataURL("image/jpeg", quality) });
            }
          });
        };
        img.onerror = reject;
        img.src = ev.target.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  document.getElementById("partFileInput")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const hintEl = document.getElementById("partUploadHint");
    hintEl.textContent = "Đang nén ảnh...";
    try {
      const { blob, dataUrl } = await compressImageToBlob(file);
      const kb = Math.max(1, Math.round((blob?.size || dataUrl.length) / 1024));

      if (blob && Store.getCloudConfig().enabled && Store.getCloudSession()) {
        hintEl.textContent = `Đang tải ảnh (${kb}KB) lên Supabase Storage...`;
        const up = await Store.uploadPartImage(blob, file.name);
        if (up.uploaded && up.publicUrl) {
          uploadedPartImg = up.publicUrl;
          document.getElementById("partPreviewImg").src = up.publicUrl;
          document.getElementById("partImageUrl").value = up.publicUrl;
          hintEl.textContent = `Đã lưu "${file.name}" (${kb}KB) lên Supabase Storage (nhẹ & tải nhanh 4G).`;
          return;
        }
      }

      uploadedPartImg = dataUrl;
      document.getElementById("partPreviewImg").src = dataUrl;
      document.getElementById("partImageUrl").value = "";
      hintEl.textContent = `Đã nén "${file.name}" (${kb}KB · lưu cục bộ; đăng nhập Cloud để lưu Storage).`;
    } catch {
      hintEl.textContent = "Không đọc được file ảnh này.";
    }
  });

  document.getElementById("partImageUrl")?.addEventListener("input", (e) => {
    const v = e.target.value.trim();
    if (v) {
      const safe = sanitizeImageUrl(v, "");
      if (safe) {
        uploadedPartImg = safe;
        document.getElementById("partPreviewImg").src = safe;
      }
    }
  });

  function resetPartForm() {
    document.getElementById("partForm").reset();
    document.getElementById("editPartId").value = "";
    uploadedPartImg = "./assets/parts-brake.jpg";
    document.getElementById("partPreviewImg").src = uploadedPartImg;
    document.getElementById("partFormHeading").textContent = "Up hàng mới lên Kho Phụ Tùng Hoàng Sơn";
    document.getElementById("submitPartBtn").textContent = "Đăng phụ tùng lên Web Khách";
    document.getElementById("cancelPartEditBtn").hidden = true;
    document.getElementById("partUploadHint").textContent = "Ảnh chọn từ máy sẽ tự nén nhẹ để đồng bộ nhanh.";
  }

  document.getElementById("cancelPartEditBtn")?.addEventListener("click", resetPartForm);

  document.getElementById("partForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const submitBtn = document.getElementById("submitPartBtn");
    const editId = document.getElementById("editPartId").value;
    const part = {
      id: editId || `hs_${Date.now()}`,
      name: document.getElementById("partName").value.trim(),
      code: document.getElementById("partCode").value.trim().toUpperCase(),
      price: parseInt(document.getElementById("partPrice").value, 10) || 0,
      stockQty: parseInt(document.getElementById("partStockQty").value, 10) || 0,
      category: document.getElementById("partCategory").value,
      status: document.getElementById("partStatus").value,
      compat: document.getElementById("partCompat").value.trim(),
      image: sanitizeImageUrl(uploadedPartImg, "./assets/parts-brake.jpg"),
    };

    await withBusy(submitBtn, "Đang đăng...", async () => {
      try {
        const res = await Store.upsertPart(part);
        resetPartForm();
        renderAll();
        notifySyncOutcome(`Đã đăng "${part.name}" (${part.code})`, res);
      } catch (err) {
        showToast(err.message);
      }
    });
  });

  function renderPartsPanel() {
    const q = partSearchFilter.trim().toLowerCase();
    const list = Store.getParts().filter(
      (p) => !q || p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q)
    );
    const tbody = document.getElementById("adminPartsBody");
    tbody.innerHTML = list.length
      ? list
          .map(
            (p) => `
          <tr>
            <td><img src="${escapeHTML(sanitizeImageUrl(p.image, "./assets/parts-brake.jpg"))}" class="tbl-thumb" alt="" /></td>
            <td><span class="sku-pill">${escapeHTML(p.code)}</span></td>
            <td><strong>${escapeHTML(p.name)}</strong><div class="muted small-txt">${escapeHTML(p.compat || "")}</div></td>
            <td><strong>${p.price > 0 ? formatVND(p.price) : "Liên hệ"}</strong></td>
            <td><strong>${p.stockQty ?? 0}</strong> (${escapeHTML(p.status)})</td>
            <td class="tbl-actions">
              <button type="button" class="mini-btn" data-quick-imp-part="${escapeHTML(p.id)}">+Nhập</button>
              <button type="button" class="mini-btn" data-quick-exp-part="${escapeHTML(p.id)}">-Xuất</button>
              <button type="button" class="mini-btn" data-edit-part="${escapeHTML(p.id)}">Sửa</button>
              <button type="button" class="mini-btn del" data-del-part="${escapeHTML(p.id)}">Xóa</button>
            </td>
          </tr>`
          )
          .join("")
      : `<tr><td colspan="6" class="muted">Không có phụ tùng phù hợp.</td></tr>`;
  }

  document.getElementById("adminPartSearch")?.addEventListener("input", (e) => {
    partSearchFilter = e.target.value;
    renderPartsPanel();
  });

  document.getElementById("resetPartsBtn")?.addEventListener("click", async () => {
    if (!confirm("Khôi phục lại danh mục phụ tùng mẫu ban đầu?")) return;
    const res = await Store.resetParts();
    renderAll();
    notifySyncOutcome("Đã khôi phục phụ tùng mẫu", res);
  });

  document.getElementById("adminPartsBody")?.addEventListener("click", async (e) => {
    const impBtn = e.target.closest("[data-quick-imp-part]");
    if (impBtn) {
      const p = Store.getParts().find((x) => x.id === impBtn.dataset.quickImpPart);
      if (p) {
        await withBusy(impBtn, null, async () => {
          const res = await Store.recordTransaction({
            txType: "import",
            division: "hoang-son",
            itemId: p.id,
            itemCode: p.code,
            itemName: p.name,
            quantity: 1,
            unitPrice: p.price,
            note: "Nhập nhanh +1",
          });
          renderAll();
          notifySyncOutcome(`Đã nhập +1 ${p.code}`, res);
        });
      }
      return;
    }

    const expBtn = e.target.closest("[data-quick-exp-part]");
    if (expBtn) {
      const p = Store.getParts().find((x) => x.id === expBtn.dataset.quickExpPart);
      if (p) {
        const curStock = Number(p.stockQty) || 0;
        if (curStock < 1 && !confirm(`Phụ tùng ${p.code} hiện hết tồn kho (${curStock}). Vẫn ghi nhận xuất bán 1 chiếc?`)) {
          return;
        }
        await withBusy(expBtn, null, async () => {
          const res = await Store.recordTransaction({
            txType: "export",
            division: "hoang-son",
            itemId: p.id,
            itemCode: p.code,
            itemName: p.name,
            quantity: 1,
            unitPrice: p.price,
            note: "Xuất bán nhanh",
          });
          renderAll();
          notifySyncOutcome(`Đã xuất -1 ${p.code}`, res);
        });
      }
      return;
    }

    const editBtn = e.target.closest("[data-edit-part]");
    if (editBtn) {
      const p = Store.getParts().find((x) => x.id === editBtn.dataset.editPart);
      if (!p) return;
      document.getElementById("editPartId").value = p.id;
      document.getElementById("partName").value = p.name;
      document.getElementById("partCode").value = p.code;
      document.getElementById("partPrice").value = p.price;
      document.getElementById("partStockQty").value = p.stockQty ?? 0;
      document.getElementById("partCategory").value = p.category;
      document.getElementById("partStatus").value = p.status;
      document.getElementById("partCompat").value = p.compat || "";
      uploadedPartImg = p.image || "./assets/parts-brake.jpg";
      document.getElementById("partPreviewImg").src = uploadedPartImg;
      document.getElementById("partFormHeading").textContent = `Đang sửa: ${p.name}`;
      document.getElementById("submitPartBtn").textContent = "Lưu thay đổi phụ tùng";
      document.getElementById("cancelPartEditBtn").hidden = false;
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    const delBtn = e.target.closest("[data-del-part]");
    if (delBtn) {
      if (!confirm("Xóa phụ tùng này khỏi Web Khách?")) return;
      const res = await Store.deletePart(delBtn.dataset.delPart);
      renderAll();
      notifySyncOutcome("Đã xóa phụ tùng", res);
    }
  });

  // ================= IMPORT / EXPORT INVENTORY & CARE PRODUCTS =================
  function getUnifiedInventoryOptions() {
    const parts = Store.getParts().map((p) => ({
      value: `hoang-son|${p.id}`,
      label: `[Hoàng Sơn · ${p.code}] ${p.name} (Tồn: ${p.stockQty ?? 0})`,
      price: p.price,
      name: p.name,
      code: p.code,
      division: "hoang-son",
      id: p.id,
    }));
    const care = Store.getCareProducts().map((c) => ({
      value: `duc-hieu|${c.id}`,
      label: `[Đức Hiếu] ${c.name} (Tồn: ${c.stockQty ?? 0})`,
      price: c.price,
      name: c.name,
      code: "",
      division: "duc-hieu",
      id: c.id,
    }));
    return { parts, care };
  }

  function renderInventoryPanel() {
    const { parts, care } = getUnifiedInventoryOptions();
    const htmlOpts = `
      <optgroup label="Phụ tùng Hoàng Sơn">${parts.map((x) => `<option value="${escapeHTML(x.value)}" data-price="${x.price}">${escapeHTML(x.label)}</option>`).join("")}</optgroup>
      <optgroup label="Đồ chăm sóc AUTO Đức Hiếu">${care.map((x) => `<option value="${escapeHTML(x.value)}" data-price="${x.price}">${escapeHTML(x.label)}</option>`).join("")}</optgroup>
    `;

    const impSel = document.getElementById("impItemSelect");
    const expSel = document.getElementById("expItemSelect");
    const prevImp = impSel.value;
    const prevExp = expSel.value;
    impSel.innerHTML = htmlOpts;
    expSel.innerHTML = htmlOpts;
    if (prevImp) impSel.value = prevImp;
    if (prevExp) expSel.value = prevExp;

    // Auto-fill export unit price from selected item
    const selOpt = expSel.selectedOptions?.[0];
    if (selOpt) {
      document.getElementById("expUnitPrice").value = selOpt.dataset.price || 0;
    }

    const tbody = document.getElementById("adminCareBody");
    tbody.innerHTML = Store.getCareProducts()
      .map(
        (c) => `
      <tr>
        <td><strong>${escapeHTML(c.name)}</strong><div class="muted small-txt">${escapeHTML(c.desc || "")}</div></td>
        <td>${escapeHTML(CARE_CAT_NAMES[c.category] || c.category)}</td>
        <td><strong>${formatVND(c.price)}</strong></td>
        <td><strong>${c.stockQty ?? 0}</strong></td>
        <td>${escapeHTML(c.status)}</td>
        <td>
          <div class="tbl-actions">
            <button type="button" class="mini-btn" data-edit-care="${escapeHTML(c.id)}">Sửa</button>
            <button type="button" class="mini-btn del" data-del-care="${escapeHTML(c.id)}">Xóa</button>
          </div>
        </td>
      </tr>`
      )
      .join("");
  }

  document.getElementById("expItemSelect")?.addEventListener("change", (e) => {
    const opt = e.target.selectedOptions?.[0];
    if (opt) document.getElementById("expUnitPrice").value = opt.dataset.price || 0;
  });

  function resolveSelectedOption(val) {
    const [division, id] = val.split("|");
    if (division === "hoang-son") {
      const p = Store.getParts().find((x) => x.id === id);
      return p ? { division, id: p.id, code: p.code, name: p.name, stockQty: Number(p.stockQty) || 0 } : null;
    }
    const c = Store.getCareProducts().find((x) => x.id === id);
    return c ? { division, id: c.id, code: "", name: c.name, stockQty: Number(c.stockQty) || 0 } : null;
  }

  document.getElementById("importForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const submitBtn = e.target.querySelector('button[type="submit"]');
    const item = resolveSelectedOption(document.getElementById("impItemSelect").value);
    if (!item) return;
    const quantity = parseInt(document.getElementById("impQty").value, 10) || 1;
    const unitPrice = parseInt(document.getElementById("impUnitPrice").value, 10) || 0;
    const note = document.getElementById("impNote").value.trim();

    await withBusy(submitBtn, "Đang nhập...", async () => {
      const res = await Store.recordTransaction({
        txType: "import",
        division: item.division,
        itemId: item.id,
        itemCode: item.code,
        itemName: item.name,
        quantity,
        unitPrice,
        note,
      });
      document.getElementById("impNote").value = "";
      renderAll();
      notifySyncOutcome(`Đã nhập +${quantity} ${item.name}`, res);
    });
  });

  document.getElementById("exportForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const submitBtn = e.target.querySelector('button[type="submit"]');
    const item = resolveSelectedOption(document.getElementById("expItemSelect").value);
    if (!item) return;
    const quantity = parseInt(document.getElementById("expQty").value, 10) || 1;
    const unitPrice = parseInt(document.getElementById("expUnitPrice").value, 10) || 0;
    const note = document.getElementById("expNote").value.trim();

    if (quantity > item.stockQty) {
      const ok = confirm(
        `"${item.name}" hiện chỉ còn tồn ${item.stockQty}. Bạn đang xuất ${quantity} — vẫn xác nhận xuất và đưa tồn kho về 0?`
      );
      if (!ok) return;
    }

    await withBusy(submitBtn, "Đang xuất...", async () => {
      const res = await Store.recordTransaction({
        txType: "export",
        division: item.division,
        itemId: item.id,
        itemCode: item.code,
        itemName: item.name,
        quantity,
        unitPrice,
        note,
      });
      document.getElementById("expNote").value = "";
      renderAll();
      notifySyncOutcome(`Đã xuất -${quantity} ${item.name}`, res);
    });
  });

  function resetCareForm() {
    document.getElementById("careProductForm")?.reset();
    const idEl = document.getElementById("editCareId");
    if (idEl) idEl.value = "";
    const heading = document.getElementById("careFormHeading");
    if (heading) heading.textContent = "Thêm sản phẩm chăm sóc xe (AUTO Đức Hiếu)";
    const btn = document.getElementById("submitCareBtn");
    if (btn) btn.textContent = "Thêm đồ chăm sóc xe";
    const cancelBtn = document.getElementById("cancelCareEditBtn");
    if (cancelBtn) cancelBtn.hidden = true;
  }

  document.getElementById("cancelCareEditBtn")?.addEventListener("click", resetCareForm);

  document.getElementById("careProductForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const submitBtn = document.getElementById("submitCareBtn");
    const editId = document.getElementById("editCareId")?.value || "";
    const qty = parseInt(document.getElementById("careQty").value, 10) || 0;
    await withBusy(submitBtn, editId ? "Đang cập nhật..." : "Đang thêm...", async () => {
      const res = await Store.upsertCareProduct({
        id: editId || `dh_${Date.now()}`,
        name: document.getElementById("careName").value.trim(),
        category: document.getElementById("careCat").value,
        price: parseInt(document.getElementById("carePrice").value, 10) || 0,
        stockQty: qty,
        status: qty === 0 ? "Tạm hết hàng" : qty <= 3 ? "Sắp hết hàng" : "Sẵn tại xưởng",
        desc: document.getElementById("careDesc").value.trim(),
      });
      resetCareForm();
      renderAll();
      notifySyncOutcome(editId ? "Đã cập nhật sản phẩm chăm sóc xe Đức Hiếu" : "Đã thêm sản phẩm chăm sóc xe Đức Hiếu", res);
    });
  });

  document.getElementById("adminCareBody")?.addEventListener("click", async (e) => {
    const editBtn = e.target.closest("[data-edit-care]");
    if (editBtn) {
      const c = Store.getCareProducts().find((x) => x.id === editBtn.dataset.editCare);
      if (!c) return;
      document.getElementById("editCareId").value = c.id;
      document.getElementById("careName").value = c.name;
      document.getElementById("careCat").value = c.category || "dung-dich";
      document.getElementById("carePrice").value = c.price ?? 0;
      document.getElementById("careQty").value = c.stockQty ?? 0;
      document.getElementById("careDesc").value = c.desc || "";
      document.getElementById("careFormHeading").textContent = `Đang sửa: ${c.name}`;
      document.getElementById("submitCareBtn").textContent = "Lưu thay đổi sản phẩm";
      document.getElementById("cancelCareEditBtn").hidden = false;
      document.getElementById("careProductForm")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }

    const delBtn = e.target.closest("[data-del-care]");
    if (!delBtn) return;
    if (!confirm("Xóa sản phẩm chăm sóc xe này?")) return;
    const res = await Store.deleteCareProduct(delBtn.dataset.delCare);
    if (document.getElementById("editCareId")?.value === delBtn.dataset.delCare) resetCareForm();
    renderAll();
    notifySyncOutcome("Đã xóa sản phẩm", res);
  });

  // ================= HOÀNG SƠN -> BƠM KIM HOÀNG LONG =================
  function updateHsHlComputedTotal() {
    const qty = Math.max(1, parseInt(document.getElementById("hsHlQty")?.value, 10) || 1);
    const price = Math.max(0, parseInt(document.getElementById("hsHlUnitPrice")?.value, 10) || 0);
    const out = document.getElementById("hsHlComputedTotal");
    if (out) out.textContent = formatVND(qty * price);
  }

  function applyHsHlMode(mode) {
    hsHlMode = mode === "manual" ? "manual" : "catalog";
    const catBox = document.getElementById("hsHlCatalogFields");
    const manBox = document.getElementById("hsHlManualFields");
    if (catBox) catBox.hidden = hsHlMode !== "catalog";
    if (manBox) manBox.hidden = hsHlMode !== "manual";
    document.querySelectorAll("#hsHlModeToggle [data-hshl-mode]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.hshlMode === hsHlMode);
    });
    if (hsHlMode === "catalog") {
      const sel = document.getElementById("hsHlPartSelect");
      const opt = sel?.selectedOptions?.[0];
      if (opt && document.getElementById("hsHlUnitPrice")) {
        document.getElementById("hsHlUnitPrice").value = opt.dataset.price || 0;
      }
    }
    updateHsHlComputedTotal();
  }

  function renderHsToHlPanel() {
    const parts = Store.getParts();
    const sel = document.getElementById("hsHlPartSelect");
    if (sel) {
      const prev = sel.value;
      sel.innerHTML = parts.length
        ? parts
            .map(
              (p) =>
                `<option value="${escapeHTML(p.id)}" data-price="${Number(p.price) || 0}" data-code="${escapeHTML(p.code)}" data-stock="${Number(p.stockQty) || 0}">[${escapeHTML(p.code)}] ${escapeHTML(p.name)} (Tồn HS: ${p.stockQty ?? 0})</option>`
            )
            .join("")
        : `<option value="">(Kho Hoàng Sơn chưa có mã hàng — chuyển sang Nhập tay mã hàng mới)</option>`;
      if (prev && parts.some((p) => p.id === prev)) sel.value = prev;
      if (hsHlMode === "catalog") {
        const opt = sel.selectedOptions?.[0];
        if (opt && document.getElementById("hsHlUnitPrice")) {
          document.getElementById("hsHlUnitPrice").value = opt.dataset.price || 0;
        }
      }
    }
    updateHsHlComputedTotal();

    const allHsHl = getDateFilteredTransactions().filter((t) => t.division === "hoang-son-to-hoang-long");
    const totalQty = allHsHl.reduce((s, t) => s + (Number(t.quantity) || 0), 0);
    const totalAmt = allHsHl.reduce((s, t) => s + (Number(t.totalAmount) || 0), 0);

    const kCount = document.getElementById("kpiHsHlCount");
    const kRange = document.getElementById("kpiHsHlRangeNote");
    const kQty = document.getElementById("kpiHsHlQty");
    const kTotal = document.getElementById("kpiHsHlTotal");
    if (kCount) kCount.textContent = allHsHl.length;
    if (kRange) kRange.textContent = getDateRangeLabel();
    if (kQty) kQty.textContent = totalQty;
    if (kTotal) kTotal.textContent = formatVND(totalAmt);

    const q = hsHlSearch.trim().toLowerCase();
    const list = allHsHl.filter((t) => {
      if (!q) return true;
      return (
        String(t.itemName || "").toLowerCase().includes(q) ||
        String(t.itemCode || "").toLowerCase().includes(q) ||
        String(t.carType || "").toLowerCase().includes(q) ||
        String(t.note || "").toLowerCase().includes(q)
      );
    });

    const tbody = document.getElementById("hsToHlHistoryBody");
    if (tbody) {
      tbody.innerHTML = list.length
        ? list
            .map(
              (t) => `
          <tr>
            <td>${formatDateTime(t.createdAt)}</td>
            <td>${t.itemCode ? `<span class="sku-pill">${escapeHTML(t.itemCode)}</span>` : "—"}</td>
            <td><strong>${escapeHTML(t.itemName)}</strong>${t.itemId ? `<div class="muted small-txt">Từ kho Hoàng Sơn (đã trừ tồn)</div>` : `<div class="muted small-txt">Hàng bơm kim nhập tay</div>`}</td>
            <td><strong>x${t.quantity}</strong></td>
            <td>${formatVND(t.unitPrice)}</td>
            <td><strong>${formatVND(t.totalAmount)}</strong></td>
            <td>${t.carType ? `<strong>${escapeHTML(t.carType)}</strong>` : ""}${t.carType && t.note ? " · " : ""}${escapeHTML(t.note || (t.carType ? "" : "—"))}</td>
            <td><button type="button" class="mini-btn del" data-del-tx="${escapeHTML(t.id)}">Xóa</button></td>
          </tr>`
            )
            .join("")
        : `<tr><td colspan="8" class="muted">Chưa có phiếu nhập hàng nào từ Hoàng Sơn cho Bơm kim Hoàng Long trong kỳ này.</td></tr>`;
    }
  }

  document.getElementById("hsHlModeToggle")?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-hshl-mode]");
    if (btn) applyHsHlMode(btn.dataset.hshlMode);
  });

  document.getElementById("hsHlPartSelect")?.addEventListener("change", (e) => {
    const opt = e.target.selectedOptions?.[0];
    if (opt && document.getElementById("hsHlUnitPrice")) {
      document.getElementById("hsHlUnitPrice").value = opt.dataset.price || 0;
      updateHsHlComputedTotal();
    }
  });

  ["hsHlQty", "hsHlUnitPrice"].forEach((id) => {
    document.getElementById(id)?.addEventListener("input", updateHsHlComputedTotal);
  });

  document.getElementById("hsHlSearchInput")?.addEventListener("input", (e) => {
    hsHlSearch = e.target.value;
    renderHsToHlPanel();
  });

  document.getElementById("hsToHlForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const submitBtn = document.getElementById("submitHsToHlBtn");
    const quantity = Math.max(1, parseInt(document.getElementById("hsHlQty").value, 10) || 1);
    const unitPrice = Math.max(0, parseInt(document.getElementById("hsHlUnitPrice").value, 10) || 0);
    const vehicle = document.getElementById("hsHlVehicle").value.trim();
    const note = document.getElementById("hsHlNote").value.trim();

    let itemId = "";
    let itemCode = "";
    let itemName = "";

    if (hsHlMode === "catalog") {
      const partId = document.getElementById("hsHlPartSelect").value;
      const part = Store.getParts().find((p) => p.id === partId);
      if (!part) {
        showToast("Hãy chọn 1 phụ tùng từ kho Hoàng Sơn hoặc chuyển sang Nhập tay mã hàng mới");
        return;
      }
      const deductStock = Boolean(document.getElementById("hsHlDeductStock")?.checked);
      if (deductStock && quantity > (Number(part.stockQty) || 0)) {
        const ok = confirm(
          `Kho Hoàng Sơn hiện chỉ còn tồn ${part.stockQty ?? 0} cho "${part.name}". Bạn đang cấp ${quantity} sang Bơm kim Hoàng Long — vẫn xác nhận và đưa tồn kho Hoàng Sơn về 0?`
        );
        if (!ok) return;
      }
      itemId = deductStock ? part.id : "";
      itemCode = part.code || "";
      itemName = part.name;
    } else {
      itemName = document.getElementById("hsHlCustomName").value.trim();
      itemCode = document.getElementById("hsHlCustomCode").value.trim().toUpperCase();
      if (!itemName) {
        showToast("Vui lòng nhập tên phụ tùng / linh kiện bơm kim");
        document.getElementById("hsHlCustomName")?.focus();
        return;
      }
    }

    await withBusy(submitBtn, "Đang ghi phiếu...", async () => {
      const res = await Store.recordTransaction({
        txType: "import",
        division: "hoang-son-to-hoang-long",
        itemId,
        itemCode,
        itemName,
        carType: vehicle,
        quantity,
        unitPrice,
        note: note || "Hoàng Sơn cấp cho Bơm kim Hoàng Long",
      });
      document.getElementById("hsHlQty").value = 1;
      document.getElementById("hsHlVehicle").value = "";
      document.getElementById("hsHlNote").value = "";
      if (hsHlMode === "manual") {
        document.getElementById("hsHlCustomName").value = "";
        document.getElementById("hsHlCustomCode").value = "";
      }
      renderAll();
      notifySyncOutcome(`Đã ghi nhận phiếu HS → Bơm kim HL: x${quantity} ${itemName}`, res);
    });
  });

  // Shared Transaction Delete (with confirmation & automatic stock revert for import/export)
  document.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-del-tx]");
    if (!btn || btn.disabled) return;
    const txId = btn.dataset.delTx;
    const tx = Store.getTransactions().find((t) => t.id === txId);
    if (!tx) return;

    const isHsToHl = tx.division === "hoang-son-to-hoang-long";
    const isStockTx = (tx.txType === "import" || tx.txType === "export") && tx.itemId;
    const promptMsg = isHsToHl
      ? isStockTx
        ? `Xóa phiếu Hoàng Sơn → Bơm kim Hoàng Long "${tx.itemName}" (SL: ${tx.quantity}) và tự động hoàn lại tồn kho Hoàng Sơn?`
        : `Xóa phiếu Hoàng Sơn → Bơm kim Hoàng Long "${tx.itemName}" (SL: ${tx.quantity})?`
      : isStockTx
        ? `Xóa phiếu ${tx.txType === "import" ? "nhập" : "xuất"} "${tx.itemName}" (SL: ${tx.quantity}) và tự động hoàn lại tồn kho?`
        : `Xóa dòng giao dịch "${tx.itemName}" khỏi lịch sử?`;
    if (!confirm(promptMsg)) return;

    await withBusy(btn, null, async () => {
      const res = await Store.deleteTransaction(txId, { revertStock: true });
      renderAll();
      notifySyncOutcome(res.stockReverted ? "Đã xóa phiếu & hoàn lại tồn kho" : "Đã xóa dòng giao dịch", res);
    });
  });

  // ================= EXPORT TO NATIVE EXCEL (.XLSX), GOOGLE SHEETS & JSON =================
  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function buildWashSheetSpec() {
    const rangeLabel = getDateRangeLabel();
    const rows = getDateFilteredTransactions()
      .filter((t) => t.txType === "wash")
      .map((t) => [
        formatDateTime(t.createdAt),
        DIVISION_LABELS[t.division] || t.division,
        t.itemName,
        t.carType || "-",
        Number(t.totalAmount) || 0,
        t.note || "",
      ]);
    return {
      name: "Xe đã rửa",
      title: "BÁO CÁO XE ĐÃ RỬA & DỊCH VỤ — CÔNG TY CP HOÀNG LONG ĐỨC HIẾU",
      subtitle: `Kỳ báo cáo: ${rangeLabel} · Xuất lúc ${formatDateTime(new Date().toISOString())}`,
      headers: ["Thời gian", "Đơn vị", "Dịch vụ", "Cỡ xe", "Số tiền (VNĐ)", "Biển số / Ghi chú"],
      rows,
      numericCols: [4],
      sumCols: [4],
    };
  }

  function buildTxSheetSpec() {
    const rangeLabel = getDateRangeLabel();
    const rows = getDateFilteredTransactions()
      .filter((t) => (t.txType === "import" || t.txType === "export") && t.division !== "hoang-son-to-hoang-long")
      .map((t) => [
        formatDateTime(t.createdAt),
        t.txType === "import" ? "Nhập kho" : "Xuất / Bán",
        DIVISION_LABELS[t.division] || t.division,
        t.itemCode || "-",
        t.itemName,
        Number(t.quantity) || 0,
        Number(t.unitPrice) || 0,
        Number(t.totalAmount) || 0,
        t.note || "",
      ]);
    return {
      name: "Nhập - Xuất kho",
      title: "BÁO CÁO NHẬP / XUẤT KHO — CÔNG TY CP HOÀNG LONG ĐỨC HIẾU",
      subtitle: `Kỳ báo cáo: ${rangeLabel} · Xuất lúc ${formatDateTime(new Date().toISOString())}`,
      headers: ["Thời gian", "Loại phiếu", "Đơn vị", "Mã hàng", "Tên hàng", "Số lượng", "Đơn giá (VNĐ)", "Thành tiền (VNĐ)", "Ghi chú"],
      rows,
      numericCols: [5, 6, 7],
      sumCols: [5, 7],
    };
  }

  function buildHsToHlSheetSpec() {
    const rangeLabel = getDateRangeLabel();
    const rows = getDateFilteredTransactions()
      .filter((t) => t.division === "hoang-son-to-hoang-long")
      .map((t) => [
        formatDateTime(t.createdAt),
        t.itemCode || "-",
        t.itemName,
        Number(t.quantity) || 0,
        Number(t.unitPrice) || 0,
        Number(t.totalAmount) || 0,
        t.carType || "-",
        t.note || "",
      ]);
    return {
      name: "Hoàng Sơn - Hoàng Long",
      title: "PHIẾU NHẬP HÀNG HOÀNG SƠN CHO BƠM KIM HOÀNG LONG",
      subtitle: `Kỳ báo cáo: ${rangeLabel} · Xuất lúc ${formatDateTime(new Date().toISOString())}`,
      headers: ["Thời gian", "Mã hàng", "Tên phụ tùng / Linh kiện", "Số lượng", "Đơn giá (VNĐ)", "Thành tiền (VNĐ)", "Dòng xe / Biển số", "Ghi chú giao nhận"],
      rows,
      numericCols: [3, 4, 5],
      sumCols: [3, 5],
    };
  }

  function buildStockSheetSpec() {
    const partRows = Store.getParts().map((p) => [
      "Phụ tùng Hoàng Sơn",
      p.code,
      p.name,
      Number(p.price) || 0,
      Number(p.stockQty) || 0,
      p.status || "Sẵn hàng",
      p.compat || "",
    ]);
    const careRows = Store.getCareProducts().map((c) => [
      "Đồ chăm sóc AUTO Đức Hiếu",
      "-",
      c.name,
      Number(c.price) || 0,
      Number(c.stockQty) || 0,
      c.status || "Sẵn tại xưởng",
      c.desc || "",
    ]);
    return {
      name: "Tồn kho hiện tại",
      title: "TỒN KHO HIỆN TẠI — HOÀNG SƠN & AUTO ĐỨC HIẾU",
      subtitle: `Cập nhật lúc ${formatDateTime(new Date().toISOString())}`,
      headers: ["Kho / Đơn vị", "Mã hàng", "Tên mặt hàng", "Giá bán (VNĐ)", "Tồn kho", "Trạng thái", "Ghi chú / Dòng xe"],
      rows: [...partRows, ...careRows],
      numericCols: [3, 4],
      sumCols: [4],
    };
  }

  document.getElementById("expAllXlsxBtn")?.addEventListener("click", () => {
    window.HLDHExcel.downloadXlsx(`bao-cao-tong-hop-hldh-${getDateRangeFileSuffix()}.xlsx`, [
      buildWashSheetSpec(),
      buildTxSheetSpec(),
      buildHsToHlSheetSpec(),
      buildStockSheetSpec(),
    ]);
    showToast(`Đã xuất Excel Tổng hợp 4 Sheet (.xlsx) — ${getDateRangeLabel()}`);
  });

  document.getElementById("expWashXlsxBtn")?.addEventListener("click", () => {
    window.HLDHExcel.downloadXlsx(`bao-cao-rua-xe-${getDateRangeFileSuffix()}.xlsx`, [buildWashSheetSpec()]);
    showToast(`Đã xuất Excel Xe đã rửa (.xlsx) — ${getDateRangeLabel()}`);
  });

  document.getElementById("expTxXlsxBtn")?.addEventListener("click", () => {
    window.HLDHExcel.downloadXlsx(`bao-cao-nhap-xuat-${getDateRangeFileSuffix()}.xlsx`, [buildTxSheetSpec()]);
    showToast(`Đã xuất Excel Nhập / Xuất (.xlsx) — ${getDateRangeLabel()}`);
  });

  function exportHsToHlXlsx() {
    window.HLDHExcel.downloadXlsx(`hoang-son-nhap-hoang-long-${getDateRangeFileSuffix()}.xlsx`, [buildHsToHlSheetSpec()]);
    showToast(`Đã xuất Excel Hoàng Sơn → Bơm kim Hoàng Long (.xlsx) — ${getDateRangeLabel()}`);
  }

  document.getElementById("expHsToHlXlsxBtn")?.addEventListener("click", exportHsToHlXlsx);
  document.getElementById("expHsHlLocalBtn")?.addEventListener("click", exportHsToHlXlsx);

  document.getElementById("expStockXlsxBtn")?.addEventListener("click", () => {
    window.HLDHExcel.downloadXlsx(`ton-kho-hldh-${new Date().toISOString().slice(0, 10)}.xlsx`, [buildStockSheetSpec()]);
    showToast("Đã xuất Excel Tồn kho hiện tại (.xlsx)");
  });

  async function copySpecAndOpenGoogleSheets(spec) {
    const tsv = window.HLDHExcel.toTSV(spec.headers, spec.rows);
    try {
      await navigator.clipboard.writeText(tsv);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = tsv;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    window.open("https://sheets.new", "_blank", "noopener");
    showToast(`Đã sao chép "${spec.name}" (${spec.rows.length} dòng) — bấm Cmd+V / Ctrl+V vào ô A1 trên Google Trang tính!`);
  }

  document.getElementById("openGoogleSheetBtn")?.addEventListener("click", async () => {
    const mode = document.getElementById("gsheetReportSelect")?.value || "wash";
    const spec =
      mode === "tx"
        ? buildTxSheetSpec()
        : mode === "hs-to-hl"
          ? buildHsToHlSheetSpec()
          : mode === "stock"
            ? buildStockSheetSpec()
            : buildWashSheetSpec();
    await copySpecAndOpenGoogleSheets(spec);
  });

  document.getElementById("gsheetHsHlBtn")?.addEventListener("click", async () => {
    await copySpecAndOpenGoogleSheets(buildHsToHlSheetSpec());
  });

  async function pushToGoogleSheets(btn) {
    const cfg = Store.getGoogleSheetConfig();
    if (!cfg.webhookUrl || !/^https:\/\/script\.google\.com\//i.test(cfg.webhookUrl)) {
      switchTab("cloud");
      setTimeout(() => {
        document.getElementById("gsheetSetupCard")?.scrollIntoView({ behavior: "smooth", block: "center" });
        document.getElementById("gsheetWebhookInput")?.focus();
      }, 100);
      showToast("Chưa gắn URL Google Apps Script — hãy làm theo hướng dẫn 1 lần ở mục này!");
      return;
    }

    const washSpec = buildWashSheetSpec();
    const txSpec = buildTxSheetSpec();
    const hsToHlSpec = buildHsToHlSheetSpec();
    const stockSpec = buildStockSheetSpec();
    const payload = {
      exportedAt: formatDateTime(new Date().toISOString()),
      dateRangeLabel: getDateRangeLabel(),
      washRows: washSpec.rows,
      txRows: txSpec.rows,
      hsToHlRows: hsToHlSpec.rows,
      stockRows: stockSpec.rows,
    };

    await withBusy(btn, "Đang đẩy lên Sheets...", async () => {
      try {
        await fetch(cfg.webhookUrl, {
          method: "POST",
          mode: "no-cors",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify(payload),
        });
        showToast(
          `Đã gửi 4 bảng (${washSpec.rows.length} rửa xe, ${txSpec.rows.length} phiếu kho, ${hsToHlSpec.rows.length} HS→HL, ${stockSpec.rows.length} tồn kho) lên Google Trang tính!`
        );
      } catch (err) {
        showToast(`Lỗi gửi sang Google Trang tính: ${err.message}`);
      }
    });
  }

  document.getElementById("pushGoogleSheetBtn")?.addEventListener("click", (e) => pushToGoogleSheets(e.currentTarget));
  document.getElementById("testGsheetPushBtn")?.addEventListener("click", (e) => pushToGoogleSheets(e.currentTarget));

  document.getElementById("expJsonBackupBtn")?.addEventListener("click", () => {
    const json = JSON.stringify(Store.exportFullBackup(), null, 2);
    downloadFile(`sao-luu-hldh-${new Date().toISOString().slice(0, 10)}.json`, json, "application/json");
    showToast("Đã tải tệp sao lưu toàn bộ dữ liệu (.json)");
  });

  document.getElementById("impJsonBackupInput")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      await Store.restoreFullBackup(JSON.parse(text));
      renderAll();
      showToast("Đã khôi phục dữ liệu thành công");
    } catch {
      showToast("Tệp JSON sao lưu không hợp lệ");
    }
    e.target.value = "";
  });

  // ================= CLOUD SYNC & SECURITY SETTINGS =================
  function renderCloudPanel() {
    const cfg = Store.getCloudConfig();
    const sess = Store.getCloudSession();
    const gsCfg = Store.getGoogleSheetConfig();
    document.getElementById("cloudUrlInput").value = cfg.url || "";
    document.getElementById("cloudKeyInput").value = cfg.anonKey || "";
    const whEl = document.getElementById("gsheetWebhookInput");
    const shEl = document.getElementById("gsheetUrlInput");
    if (whEl) whEl.value = gsCfg.webhookUrl || "";
    if (shEl) shEl.value = gsCfg.sheetUrl || "";

    const statusEl = document.getElementById("cloudAuthStatusText");
    const logoutBtn = document.getElementById("cloudLogoutBtn");
    const loginBtn = document.getElementById("cloudLoginBtn");
    if (sess) {
      const role = sess.user?.app_metadata?.role;
      statusEl.innerHTML = `Đang đăng nhập Cloud với tài khoản <strong>${escapeHTML(sess.user?.email || "")}</strong>${role === "admin" ? " (Quyền Admin đã xác thực)" : " (Chưa cấp role admin trong app_metadata)"}.`;
      logoutBtn.hidden = false;
      loginBtn.textContent = "Đổi tài khoản Cloud";
    } else {
      statusEl.textContent = "Đăng nhập tài khoản Admin Supabase để mọi thao tác up hàng, sửa giá và nhập/xuất kho được ghi thẳng lên đám mây cho tất cả khách hàng cùng xem.";
      logoutBtn.hidden = true;
      loginBtn.textContent = "Đăng nhập Admin Cloud";
    }
  }

  document.getElementById("cloudAuthForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const loginBtn = document.getElementById("cloudLoginBtn");
    const email = document.getElementById("cloudAuthEmail").value.trim();
    const password = document.getElementById("cloudAuthPassword").value;
    await withBusy(loginBtn, "Đang đăng nhập...", async () => {
      try {
        const sess = await Store.signInCloud(email, password);
        document.getElementById("cloudAuthPassword").value = "";
        updateSyncBadge();
        renderCloudPanel();
        await Store.syncFromCloud({ includeTransactions: true });
        renderAll();
        showToast(`Đã đăng nhập Cloud: ${sess?.user?.email || email}`);
      } catch (err) {
        showToast(`Lỗi đăng nhập Cloud: ${err.message}`);
      }
    });
  });

  document.getElementById("cloudLogoutBtn")?.addEventListener("click", () => {
    Store.signOutCloud();
    updateSyncBadge();
    renderCloudPanel();
    showToast("Đã đăng xuất tài khoản Cloud");
  });

  document.getElementById("cloudConfigForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const submitBtn = e.target.querySelector('button[type="submit"]');
    const url = document.getElementById("cloudUrlInput").value.trim();
    const key = document.getElementById("cloudKeyInput").value.trim();
    Store.saveCloudOverride(url, key);
    updateSyncBadge();
    if (!url || !key) {
      showToast("Đã chuyển về chế độ Cục bộ (Local)");
      return;
    }
    await withBusy(submitBtn, "Đang đồng bộ...", async () => {
      try {
        await Store.syncFromCloud({ includeTransactions: true });
        renderAll();
        showToast("Kết nối Supabase & đồng bộ thành công!");
      } catch (err) {
        showToast(`Lỗi kết nối Supabase: ${err.message}`);
      }
    });
  });

  document.getElementById("pushCloudBtn")?.addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    await withBusy(btn, "Đang đẩy dữ liệu...", async () => {
      try {
        const counts = await Store.pushAllToCloud();
        showToast(`Đã đẩy lên Cloud: ${counts.parts} phụ tùng, ${counts.services} dịch vụ, ${counts.care} sản phẩm.`);
      } catch (err) {
        showToast(`Chưa đẩy được lên Cloud: ${err.message}`);
      }
    });
  });

  document.getElementById("copyConfigSnippetBtn")?.addEventListener("click", () => {
    const url = document.getElementById("cloudUrlInput").value.trim();
    const key = document.getElementById("cloudKeyInput").value.trim();
    const code = `window.HLDH_SUPABASE_CONFIG = {\n  url: "${url}",\n  anonKey: "${key}",\n};`;
    navigator.clipboard?.writeText(code).catch(() => {});
    showToast("Đã copy đoạn cấu hình supabase-config.js");
  });

  document.getElementById("changePinForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const newPin = document.getElementById("newPinInput").value.trim();
    if (Store.setPin(newPin)) {
      e.target.reset();
      showToast("Đã đổi mã PIN quản trị mới");
    } else {
      showToast("PIN phải có ít nhất 4 ký tự");
    }
  });

  document.getElementById("copySqlBtn")?.addEventListener("click", async () => {
    try {
      const res = await fetch("./supabase-setup.sql");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const sql = await res.text();
      if (!sql.includes("create table")) throw new Error("Invalid SQL file");
      await navigator.clipboard.writeText(sql);
      showToast("Đã copy toàn bộ nội dung supabase-setup.sql");
    } catch {
      showToast("Không tải được supabase-setup.sql. Hãy kiểm tra tệp này trong kho triển khai.");
    }
  });

  document.getElementById("gsheetConfigForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const webhookUrl = document.getElementById("gsheetWebhookInput").value.trim();
    const sheetUrl = document.getElementById("gsheetUrlInput").value.trim();
    if (webhookUrl && !/^https:\/\/script\.google\.com\//i.test(webhookUrl)) {
      showToast("URL Web App phải bắt đầu bằng https://script.google.com/...");
      return;
    }
    if (sheetUrl && !/^https:\/\/docs\.google\.com\/spreadsheets\//i.test(sheetUrl)) {
      showToast("Link Google Trang tính phải bắt đầu bằng https://docs.google.com/spreadsheets/...");
      return;
    }
    Store.saveGoogleSheetConfig(webhookUrl, sheetUrl);
    renderDashboard();
    showToast(webhookUrl ? "Đã lưu liên kết Google Trang tính!" : "Đã xóa cấu hình Google Trang tính");
  });

  document.getElementById("copyGasBtn")?.addEventListener("click", async () => {
    try {
      const res = await fetch("./google-sheets-sync.gs");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const code = await res.text();
      if (!code.includes("function doPost")) throw new Error("Invalid Apps Script file");
      await navigator.clipboard.writeText(code);
      showToast("Đã copy mã Google Apps Script — dán vào Tiện ích mở rộng -> Apps Script!");
    } catch {
      showToast("Không tải được tệp google-sheets-sync.gs.");
    }
  });

  // ================= MASTER RENDER =================
  function renderActivePanel() {
    if (!isUnlocked) return;
    updateSyncBadge();
    switch (activeTab) {
      case "cars":
        renderCarsPanel();
        break;
      case "services":
        renderServicesPanel();
        break;
      case "parts":
        renderPartsPanel();
        break;
      case "inventory":
        renderInventoryPanel();
        break;
      case "hs-to-hl":
        renderHsToHlPanel();
        break;
      case "cloud":
        renderCloudPanel();
        break;
      default:
        renderDashboard();
        break;
    }
  }

  function renderAll() {
    renderActivePanel();
  }

  updateSyncBadge();
  Store.onUpdate(() => {
    if (isUnlocked) renderActivePanel();
  });
})();
