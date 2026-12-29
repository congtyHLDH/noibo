/* =========================================================
   INTERNAL ADMIN PORTAL — CÔNG TY CP HOÀNG LONG ĐỨC HIẾU
   6 Grouped Parent Tabs:
   1. Tổng quan Công ty (KPI, Date Filter, Company & Per-Unit Excel, Google Sheets)
   2. AUTO Đức Hiếu (Xe rửa, Dịch vụ & Giá, Up & Nhập/Xuất Đồ CS, Excel & HĐ ĐH)
   3. Phụ tùng Ô tô Hoàng Sơn (Up hàng, Nhập/Xuất kho, Excel & HĐ HS)
   4. Bơm kim Hoàng Long (Up hàng Kim bơm, Nhập/Xuất & Công, Excel & HĐ HL)
   5. Xuất Hóa Đơn (Tổng Công Ty + 3 Công ty con · A5/A4 & 80mm · PDF/Excel/Zalo)
   6. Đồng bộ Cloud & Cài đặt (Supabase Auth/Storage, PIN, SQL, Google Apps Script)
   ========================================================= */

(() => {
  const Store = window.HLDHStore;
  const { CAR_TYPES, CARE_CAT_NAMES, HL_CAT_NAMES } = Store;

  let isUnlocked = false;
  let activeTab = "dashboard";
  const activeSubTab = {
    "duc-hieu": "dh-wash",
    "hoang-son": "hs-up",
    "hoang-long": "hl-up",
  };

  let uploadedPartImg = "./assets/parts-brake.jpg";
  let uploadedHlImg = "./assets/diesel-injector.jpg";
  let partSearchFilter = "";
  let hlSearchFilter = "";
  let txTypeFilter = "all";
  let datePreset = "all";
  let dateFrom = "";
  let dateTo = "";
  let invoicePaper = "a5";
  let invoiceLines = [];

  const DIVISION_LABELS = {
    "duc-hieu": "AUTO Đức Hiếu",
    "hoang-son": "Phụ tùng Hoàng Sơn",
    "hoang-long": "Bơm kim Hoàng Long",
  };

  const DIVISION_SHORT = {
    "duc-hieu": "ĐH",
    "hoang-son": "HS",
    "hoang-long": "HL",
  };

  const INVOICE_BRANCHES = {
    company: {
      name: "Tổng Công Ty — Hệ sinh thái Ô tô 3 trong 1 (Đức Hiếu · Hoàng Sơn · Hoàng Long)",
      short: "Tổng Công Ty HLDH",
      address: "Trụ sở: 83 QL18, Hạ Long, Quảng Ninh · ĐH: 751 QL18 · HL: 485 Vũ Văn Hiếu",
      hotline: "Hotline / Zalo: 0972.219.288 (Nguyễn Thị Thuyên)",
      defaultLine: "Dịch vụ & Phụ tùng Ô tô Hoàng Long Đức Hiếu",
    },
    "duc-hieu": {
      name: "AUTO Đức Hiếu — Chăm Sóc Xe Hơi",
      short: "AUTO Đức Hiếu",
      address: "Đ/c: 751 QL18, Hà Tu, Quảng Ninh",
      hotline: "Hotline / Zalo: 0983.678.282 (Đức Hữu)",
      defaultLine: "Rửa xe ô tô tiêu chuẩn (Sedan)",
    },
    "hoang-son": {
      name: "Phụ Tùng Ô Tô Hoàng Sơn",
      short: "Phụ Tùng Hoàng Sơn",
      address: "Đ/c: 83 QL18, Hạ Long, Quảng Ninh",
      hotline: "Hotline / Zalo: 0972.219.288 (Nguyễn Thị Thuyên)",
      defaultLine: "Phụ tùng ô tô chính hãng / OEM",
    },
    "hoang-long": {
      name: "Bơm Kim Cao Áp Hoàng Long",
      short: "Bơm Kim Hoàng Long",
      address: "Đ/c: 485 Vũ Văn Hiếu, Hà Tu, Quảng Ninh",
      hotline: "Hotline / Zalo: 0398.533.566",
      defaultLine: "Cân chỉnh & phục hồi kim phun Common Rail",
    },
  };

  // ================= SHARED HELPERS =================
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

  function toLocalYMD(d) {
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  function escapeHTML(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function sanitizeImageUrl(url, fallback = "./assets/parts-brake.jpg") {
    const clean = String(url || "").trim();
    if (!clean) return fallback;
    if (/^(https?:\/\/|\.\/assets\/|assets\/|data:image\/(png|jpeg|jpg|webp|gif);base64,)/i.test(clean)) {
      return clean;
    }
    return fallback;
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

  // ================= DATE FILTERING =================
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

  // ================= THEME =================
  function applyTheme(t) {
    const valid = t === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", valid);
    const btn = document.getElementById("admThemeToggle");
    if (btn) {
      const label = valid === "dark" ? "Chuyển sang giao diện Sáng" : "Chuyển sang giao diện Tối";
      btn.setAttribute("aria-label", label);
      btn.title = label;
    }
  }
  applyTheme(Store.getTheme());

  document.getElementById("admThemeToggle")?.addEventListener("click", () => {
    const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    Store.setTheme(next);
    applyTheme(next);
  });

  // ================= PIN GATE =================
  const pinGate = document.getElementById("pinGate");
  const adminWorkspace = document.getElementById("adminWorkspace");
  const pinForm = document.getElementById("pinForm");
  const pinInput = document.getElementById("pinInput");
  const pinError = document.getElementById("pinError");
  const logoutBtn = document.getElementById("admLogoutBtn");

  function unlockAdmin() {
    isUnlocked = true;
    pinGate.hidden = true;
    adminWorkspace.hidden = false;
    logoutBtn.hidden = false;
    Store.syncFromCloud({ includeTransactions: true })
      .then(() => {
        updateSyncBadge();
        renderAll();
      })
      .catch(() => {});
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

  // ================= PARENT TAB & SUBSIDIARY SUB-TAB NAVIGATION =================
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

  function switchSubTab(parentKey, subKey) {
    activeSubTab[parentKey] = subKey;
    const panel = document.getElementById(`panel-${parentKey}`);
    if (!panel) return;
    panel.querySelectorAll(".sub-tab").forEach((btn) => {
      const active = btn.dataset.subtab === subKey;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });
    panel.querySelectorAll(".sub-panel").forEach((sp) => {
      sp.classList.toggle("active", sp.id === `sub-${subKey}`);
    });
    renderActivePanel();
  }

  document.querySelector(".adm-tabs")?.addEventListener("click", (e) => {
    const btn = e.target.closest(".adm-tab");
    if (btn) switchTab(btn.dataset.tab);
  });

  document.addEventListener("click", (e) => {
    const subBtn = e.target.closest(".sub-tab[data-subtab]");
    if (subBtn) {
      const parentPanel = subBtn.closest(".adm-panel");
      if (parentPanel) {
        const parentKey = parentPanel.id.replace(/^panel-/, "");
        switchSubTab(parentKey, subBtn.dataset.subtab);
      }
      return;
    }

    const invUnitBtn = e.target.closest("[data-open-div-invoice]");
    if (invUnitBtn) {
      openBrandedInvoice(invUnitBtn.dataset.openDivInvoice);
      return;
    }

    const quickXlsxBtn = e.target.closest("[data-quick-xlsx]");
    if (quickXlsxBtn) {
      const unit = quickXlsxBtn.dataset.quickXlsx;
      if (unit === "duc-hieu") exportDhAllXlsx();
      else if (unit === "hoang-son") exportHsAllXlsx();
      else if (unit === "hoang-long") exportHlAllXlsx();
    }
  });

  // ================= SYNC BADGE & CLOUD WARNING =================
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

  // ================= IMAGE COMPRESSION (SHARED FOR HS & HL) =================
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

  // ================= TAB 1: TỔNG QUAN CÔNG TY =================
  function renderDashboard() {
    const txs = getDateFilteredTransactions();
    const parts = Store.getParts();
    const hlItems = Store.getHlItems();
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
        ? "Đã liên kết Google Sheet công ty — bấm 'Đẩy thẳng lên Google Sheet công ty' để cập nhật đủ 5 sheet cả 3 xưởng."
        : "Chọn bảng từng công ty để mở & dán nhanh (Cmd/Ctrl+V) hoặc gắn URL Apps Script ở tab Đồng bộ Cloud.";
    }

    const washTxs = txs.filter((t) => t.txType === "wash");
    const expTxs = txs.filter((t) => t.txType === "export");
    const impTxs = txs.filter((t) => t.txType === "import");

    const washRev = washTxs.reduce((s, t) => s + (t.totalAmount || 0), 0);
    const expRev = expTxs.reduce((s, t) => s + (t.totalAmount || 0), 0);
    const expQty = expTxs.reduce((s, t) => s + (t.quantity || 0), 0);
    const impCost = impTxs.reduce((s, t) => s + (t.totalAmount || 0), 0);
    const impQty = impTxs.reduce((s, t) => s + (t.quantity || 0), 0);

    const totalStock =
      parts.reduce((s, p) => s + (Number(p.stockQty) || 0), 0) +
      hlItems.reduce((s, h) => s + (Number(h.stockQty) || 0), 0) +
      care.reduce((s, c) => s + (Number(c.stockQty) || 0), 0);
    const lowCount =
      parts.filter((p) => (Number(p.stockQty) || 0) <= 2).length +
      hlItems.filter((h) => (Number(h.stockQty) || 0) <= 2).length +
      care.filter((c) => (Number(c.stockQty) || 0) <= 3).length;

    document.getElementById("kpiWashCount").textContent = washTxs.length;
    document.getElementById("kpiWashRev").textContent = `Thu dịch vụ: ${formatVND(washRev)}`;
    document.getElementById("kpiExportCount").textContent = expQty;
    document.getElementById("kpiExportRev").textContent = `Doanh thu xuất: ${formatVND(expRev)}`;
    document.getElementById("kpiImportCount").textContent = impQty;
    document.getElementById("kpiImportCost").textContent = `Chi nhập hàng: ${formatVND(impCost)}`;
    document.getElementById("kpiTotalStock").textContent = totalStock;
    document.getElementById("kpiLowStockNote").textContent = `${care.length} ĐH · ${parts.length} HS · ${hlItems.length} HL (${lowCount} sắp hết)`;

    const filteredTxs = txs.filter((t) => {
      if (txTypeFilter === "all") return true;
      if (txTypeFilter.startsWith("div:")) return t.division === txTypeFilter.slice(4);
      return t.txType === txTypeFilter;
    });
    const tbody = document.getElementById("recentTxBody");
    const typeBadges = {
      wash: `<span class="badge badge-wash">Dịch vụ</span>`,
      import: `<span class="badge badge-import">Nhập</span>`,
      export: `<span class="badge badge-export">Xuất</span>`,
    };

    tbody.innerHTML = filteredTxs.length
      ? filteredTxs
          .slice(0, 80)
          .map(
            (t) => `
          <tr>
            <td>${formatDateTime(t.createdAt)}</td>
            <td><span class="badge badge-hl">${escapeHTML(DIVISION_SHORT[t.division] || "CT")}</span> ${typeBadges[t.txType] || escapeHTML(t.txType)}</td>
            <td><strong>${escapeHTML(t.itemName)}</strong>${t.itemCode ? ` <span class="sku-pill">${escapeHTML(t.itemCode)}</span>` : ""}</td>
            <td>${t.txType === "wash" ? escapeHTML(t.carType || "-") : `x${t.quantity}`}</td>
            <td><strong>${formatVND(t.totalAmount)}</strong></td>
            <td>${escapeHTML(t.note || "-")}</td>
            <td>
              <div class="tbl-actions">
                <button type="button" class="mini-btn" data-invoice-tx="${escapeHTML(t.id)}" title="Mở hóa đơn cho giao dịch này">HĐ</button>
                <button type="button" class="mini-btn del" data-del-tx="${escapeHTML(t.id)}">Xóa</button>
              </div>
            </td>
          </tr>`
          )
          .join("")
      : `<tr><td colspan="7" class="muted">Không có giao dịch nào trong khoảng thời gian đã chọn.</td></tr>`;
  }

  document.getElementById("datePresetGroup")?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-date-preset]");
    if (!btn) return;
    applyDatePreset(btn.dataset.datePreset);
    renderAll();
  });

  ["dashDateFrom", "dashDateTo"].forEach((id) => {
    document.getElementById(id)?.addEventListener("change", () => {
      datePreset = "custom";
      dateFrom = document.getElementById("dashDateFrom").value || "";
      dateTo = document.getElementById("dashDateTo").value || "";
      document.querySelectorAll("#datePresetGroup [data-date-preset]").forEach((btn) => btn.classList.remove("active"));
      renderAll();
    });
  });

  document.getElementById("txFilterSelect")?.addEventListener("change", (e) => {
    txTypeFilter = e.target.value;
    renderDashboard();
  });

  document.getElementById("openCompanyInvoiceBtn")?.addEventListener("click", () => {
    openBrandedInvoice("company");
  });

  // ================= TAB 2: AUTO ĐỨC HIẾU =================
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
      if (prev && prev.val === val) prev.labels.push(car.label);
      else groups.push({ val, labels: [car.label] });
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

  function renderDucHieuPanel() {
    // 1. Wash & Services sub-panel
    document.querySelectorAll("#quickWashGrid [data-car-wash]").forEach((btn) => {
      const key = btn.dataset.carWash;
      const priceSpan = btn.querySelector("span");
      if (priceSpan && CAR_TYPES[key]) priceSpan.textContent = formatVND(getWashPriceForCar(key));
    });

    const dhWashTxs = getDateFilteredTransactions().filter((t) => t.txType === "wash" && t.division === "duc-hieu");
    const breakdownEl = document.getElementById("washBreakdownList");
    if (breakdownEl) {
      breakdownEl.innerHTML = Object.entries(CAR_TYPES)
        .map(([key, info]) => {
          const matched = dhWashTxs.filter((t) => t.carType.toLowerCase() === info.label.toLowerCase() && t.itemId === `wash_${key}`);
          const sum = matched.reduce((s, t) => s + (t.totalAmount || 0), 0);
          return `
          <div class="breakdown-row">
            <div><strong>${escapeHTML(info.label)}</strong> <span class="muted">(${formatVND(getWashPriceForCar(key))}/xe)</span></div>
            <div><strong>${matched.length} xe</strong> · ${formatVND(sum)}</div>
          </div>`;
        })
        .join("");
    }

    const washBody = document.getElementById("washHistoryBody");
    if (washBody) {
      washBody.innerHTML = dhWashTxs.length
        ? dhWashTxs
            .slice(0, 50)
            .map(
              (t) => `
          <tr>
            <td>${formatDateTime(t.createdAt)}</td>
            <td><strong>${escapeHTML(t.itemName)}</strong> (${escapeHTML(t.carType || "-")})</td>
            <td><strong>${formatVND(t.totalAmount)}</strong></td>
            <td>${escapeHTML(t.note || "-")}</td>
            <td>
              <div class="tbl-actions">
                <button type="button" class="mini-btn" data-invoice-tx="${escapeHTML(t.id)}" title="Xuất hóa đơn">HĐ</button>
                <button type="button" class="mini-btn del" data-del-tx="${escapeHTML(t.id)}">Xóa</button>
              </div>
            </td>
          </tr>`
            )
            .join("")
        : `<tr><td colspan="5" class="muted">Chưa ghi nhận lượt rửa xe / dịch vụ Đức Hiếu nào trong kỳ này.</td></tr>`;
    }

    // 2. Services table
    const svcs = Store.getServices();
    const svcBody = document.getElementById("adminServicesBody");
    if (svcBody) {
      svcBody.innerHTML = svcs
        .map(
          (s) => `
        <tr>
          <td><strong>${escapeHTML(s.name)}</strong><div class="muted small-txt">${escapeHTML(s.categoryLabel)}</div></td>
          <td>${formatVND(s.prices?.sedan)} / ${formatVND(s.prices?.suv)}</td>
          <td>${formatVND(s.prices?.mpv)} / ${formatVND(s.prices?.pickup)}</td>
          <td>${escapeHTML(s.time || "-")}</td>
          <td>
            <div class="tbl-actions">
              <button type="button" class="mini-btn" data-edit-svc="${escapeHTML(s.id)}">Sửa giá</button>
              <button type="button" class="mini-btn del" data-del-svc="${escapeHTML(s.id)}">Xóa</button>
            </div>
          </td>
        </tr>`
        )
        .join("");
    }

    // 3. Care products list & Import/Export selectors (strictly AUTO Đức Hiếu)
    const care = Store.getCareProducts();
    const careBody = document.getElementById("adminCareBody");
    if (careBody) {
      careBody.innerHTML = care.length
        ? care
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
            .join("")
        : `<tr><td colspan="6" class="muted">Chưa có sản phẩm chăm sóc xe nào.</td></tr>`;
    }

    const careOpts = care.length
      ? care
          .map(
            (c) =>
              `<option value="${escapeHTML(c.id)}" data-price="${Number(c.price) || 0}">${escapeHTML(c.name)} (Tồn: ${c.stockQty ?? 0})</option>`
          )
          .join("")
      : `<option value="">(Chưa có đồ chăm sóc xe — thêm ở mục Up hàng Đồ chăm sóc)</option>`;

    const dhImpSel = document.getElementById("dhImpItemSelect");
    const dhExpSel = document.getElementById("dhExpItemSelect");
    if (dhImpSel) {
      const prev = dhImpSel.value;
      dhImpSel.innerHTML = careOpts;
      if (prev && care.some((x) => x.id === prev)) dhImpSel.value = prev;
    }
    if (dhExpSel) {
      const prev = dhExpSel.value;
      dhExpSel.innerHTML = careOpts;
      if (prev && care.some((x) => x.id === prev)) dhExpSel.value = prev;
      const opt = dhExpSel.selectedOptions?.[0];
      if (opt) document.getElementById("dhExpUnitPrice").value = opt.dataset.price || 0;
    }

    const dhCareTxs = getDateFilteredTransactions().filter(
      (t) => t.division === "duc-hieu" && (t.txType === "import" || t.txType === "export")
    );
    const dhCareTxBody = document.getElementById("dhCareTxBody");
    if (dhCareTxBody) {
      dhCareTxBody.innerHTML = dhCareTxs.length
        ? dhCareTxs
            .slice(0, 50)
            .map(
              (t) => `
          <tr>
            <td>${formatDateTime(t.createdAt)}</td>
            <td>${t.txType === "import" ? `<span class="badge badge-import">Nhập ĐH</span>` : `<span class="badge badge-export">Bán ĐH</span>`}</td>
            <td><strong>${escapeHTML(t.itemName)}</strong></td>
            <td><strong>x${t.quantity}</strong></td>
            <td><strong>${formatVND(t.totalAmount)}</strong></td>
            <td>${escapeHTML(t.note || "—")}</td>
            <td>
              <div class="tbl-actions">
                <button type="button" class="mini-btn" data-invoice-tx="${escapeHTML(t.id)}">HĐ</button>
                <button type="button" class="mini-btn del" data-del-tx="${escapeHTML(t.id)}">Xóa</button>
              </div>
            </td>
          </tr>`
            )
            .join("")
        : `<tr><td colspan="7" class="muted">Chưa có phiếu nhập / xuất đồ chăm sóc xe nào trong kỳ này.</td></tr>`;
    }

    // 4. Đức Hiếu Export KPIs
    const dhWashRev = dhWashTxs.reduce((s, t) => s + (t.totalAmount || 0), 0);
    const dhCareExpTxs = dhCareTxs.filter((t) => t.txType === "export");
    const dhCareExpQty = dhCareExpTxs.reduce((s, t) => s + (t.quantity || 0), 0);
    const dhCareExpRev = dhCareExpTxs.reduce((s, t) => s + (t.totalAmount || 0), 0);
    const dhCareStock = care.reduce((s, c) => s + (Number(c.stockQty) || 0), 0);

    document.getElementById("kpiDhWashCount").textContent = dhWashTxs.length;
    document.getElementById("kpiDhWashRev").textContent = `Doanh thu DV: ${formatVND(dhWashRev)}`;
    document.getElementById("kpiDhCareExpQty").textContent = dhCareExpQty;
    document.getElementById("kpiDhCareExpRev").textContent = `Doanh thu bán: ${formatVND(dhCareExpRev)}`;
    document.getElementById("kpiDhCareStock").textContent = dhCareStock;
    document.getElementById("kpiDhCareStockNote").textContent = `${care.length} mã sản phẩm chăm sóc`;
  }

  document.getElementById("quickWashGrid")?.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-car-wash]");
    if (!btn || btn.disabled) return;
    const key = btn.dataset.carWash;
    const car = CAR_TYPES[key];
    if (!car) return;
    const price = getWashPriceForCar(key);
    const plate = document.getElementById("washPlateInput").value.trim();

    await withBusy(btn, null, async () => {
      const res = await Store.recordTransaction({
        txType: "wash",
        division: "duc-hieu",
        itemId: `wash_${key}`,
        itemName: "Rửa xe tiêu chuẩn",
        carType: car.label,
        quantity: 1,
        unitPrice: price,
        note: plate || "Khách rửa tại xưởng Đức Hiếu",
      });
      document.getElementById("washPlateInput").value = "";
      renderAll();
      notifySyncOutcome(`Đã cộng +1 xe ${car.label} (${formatVND(price)})`, res);
    });
  });

  document.getElementById("customServiceLogForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const submitBtn = e.target.querySelector('button[type="submit"]');
    const name = document.getElementById("logSvcName").value.trim();
    const carType = document.getElementById("logSvcCarType").value;
    const amount = parseInt(document.getElementById("logSvcAmount").value, 10) || 0;
    const note = document.getElementById("logSvcNote").value.trim();

    await withBusy(submitBtn, "Đang lưu...", async () => {
      const res = await Store.recordTransaction({
        txType: "wash",
        division: "duc-hieu",
        itemName: name,
        carType,
        quantity: 1,
        unitPrice: amount,
        note: note || "Dịch vụ tại xưởng AUTO Đức Hiếu",
      });
      e.target.reset();
      renderAll();
      notifySyncOutcome(`Đã ghi nhận ${name} (${formatVND(amount)})`, res);
    });
  });

  document.getElementById("clearWashTxBtn")?.addEventListener("click", async () => {
    if (!confirm("Bạn có chắc muốn xóa toàn bộ lịch sử xe đã rửa & dịch vụ?")) return;
    const res = await Store.clearTransactions("wash");
    renderAll();
    notifySyncOutcome("Đã xóa lịch sử xe rửa & dịch vụ", res);
  });

  function resetSvcForm() {
    document.getElementById("serviceForm")?.reset();
    document.getElementById("editSvcId").value = "";
    document.getElementById("svcFormHeading").textContent = "Thêm hoặc Cập nhật Dịch vụ & Bảng giá (AUTO Đức Hiếu)";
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
      .map((s) => s.trim())
      .filter(Boolean);

    const svc = {
      id: editId || `svc_${Date.now()}`,
      name: document.getElementById("svcName").value.trim(),
      categoryLabel: document.getElementById("svcCatLabel").value.trim(),
      time: document.getElementById("svcTime").value.trim() || "Theo tình trạng xe",
      shortDesc: document.getElementById("svcDesc").value.trim(),
      prices,
      items: items.length ? items : ["Thực hiện trực tiếp tại xưởng AUTO Đức Hiếu"],
      tiers: buildServiceTiers(prices, existing?.tiers),
      sortOrder: existing?.sortOrder || Store.getServices().length + 1,
    };

    await withBusy(submitBtn, "Đang lưu...", async () => {
      const res = await Store.upsertService(svc);
      resetSvcForm();
      renderAll();
      notifySyncOutcome("Đã lưu bảng giá dịch vụ lên Web Khách", res);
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
      document.getElementById("submitSvcBtn").textContent = "Cập nhật giá dịch vụ";
      document.getElementById("cancelSvcEditBtn").hidden = false;
      document.getElementById("serviceForm")?.scrollIntoView({ behavior: "smooth", block: "center" });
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

  function resetCareForm() {
    document.getElementById("careProductForm")?.reset();
    document.getElementById("editCareId").value = "";
    document.getElementById("careFormHeading").textContent = "Up hàng / Thêm sản phẩm chăm sóc xe (AUTO Đức Hiếu)";
    document.getElementById("submitCareBtn").textContent = "Thêm đồ chăm sóc xe";
    document.getElementById("cancelCareEditBtn").hidden = true;
  }

  document.getElementById("cancelCareEditBtn")?.addEventListener("click", resetCareForm);

  document.getElementById("careProductForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const submitBtn = document.getElementById("submitCareBtn");
    const editId = document.getElementById("editCareId").value;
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
      notifySyncOutcome(editId ? "Đã cập nhật đồ chăm sóc xe Đức Hiếu" : "Đã thêm đồ chăm sóc xe Đức Hiếu", res);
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
    if (delBtn) {
      if (!confirm("Xóa sản phẩm chăm sóc xe này?")) return;
      const res = await Store.deleteCareProduct(delBtn.dataset.delCare);
      if (document.getElementById("editCareId").value === delBtn.dataset.delCare) resetCareForm();
      renderAll();
      notifySyncOutcome("Đã xóa sản phẩm", res);
    }
  });

  document.getElementById("dhExpItemSelect")?.addEventListener("change", (e) => {
    const opt = e.target.selectedOptions?.[0];
    if (opt) document.getElementById("dhExpUnitPrice").value = opt.dataset.price || 0;
  });

  document.getElementById("dhImportForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const submitBtn = e.target.querySelector('button[type="submit"]');
    const c = Store.getCareProducts().find((x) => x.id === document.getElementById("dhImpItemSelect").value);
    if (!c) return;
    const quantity = Math.max(1, parseInt(document.getElementById("dhImpQty").value, 10) || 1);
    const unitPrice = Math.max(0, parseInt(document.getElementById("dhImpUnitPrice").value, 10) || 0);
    const note = document.getElementById("dhImpNote").value.trim();

    await withBusy(submitBtn, "Đang nhập...", async () => {
      const res = await Store.recordTransaction({
        txType: "import",
        division: "duc-hieu",
        itemId: c.id,
        itemName: c.name,
        quantity,
        unitPrice,
        note: note || "Nhập đồ chăm sóc AUTO Đức Hiếu",
      });
      document.getElementById("dhImpNote").value = "";
      renderAll();
      notifySyncOutcome(`Đã nhập +${quantity} ${c.name} (AUTO Đức Hiếu)`, res);
    });
  });

  document.getElementById("dhExportForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const submitBtn = e.target.querySelector('button[type="submit"]');
    const c = Store.getCareProducts().find((x) => x.id === document.getElementById("dhExpItemSelect").value);
    if (!c) return;
    const quantity = Math.max(1, parseInt(document.getElementById("dhExpQty").value, 10) || 1);
    const unitPrice = Math.max(0, parseInt(document.getElementById("dhExpUnitPrice").value, 10) || 0);
    const note = document.getElementById("dhExpNote").value.trim();

    if (quantity > (Number(c.stockQty) || 0)) {
      if (!confirm(`"${c.name}" chỉ còn tồn ${c.stockQty ?? 0}. Vẫn xuất ${quantity} và đưa tồn về 0?`)) return;
    }

    await withBusy(submitBtn, "Đang xuất...", async () => {
      const res = await Store.recordTransaction({
        txType: "export",
        division: "duc-hieu",
        itemId: c.id,
        itemName: c.name,
        quantity,
        unitPrice,
        note: note || "Bán đồ chăm sóc tại AUTO Đức Hiếu",
      });
      document.getElementById("dhExpNote").value = "";
      renderAll();
      notifySyncOutcome(`Đã xuất -${quantity} ${c.name} (AUTO Đức Hiếu)`, res);
    });
  });

  // ================= TAB 3: PHỤ TÙNG Ô TÔ HOÀNG SƠN =================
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
          hintEl.textContent = `Đã lưu "${file.name}" (${kb}KB) lên Supabase Storage.`;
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
    document.getElementById("partForm")?.reset();
    document.getElementById("editPartId").value = "";
    uploadedPartImg = "./assets/parts-brake.jpg";
    document.getElementById("partPreviewImg").src = uploadedPartImg;
    document.getElementById("partFormHeading").textContent = "Up hàng mới lên Kho Phụ Tùng Hoàng Sơn";
    document.getElementById("submitPartBtn").textContent = "Đăng phụ tùng lên Web Khách";
    document.getElementById("cancelPartEditBtn").hidden = true;
    document.getElementById("partUploadHint").textContent = "Ảnh chọn từ máy sẽ tự nén nhẹ và lưu lên Supabase Storage khi đăng nhập Cloud.";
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
        notifySyncOutcome(editId ? "Đã cập nhật phụ tùng Hoàng Sơn" : "Đã đăng phụ tùng lên Web Khách", res);
      } catch (err) {
        showToast(`Lỗi lưu phụ tùng: ${err.message}`);
      }
    });
  });

  function renderHoangSonPanel() {
    const parts = Store.getParts();
    const q = partSearchFilter.trim().toLowerCase();
    const filtered = parts.filter(
      (p) => !q || p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q) || (p.compat || "").toLowerCase().includes(q)
    );
    const tbody = document.getElementById("adminPartsBody");
    if (tbody) {
      tbody.innerHTML = filtered.length
        ? filtered
            .map(
              (p) => `
          <tr>
            <td><img src="${escapeHTML(sanitizeImageUrl(p.image, "./assets/parts-brake.jpg"))}" alt="" class="tbl-thumb" onerror="this.src='./assets/parts-brake.jpg'" /></td>
            <td><span class="sku-pill">${escapeHTML(p.code)}</span></td>
            <td><strong>${escapeHTML(p.name)}</strong><div class="muted small-txt">${escapeHTML(p.compat || "")}</div></td>
            <td><strong>${p.price > 0 ? formatVND(p.price) : "Liên hệ"}</strong></td>
            <td><strong>${p.stockQty ?? 0}</strong> <span class="muted small-txt">(${escapeHTML(p.status)})</span></td>
            <td>
              <div class="tbl-actions">
                <button type="button" class="mini-btn" data-quick-imp="${escapeHTML(p.id)}" title="Nhập thêm +1">+1</button>
                <button type="button" class="mini-btn" data-quick-exp="${escapeHTML(p.id)}" title="Xuất bán -1">-1</button>
                <button type="button" class="mini-btn" data-edit-part="${escapeHTML(p.id)}">Sửa</button>
                <button type="button" class="mini-btn del" data-del-part="${escapeHTML(p.id)}">Xóa</button>
              </div>
            </td>
          </tr>`
            )
            .join("")
        : `<tr><td colspan="6" class="muted">Không có phụ tùng Hoàng Sơn nào khớp bộ lọc.</td></tr>`;
    }

    // Populate HS Import / Export selectors
    const hsOpts = parts.length
      ? parts
          .map(
            (p) =>
              `<option value="${escapeHTML(p.id)}" data-price="${Number(p.price) || 0}">[${escapeHTML(p.code)}] ${escapeHTML(p.name)} (Tồn: ${p.stockQty ?? 0})</option>`
          )
          .join("")
      : `<option value="">(Kho Hoàng Sơn chưa có phụ tùng)</option>`;
    const impSel = document.getElementById("hsImpItemSelect");
    const expSel = document.getElementById("hsExpItemSelect");
    if (impSel) {
      const prev = impSel.value;
      impSel.innerHTML = hsOpts;
      if (prev && parts.some((x) => x.id === prev)) impSel.value = prev;
    }
    if (expSel) {
      const prev = expSel.value;
      expSel.innerHTML = hsOpts;
      if (prev && parts.some((x) => x.id === prev)) expSel.value = prev;
      const opt = expSel.selectedOptions?.[0];
      if (opt) document.getElementById("hsExpUnitPrice").value = opt.dataset.price || 0;
    }

    const hsTxs = getDateFilteredTransactions().filter(
      (t) => t.division === "hoang-son" && (t.txType === "import" || t.txType === "export")
    );
    const txBody = document.getElementById("hsTxHistoryBody");
    if (txBody) {
      txBody.innerHTML = hsTxs.length
        ? hsTxs
            .slice(0, 60)
            .map(
              (t) => `
          <tr>
            <td>${formatDateTime(t.createdAt)}</td>
            <td>${t.txType === "import" ? `<span class="badge badge-import">Nhập HS</span>` : `<span class="badge badge-export">Xuất HS</span>`}</td>
            <td>${t.itemCode ? `<span class="sku-pill">${escapeHTML(t.itemCode)}</span> ` : ""}<strong>${escapeHTML(t.itemName)}</strong></td>
            <td><strong>x${t.quantity}</strong></td>
            <td><strong>${formatVND(t.totalAmount)}</strong></td>
            <td>${escapeHTML(t.note || "—")}</td>
            <td>
              <div class="tbl-actions">
                <button type="button" class="mini-btn" data-invoice-tx="${escapeHTML(t.id)}">Hóa đơn</button>
                <button type="button" class="mini-btn del" data-del-tx="${escapeHTML(t.id)}">Xóa</button>
              </div>
            </td>
          </tr>`
            )
            .join("")
        : `<tr><td colspan="7" class="muted">Chưa có phiếu nhập / xuất kho Phụ tùng Hoàng Sơn trong kỳ này.</td></tr>`;
    }

    // HS Export KPIs
    const hsStock = parts.reduce((s, p) => s + (Number(p.stockQty) || 0), 0);
    const hsLow = parts.filter((p) => (Number(p.stockQty) || 0) <= 2).length;
    const hsImp = hsTxs.filter((t) => t.txType === "import");
    const hsExp = hsTxs.filter((t) => t.txType === "export");
    document.getElementById("kpiHsStock").textContent = hsStock;
    document.getElementById("kpiHsStockNote").textContent = `${parts.length} mã phụ tùng (${hsLow} sắp hết)`;
    document.getElementById("kpiHsImpQty").textContent = hsImp.reduce((s, t) => s + (t.quantity || 0), 0);
    document.getElementById("kpiHsImpCost").textContent = `Tổng chi nhập: ${formatVND(hsImp.reduce((s, t) => s + (t.totalAmount || 0), 0))}`;
    document.getElementById("kpiHsExpQty").textContent = hsExp.reduce((s, t) => s + (t.quantity || 0), 0);
    document.getElementById("kpiHsExpRev").textContent = `Doanh thu bán: ${formatVND(hsExp.reduce((s, t) => s + (t.totalAmount || 0), 0))}`;
  }

  document.getElementById("adminPartSearch")?.addEventListener("input", (e) => {
    partSearchFilter = e.target.value;
    renderHoangSonPanel();
  });

  document.getElementById("hsExpItemSelect")?.addEventListener("change", (e) => {
    const opt = e.target.selectedOptions?.[0];
    if (opt) document.getElementById("hsExpUnitPrice").value = opt.dataset.price || 0;
  });

  document.getElementById("hsImportForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const submitBtn = e.target.querySelector('button[type="submit"]');
    const p = Store.getParts().find((x) => x.id === document.getElementById("hsImpItemSelect").value);
    if (!p) return;
    const quantity = Math.max(1, parseInt(document.getElementById("hsImpQty").value, 10) || 1);
    const unitPrice = Math.max(0, parseInt(document.getElementById("hsImpUnitPrice").value, 10) || 0);
    const note = document.getElementById("hsImpNote").value.trim();

    await withBusy(submitBtn, "Đang nhập...", async () => {
      const res = await Store.recordTransaction({
        txType: "import",
        division: "hoang-son",
        itemId: p.id,
        itemCode: p.code,
        itemName: p.name,
        quantity,
        unitPrice,
        note: note || "Nhập kho Phụ tùng Hoàng Sơn",
      });
      document.getElementById("hsImpNote").value = "";
      renderAll();
      notifySyncOutcome(`Đã nhập +${quantity} ${p.name} (Hoàng Sơn)`, res);
    });
  });

  document.getElementById("hsExportForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const submitBtn = e.target.querySelector('button[type="submit"]');
    const p = Store.getParts().find((x) => x.id === document.getElementById("hsExpItemSelect").value);
    if (!p) return;
    const quantity = Math.max(1, parseInt(document.getElementById("hsExpQty").value, 10) || 1);
    const unitPrice = Math.max(0, parseInt(document.getElementById("hsExpUnitPrice").value, 10) || 0);
    const note = document.getElementById("hsExpNote").value.trim();

    if (quantity > (Number(p.stockQty) || 0)) {
      if (!confirm(`Kho Hoàng Sơn chỉ còn tồn ${p.stockQty ?? 0} cho "${p.name}". Vẫn xuất ${quantity} và đưa tồn về 0?`)) return;
    }

    await withBusy(submitBtn, "Đang xuất...", async () => {
      const res = await Store.recordTransaction({
        txType: "export",
        division: "hoang-son",
        itemId: p.id,
        itemCode: p.code,
        itemName: p.name,
        quantity,
        unitPrice,
        note: note || "Xuất bán Phụ tùng Hoàng Sơn",
      });
      document.getElementById("hsExpNote").value = "";
      renderAll();
      notifySyncOutcome(`Đã xuất -${quantity} ${p.name} (Hoàng Sơn)`, res);
    });
  });

  document.getElementById("adminPartsBody")?.addEventListener("click", async (e) => {
    const qImp = e.target.closest("[data-quick-imp]");
    if (qImp) {
      const p = Store.getParts().find((x) => x.id === qImp.dataset.quickImp);
      if (!p) return;
      await withBusy(qImp, "...", async () => {
        const res = await Store.recordTransaction({
          txType: "import",
          division: "hoang-son",
          itemId: p.id,
          itemCode: p.code,
          itemName: p.name,
          quantity: 1,
          unitPrice: p.price || 0,
          note: "Nhập nhanh +1 kho Hoàng Sơn",
        });
        renderAll();
        notifySyncOutcome(`Đã nhập nhanh +1 ${p.code}`, res);
      });
      return;
    }

    const qExp = e.target.closest("[data-quick-exp]");
    if (qExp) {
      const p = Store.getParts().find((x) => x.id === qExp.dataset.quickExp);
      if (!p) return;
      if ((Number(p.stockQty) || 0) <= 0 && !confirm(`"${p.name}" đã hết tồn kho (0). Vẫn ghi nhận xuất nhanh 1?`)) return;
      await withBusy(qExp, "...", async () => {
        const res = await Store.recordTransaction({
          txType: "export",
          division: "hoang-son",
          itemId: p.id,
          itemCode: p.code,
          itemName: p.name,
          quantity: 1,
          unitPrice: p.price || 0,
          note: "Xuất nhanh -1 kho Hoàng Sơn",
        });
        renderAll();
        notifySyncOutcome(`Đã xuất nhanh -1 ${p.code}`, res);
      });
      return;
    }

    const editBtn = e.target.closest("[data-edit-part]");
    if (editBtn) {
      const p = Store.getParts().find((x) => x.id === editBtn.dataset.editPart);
      if (!p) return;
      document.getElementById("editPartId").value = p.id;
      document.getElementById("partName").value = p.name;
      document.getElementById("partCode").value = p.code;
      document.getElementById("partPrice").value = p.price ?? 0;
      document.getElementById("partStockQty").value = p.stockQty ?? 0;
      document.getElementById("partCategory").value = p.category || "dong-co";
      document.getElementById("partStatus").value = p.status || "Sẵn hàng";
      document.getElementById("partCompat").value = p.compat || "";
      uploadedPartImg = sanitizeImageUrl(p.image, "./assets/parts-brake.jpg");
      document.getElementById("partPreviewImg").src = uploadedPartImg;
      document.getElementById("partImageUrl").value = uploadedPartImg.startsWith("http") ? uploadedPartImg : "";
      document.getElementById("partFormHeading").textContent = `Đang sửa phụ tùng: ${p.code}`;
      document.getElementById("submitPartBtn").textContent = "Lưu thay đổi phụ tùng";
      document.getElementById("cancelPartEditBtn").hidden = false;
      document.getElementById("partForm")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }

    const delBtn = e.target.closest("[data-del-part]");
    if (delBtn) {
      if (!confirm("Xóa phụ tùng này khỏi Web Khách & Kho Hoàng Sơn?")) return;
      const res = await Store.deletePart(delBtn.dataset.delPart);
      if (document.getElementById("editPartId").value === delBtn.dataset.delPart) resetPartForm();
      renderAll();
      notifySyncOutcome("Đã xóa phụ tùng", res);
    }
  });

  document.getElementById("resetPartsBtn")?.addEventListener("click", async () => {
    if (!confirm("Khôi phục lại 6 phụ tùng mẫu ban đầu của Hoàng Sơn?")) return;
    const res = await Store.resetParts();
    renderAll();
    notifySyncOutcome("Đã khôi phục kho mẫu Hoàng Sơn", res);
  });

  // ================= TAB 4: BƠM KIM HOÀNG LONG =================
  document.getElementById("hlFileInput")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const hintEl = document.getElementById("hlUploadHint");
    hintEl.textContent = "Đang nén ảnh...";
    try {
      const { blob, dataUrl } = await compressImageToBlob(file);
      const kb = Math.max(1, Math.round((blob?.size || dataUrl.length) / 1024));
      if (blob && Store.getCloudConfig().enabled && Store.getCloudSession()) {
        hintEl.textContent = `Đang tải ảnh (${kb}KB) lên Supabase Storage...`;
        const up = await Store.uploadPartImage(blob, `hl-${file.name}`);
        if (up.uploaded && up.publicUrl) {
          uploadedHlImg = up.publicUrl;
          document.getElementById("hlPreviewImg").src = up.publicUrl;
          document.getElementById("hlImageUrl").value = up.publicUrl;
          hintEl.textContent = `Đã lưu "${file.name}" (${kb}KB) lên Supabase Storage.`;
          return;
        }
      }
      uploadedHlImg = dataUrl;
      document.getElementById("hlPreviewImg").src = dataUrl;
      document.getElementById("hlImageUrl").value = "";
      hintEl.textContent = `Đã nén "${file.name}" (${kb}KB · lưu cục bộ; đăng nhập Cloud để lưu Storage).`;
    } catch {
      hintEl.textContent = "Không đọc được file ảnh này.";
    }
  });

  document.getElementById("hlImageUrl")?.addEventListener("input", (e) => {
    const v = e.target.value.trim();
    if (v) {
      const safe = sanitizeImageUrl(v, "");
      if (safe) {
        uploadedHlImg = safe;
        document.getElementById("hlPreviewImg").src = safe;
      }
    }
  });

  function resetHlItemForm() {
    document.getElementById("hlItemForm")?.reset();
    document.getElementById("editHlId").value = "";
    uploadedHlImg = "./assets/diesel-injector.jpg";
    document.getElementById("hlPreviewImg").src = uploadedHlImg;
    document.getElementById("hlItemFormHeading").textContent = "Up hàng / Thêm linh kiện vào Kho Bơm Kim Hoàng Long";
    document.getElementById("submitHlItemBtn").textContent = "Lưu vào Kho Bơm Kim Hoàng Long";
    document.getElementById("cancelHlEditBtn").hidden = true;
    document.getElementById("hlUploadHint").textContent = "Ảnh chọn từ máy sẽ tự nén nhẹ và lưu lên Supabase Storage khi đăng nhập Cloud.";
  }

  document.getElementById("cancelHlEditBtn")?.addEventListener("click", resetHlItemForm);

  document.getElementById("hlItemForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const submitBtn = document.getElementById("submitHlItemBtn");
    const editId = document.getElementById("editHlId").value;
    const item = {
      id: editId || `hl_${Date.now()}`,
      name: document.getElementById("hlName").value.trim(),
      code: document.getElementById("hlCode").value.trim().toUpperCase(),
      price: parseInt(document.getElementById("hlPrice").value, 10) || 0,
      stockQty: parseInt(document.getElementById("hlStockQty").value, 10) || 0,
      category: document.getElementById("hlCategory").value,
      status: document.getElementById("hlStatus").value,
      compat: document.getElementById("hlCompat").value.trim(),
      image: sanitizeImageUrl(uploadedHlImg, "./assets/diesel-injector.jpg"),
    };

    await withBusy(submitBtn, "Đang lưu...", async () => {
      try {
        const res = await Store.upsertHlItem(item);
        resetHlItemForm();
        renderAll();
        notifySyncOutcome(editId ? "Đã cập nhật linh kiện Bơm kim Hoàng Long" : "Đã thêm vào Kho Bơm Kim Hoàng Long", res);
      } catch (err) {
        showToast(`Lỗi lưu linh kiện: ${err.message}`);
      }
    });
  });

  function renderHoangLongPanel() {
    const items = Store.getHlItems();
    const hlTxs = getDateFilteredTransactions().filter((t) => t.division === "hoang-long");
    const impTxs = hlTxs.filter((t) => t.txType === "import");
    const expAndSvcTxs = hlTxs.filter((t) => t.txType === "export" || t.txType === "wash");

    const totalStock = items.reduce((s, p) => s + (Number(p.stockQty) || 0), 0);
    const lowStock = items.filter((p) => (Number(p.stockQty) || 0) <= 2).length;
    document.getElementById("kpiHlStock").textContent = totalStock;
    document.getElementById("kpiHlStockNote").textContent = `${items.length} mã linh kiện (${lowStock} sắp hết)`;
    document.getElementById("kpiHlImportQty").textContent = impTxs.reduce((s, t) => s + (Number(t.quantity) || 0), 0);
    document.getElementById("kpiHlImportCost").textContent = `Tổng chi nhập: ${formatVND(impTxs.reduce((s, t) => s + (Number(t.totalAmount) || 0), 0))}`;
    document.getElementById("kpiHlExportQty").textContent = expAndSvcTxs.reduce((s, t) => s + (Number(t.quantity) || 0), 0);
    document.getElementById("kpiHlExportRev").textContent = `Doanh thu HL: ${formatVND(expAndSvcTxs.reduce((s, t) => s + (Number(t.totalAmount) || 0), 0))}`;

    const optsHtml = items.length
      ? items
          .map(
            (p) =>
              `<option value="${escapeHTML(p.id)}" data-price="${Number(p.price) || 0}">[${escapeHTML(p.code)}] ${escapeHTML(p.name)} (Tồn: ${p.stockQty ?? 0})</option>`
          )
          .join("")
      : `<option value="">(Chưa có mã linh kiện Hoàng Long)</option>`;

    const impSel = document.getElementById("hlImpItemSelect");
    const expSel = document.getElementById("hlExpItemSelect");
    if (impSel) {
      const prev = impSel.value;
      impSel.innerHTML = optsHtml;
      if (prev && items.some((x) => x.id === prev)) impSel.value = prev;
    }
    if (expSel) {
      const prev = expSel.value;
      expSel.innerHTML = optsHtml;
      if (prev && items.some((x) => x.id === prev)) expSel.value = prev;
      const opt = expSel.selectedOptions?.[0];
      if (opt) document.getElementById("hlExpUnitPrice").value = opt.dataset.price || 0;
    }

    const q = hlSearchFilter.trim().toLowerCase();
    const filtered = items.filter(
      (p) => !q || p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q) || (p.compat || "").toLowerCase().includes(q)
    );
    const itemsBody = document.getElementById("adminHlItemsBody");
    if (itemsBody) {
      itemsBody.innerHTML = filtered.length
        ? filtered
            .map(
              (p) => `
          <tr>
            <td><img src="${escapeHTML(sanitizeImageUrl(p.image, "./assets/diesel-injector.jpg"))}" alt="" class="tbl-thumb" onerror="this.src='./assets/diesel-injector.jpg'" /></td>
            <td><span class="sku-pill">${escapeHTML(p.code)}</span></td>
            <td><strong>${escapeHTML(p.name)}</strong><div class="muted small-txt">${escapeHTML(p.compat || HL_CAT_NAMES[p.category] || "")}</div></td>
            <td><strong>${p.price > 0 ? formatVND(p.price) : "Liên hệ"}</strong></td>
            <td><strong>${p.stockQty ?? 0}</strong> <span class="muted small-txt">(${escapeHTML(p.status)})</span></td>
            <td>
              <div class="tbl-actions">
                <button type="button" class="mini-btn" data-quick-hl-imp="${escapeHTML(p.id)}" title="Nhập thêm +1">+1</button>
                <button type="button" class="mini-btn" data-quick-hl-exp="${escapeHTML(p.id)}" title="Xuất bán -1">-1</button>
                <button type="button" class="mini-btn" data-edit-hl="${escapeHTML(p.id)}">Sửa</button>
                <button type="button" class="mini-btn del" data-del-hl="${escapeHTML(p.id)}">Xóa</button>
              </div>
            </td>
          </tr>`
            )
            .join("")
        : `<tr><td colspan="6" class="muted">Không có linh kiện bơm kim nào khớp bộ lọc.</td></tr>`;
    }

    const txBody = document.getElementById("hlTxHistoryBody");
    if (txBody) {
      txBody.innerHTML = hlTxs.length
        ? hlTxs
            .slice(0, 60)
            .map(
              (t) => `
          <tr>
            <td>${formatDateTime(t.createdAt)}</td>
            <td>${
              t.txType === "import"
                ? `<span class="badge badge-import">Nhập HL</span>`
                : t.txType === "export"
                  ? `<span class="badge badge-export">Xuất HL</span>`
                  : `<span class="badge badge-wash">Công HL</span>`
            }</td>
            <td>${t.itemCode ? `<span class="sku-pill">${escapeHTML(t.itemCode)}</span> ` : ""}<strong>${escapeHTML(t.itemName)}</strong></td>
            <td>${t.txType === "wash" ? escapeHTML(t.carType || "1 lượt") : `<strong>x${t.quantity}</strong>`}</td>
            <td><strong>${formatVND(t.totalAmount)}</strong></td>
            <td>${escapeHTML(t.note || "—")}</td>
            <td>
              <div class="tbl-actions">
                <button type="button" class="mini-btn" data-invoice-tx="${escapeHTML(t.id)}">Hóa đơn</button>
                <button type="button" class="mini-btn del" data-del-tx="${escapeHTML(t.id)}">Xóa</button>
              </div>
            </td>
          </tr>`
            )
            .join("")
        : `<tr><td colspan="7" class="muted">Chưa có phiếu nhập / xuất hoặc công sửa chữa Bơm Kim Hoàng Long trong kỳ này.</td></tr>`;
    }
  }

  document.getElementById("adminHlSearch")?.addEventListener("input", (e) => {
    hlSearchFilter = e.target.value;
    renderHoangLongPanel();
  });

  document.getElementById("hlExpItemSelect")?.addEventListener("change", (e) => {
    const opt = e.target.selectedOptions?.[0];
    if (opt) document.getElementById("hlExpUnitPrice").value = opt.dataset.price || 0;
  });

  document.getElementById("hlImportForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const submitBtn = e.target.querySelector('button[type="submit"]');
    const item = Store.getHlItems().find((x) => x.id === document.getElementById("hlImpItemSelect").value);
    if (!item) return;
    const quantity = Math.max(1, parseInt(document.getElementById("hlImpQty").value, 10) || 1);
    const unitPrice = Math.max(0, parseInt(document.getElementById("hlImpUnitPrice").value, 10) || 0);
    const note = document.getElementById("hlImpNote").value.trim();

    await withBusy(submitBtn, "Đang nhập...", async () => {
      const res = await Store.recordTransaction({
        txType: "import",
        division: "hoang-long",
        itemId: item.id,
        itemCode: item.code,
        itemName: item.name,
        quantity,
        unitPrice,
        note: note || "Nhập kho Bơm Kim Hoàng Long",
      });
      document.getElementById("hlImpNote").value = "";
      renderAll();
      notifySyncOutcome(`Đã nhập +${quantity} ${item.name} vào kho Hoàng Long`, res);
    });
  });

  document.getElementById("hlExportForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const submitBtn = e.target.querySelector('button[type="submit"]');
    const item = Store.getHlItems().find((x) => x.id === document.getElementById("hlExpItemSelect").value);
    if (!item) return;
    const quantity = Math.max(1, parseInt(document.getElementById("hlExpQty").value, 10) || 1);
    const unitPrice = Math.max(0, parseInt(document.getElementById("hlExpUnitPrice").value, 10) || 0);
    const note = document.getElementById("hlExpNote").value.trim();

    if (quantity > (Number(item.stockQty) || 0)) {
      if (!confirm(`Kho Hoàng Long chỉ còn tồn ${item.stockQty ?? 0} cho "${item.name}". Vẫn xuất ${quantity} và đưa tồn về 0?`)) return;
    }

    await withBusy(submitBtn, "Đang xuất...", async () => {
      const res = await Store.recordTransaction({
        txType: "export",
        division: "hoang-long",
        itemId: item.id,
        itemCode: item.code,
        itemName: item.name,
        quantity,
        unitPrice,
        note: note || "Xuất kho Bơm Kim Hoàng Long",
      });
      document.getElementById("hlExpNote").value = "";
      renderAll();
      notifySyncOutcome(`Đã xuất -${quantity} ${item.name} từ kho Hoàng Long`, res);
    });
  });

  document.getElementById("hlServiceLogForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const submitBtn = e.target.querySelector('button[type="submit"]');
    const name = document.getElementById("hlSvcName").value.trim();
    const vehicle = document.getElementById("hlSvcVehicle").value.trim();
    const amount = Math.max(0, parseInt(document.getElementById("hlSvcAmount").value, 10) || 0);

    await withBusy(submitBtn, "Đang ghi...", async () => {
      const res = await Store.recordTransaction({
        txType: "wash",
        division: "hoang-long",
        itemName: name,
        carType: vehicle || "Máy dầu",
        quantity: 1,
        unitPrice: amount,
        note: vehicle ? `Xe ${vehicle} — Xưởng Bơm kim Hoàng Long` : "Công sửa chữa Bơm kim Hoàng Long",
      });
      e.target.reset();
      renderAll();
      notifySyncOutcome(`Đã ghi nhận công Bơm kim: ${name} (${formatVND(amount)})`, res);
    });
  });

  document.getElementById("adminHlItemsBody")?.addEventListener("click", async (e) => {
    const qImp = e.target.closest("[data-quick-hl-imp]");
    if (qImp) {
      const p = Store.getHlItems().find((x) => x.id === qImp.dataset.quickHlImp);
      if (!p) return;
      await withBusy(qImp, "...", async () => {
        const res = await Store.recordTransaction({
          txType: "import",
          division: "hoang-long",
          itemId: p.id,
          itemCode: p.code,
          itemName: p.name,
          quantity: 1,
          unitPrice: p.price || 0,
          note: "Nhập nhanh +1 kho Hoàng Long",
        });
        renderAll();
        notifySyncOutcome(`Đã nhập nhanh +1 ${p.code}`, res);
      });
      return;
    }

    const qExp = e.target.closest("[data-quick-hl-exp]");
    if (qExp) {
      const p = Store.getHlItems().find((x) => x.id === qExp.dataset.quickHlExp);
      if (!p) return;
      if ((Number(p.stockQty) || 0) <= 0 && !confirm(`"${p.name}" đã hết tồn kho (0). Vẫn ghi nhận xuất nhanh 1?`)) return;
      await withBusy(qExp, "...", async () => {
        const res = await Store.recordTransaction({
          txType: "export",
          division: "hoang-long",
          itemId: p.id,
          itemCode: p.code,
          itemName: p.name,
          quantity: 1,
          unitPrice: p.price || 0,
          note: "Xuất nhanh -1 kho Hoàng Long",
        });
        renderAll();
        notifySyncOutcome(`Đã xuất nhanh -1 ${p.code}`, res);
      });
      return;
    }

    const editBtn = e.target.closest("[data-edit-hl]");
    if (editBtn) {
      const p = Store.getHlItems().find((x) => x.id === editBtn.dataset.editHl);
      if (!p) return;
      document.getElementById("editHlId").value = p.id;
      document.getElementById("hlName").value = p.name;
      document.getElementById("hlCode").value = p.code;
      document.getElementById("hlPrice").value = p.price ?? 0;
      document.getElementById("hlStockQty").value = p.stockQty ?? 0;
      document.getElementById("hlCategory").value = p.category || "kim-phun";
      document.getElementById("hlStatus").value = p.status || "Sẵn hàng";
      document.getElementById("hlCompat").value = p.compat || "";
      uploadedHlImg = sanitizeImageUrl(p.image, "./assets/diesel-injector.jpg");
      document.getElementById("hlPreviewImg").src = uploadedHlImg;
      document.getElementById("hlImageUrl").value = uploadedHlImg.startsWith("http") ? uploadedHlImg : "";
      document.getElementById("hlItemFormHeading").textContent = `Đang sửa linh kiện: ${p.code}`;
      document.getElementById("submitHlItemBtn").textContent = "Lưu thay đổi linh kiện Hoàng Long";
      document.getElementById("cancelHlEditBtn").hidden = false;
      document.getElementById("hlItemForm")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }

    const delBtn = e.target.closest("[data-del-hl]");
    if (delBtn) {
      if (!confirm("Xóa linh kiện này khỏi Kho Bơm Kim Hoàng Long?")) return;
      const res = await Store.deleteHlItem(delBtn.dataset.delHl);
      if (document.getElementById("editHlId").value === delBtn.dataset.delHl) resetHlItemForm();
      renderAll();
      notifySyncOutcome("Đã xóa linh kiện khỏi kho Hoàng Long", res);
    }
  });

  document.getElementById("resetHlItemsBtn")?.addEventListener("click", async () => {
    if (!confirm("Khôi phục lại 4 linh kiện mẫu ban đầu của Bơm Kim Hoàng Long?")) return;
    const res = await Store.resetHlItems();
    renderAll();
    notifySyncOutcome("Đã khôi phục kho mẫu Bơm Kim Hoàng Long", res);
  });

  // ================= SHARED TRANSACTION DELETE =================
  document.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-del-tx]");
    if (!btn || btn.disabled) return;
    const txId = btn.dataset.delTx;
    const tx = Store.getTransactions().find((t) => t.id === txId);
    if (!tx) return;

    const isStockTx = (tx.txType === "import" || tx.txType === "export") && tx.itemId;
    const promptMsg = isStockTx
      ? `Xóa phiếu ${tx.txType === "import" ? "nhập" : "xuất"} "${tx.itemName}" (SL: ${tx.quantity}) và tự động hoàn lại tồn kho?`
      : `Xóa dòng giao dịch "${tx.itemName}" khỏi lịch sử?`;
    if (!confirm(promptMsg)) return;

    await withBusy(btn, null, async () => {
      const res = await Store.deleteTransaction(txId, { revertStock: true });
      renderAll();
      notifySyncOutcome(res.stockReverted ? "Đã xóa phiếu & hoàn lại tồn kho" : "Đã xóa dòng giao dịch", res);
    });
  });

  // ================= TAB 5: XUẤT HÓA ĐƠN (TỔNG CÔNG TY & 3 CÔNG TY CON) =================
  function generateInvoiceNumber(divKey = "company") {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
    const prefix = divKey === "duc-hieu" ? "DH" : divKey === "hoang-son" ? "HS" : divKey === "hoang-long" ? "HL" : "HLDH";
    const rand = String(Math.floor(1000 + Math.random() * 9000));
    return `${prefix}-${stamp}-${rand}`;
  }

  function numberToVietnameseWords(num) {
    const n = Math.round(Number(num) || 0);
    if (n <= 0) return "Không đồng";
    const digits = ["không", "một", "hai", "ba", "bốn", "năm", "sáu", "bảy", "tám", "chín"];
    const units = ["", " nghìn", " triệu", " tỷ", " nghìn tỷ"];

    function readTriple(triple, showZeroHundred) {
      const h = Math.floor(triple / 100);
      const t = Math.floor((triple % 100) / 10);
      const u = triple % 10;
      let res = "";
      if (h > 0 || showZeroHundred) {
        res += digits[h] + " trăm";
        if (t === 0 && u > 0) res += " linh";
      }
      if (t > 1) {
        res += (res ? " " : "") + digits[t] + " mươi";
        if (u === 1) res += " mốt";
        else if (u === 4) res += " tư";
        else if (u === 5) res += " lăm";
        else if (u > 0) res += " " + digits[u];
      } else if (t === 1) {
        res += (res ? " " : "") + "mười";
        if (u === 5) res += " lăm";
        else if (u > 0) res += " " + digits[u];
      } else if (u > 0) {
        res += (res ? " " : "") + digits[u];
      }
      return res.trim();
    }

    const groups = [];
    let temp = n;
    while (temp > 0) {
      groups.push(temp % 1000);
      temp = Math.floor(temp / 1000);
    }

    const parts = [];
    for (let i = groups.length - 1; i >= 0; i--) {
      if (groups[i] > 0) parts.push(readTriple(groups[i], i < groups.length - 1) + units[i]);
    }
    const text = parts.join(" ").replace(/\s+/g, " ").trim();
    return text.charAt(0).toUpperCase() + text.slice(1) + " đồng chẵn";
  }

  function syncInvoiceUnitPills(unitKey) {
    document.querySelectorAll("#invQuickUnitBar [data-inv-unit]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.invUnit === unitKey);
    });
  }

  function populateInvoiceCatalogDropdown(priorityUnit) {
    const sel = document.getElementById("invQuickCatalogSelect");
    if (!sel) return;
    const dhGroup = `<optgroup label="AUTO Đức Hiếu — Dịch vụ & Đồ chăm sóc">${Store.getServices()
      .map((s) => `<option value="svc|${escapeHTML(s.id)}" data-name="${escapeHTML(s.name)}" data-price="${Number(s.prices?.sedan) || 0}">[ĐH] ${escapeHTML(s.name)} (${formatVND(s.prices?.sedan || 0)})</option>`)
      .join("")}${Store.getCareProducts()
      .map((c) => `<option value="care|${escapeHTML(c.id)}" data-name="${escapeHTML(c.name)}" data-price="${Number(c.price) || 0}">[ĐH] ${escapeHTML(c.name)} (${formatVND(c.price)})</option>`)
      .join("")}</optgroup>`;
    const hsGroup = `<optgroup label="Phụ tùng Ô tô Hoàng Sơn">${Store.getParts()
      .map((p) => `<option value="hs|${escapeHTML(p.id)}" data-name="${escapeHTML(`[${p.code}] ${p.name}`)}" data-price="${Number(p.price) || 0}">[HS] ${escapeHTML(p.code)} — ${escapeHTML(p.name)} (${formatVND(p.price)})</option>`)
      .join("")}</optgroup>`;
    const hlGroup = `<optgroup label="Bơm kim Cao áp Hoàng Long">${Store.getHlItems()
      .map((p) => `<option value="hl|${escapeHTML(p.id)}" data-name="${escapeHTML(`[${p.code}] ${p.name}`)}" data-price="${Number(p.price) || 0}">[HL] ${escapeHTML(p.code)} — ${escapeHTML(p.name)} (${formatVND(p.price)})</option>`)
      .join("")}</optgroup>`;

    if (priorityUnit === "duc-hieu") sel.innerHTML = dhGroup + hsGroup + hlGroup;
    else if (priorityUnit === "hoang-son") sel.innerHTML = hsGroup + hlGroup + dhGroup;
    else if (priorityUnit === "hoang-long") sel.innerHTML = hlGroup + hsGroup + dhGroup;
    else sel.innerHTML = dhGroup + hsGroup + hlGroup;
  }

  function resetInvoiceDraft(defaults = null) {
    const unit = defaults?.division || "company";
    const branch = INVOICE_BRANCHES[unit] || INVOICE_BRANCHES.company;
    document.getElementById("invDivisionSelect").value = unit;
    document.getElementById("invNumberInput").value = defaults?.number || generateInvoiceNumber(unit);
    document.getElementById("invDateInput").value = defaults?.date || toLocalYMD(new Date());
    document.getElementById("invCustomerName").value = defaults?.customer || "";
    document.getElementById("invCustomerPhone").value = defaults?.phone || "";
    document.getElementById("invVehicleInput").value = defaults?.vehicle || "";
    document.getElementById("invPaymentMethod").value = defaults?.payment || "Tiền mặt";
    document.getElementById("invDiscountInput").value = defaults?.discount ?? 0;
    document.getElementById("invVatSelect").value = defaults?.vat ?? "0";
    document.getElementById("invNoteInput").value = defaults?.note || "Bảo hành theo quy định xưởng · Cảm ơn Quý khách!";

    invoiceLines =
      Array.isArray(defaults?.lines) && defaults.lines.length > 0
        ? defaults.lines
        : [{ name: branch.defaultLine, qty: 1, price: unit === "duc-hieu" ? getWashPriceForCar("sedan") : 0 }];
    syncInvoiceUnitPills(unit);
    populateInvoiceCatalogDropdown(unit);
  }

  function openBrandedInvoice(unitKey) {
    const valid = INVOICE_BRANCHES[unitKey] ? unitKey : "company";
    resetInvoiceDraft({ division: valid });
    switchTab("invoice");
    showToast(`Đã mở mẫu Hóa Đơn riêng — ${INVOICE_BRANCHES[valid].short}`);
  }

  function getInvoiceSummary() {
    const subtotal = invoiceLines.reduce((s, l) => s + Math.max(1, Number(l.qty) || 1) * Math.max(0, Number(l.price) || 0), 0);
    const discount = Math.min(subtotal, Math.max(0, parseInt(document.getElementById("invDiscountInput")?.value, 10) || 0));
    const vatPct = Math.max(0, parseInt(document.getElementById("invVatSelect")?.value, 10) || 0);
    const taxable = Math.max(0, subtotal - discount);
    const vatAmt = Math.round((taxable * vatPct) / 100);
    return { subtotal, discount, vatPct, vatAmt, grandTotal: taxable + vatAmt };
  }

  function renderInvoiceLineInputs() {
    const box = document.getElementById("invLinesContainer");
    if (!box) return;
    box.innerHTML = invoiceLines
      .map(
        (line, idx) => `
      <div class="inv-line-row" data-inv-line="${idx}">
        <input type="text" data-inv-field="name" value="${escapeHTML(line.name)}" placeholder="Tên linh kiện / dịch vụ..." aria-label="Tên hạng mục ${idx + 1}" />
        <input type="number" data-inv-field="qty" min="1" value="${Math.max(1, Number(line.qty) || 1)}" aria-label="Số lượng dòng ${idx + 1}" />
        <input type="number" data-inv-field="price" min="0" step="1000" value="${Math.max(0, Number(line.price) || 0)}" aria-label="Đơn giá dòng ${idx + 1}" />
        <button type="button" class="mini-btn del" data-inv-del-line="${idx}" title="Xóa dòng này">Xóa</button>
      </div>`
      )
      .join("");
  }

  function renderInvoicePreview() {
    const divKey = document.getElementById("invDivisionSelect")?.value || "company";
    const branch = INVOICE_BRANCHES[divKey] || INVOICE_BRANCHES.company;
    const invNum = document.getElementById("invNumberInput")?.value.trim() || generateInvoiceNumber(divKey);
    const rawDate = document.getElementById("invDateInput")?.value || toLocalYMD(new Date());
    const dateDisplay = rawDate.split("-").reverse().join("/");

    syncInvoiceUnitPills(divKey);
    document.getElementById("invPrevBranch").textContent = branch.name;
    document.getElementById("invPrevAddress").textContent = branch.address;
    document.getElementById("invPrevHotline").textContent = branch.hotline;
    document.getElementById("invPrevNumber").textContent = invNum;
    document.getElementById("invPrevDate").textContent = dateDisplay;
    document.getElementById("invPrevCustomer").textContent = document.getElementById("invCustomerName")?.value.trim() || "Khách lẻ";
    document.getElementById("invPrevPhone").textContent = document.getElementById("invCustomerPhone")?.value.trim() || "—";
    document.getElementById("invPrevVehicle").textContent = document.getElementById("invVehicleInput")?.value.trim() || "—";
    document.getElementById("invPrevPay").textContent = document.getElementById("invPaymentMethod")?.value || "Tiền mặt";
    document.getElementById("invPrevNote").textContent =
      document.getElementById("invNoteInput")?.value.trim() || "Cảm ơn Quý khách đã tin tưởng Công ty Cổ phần Hoàng Long Đức Hiếu!";

    document.getElementById("invPrevRows").innerHTML = invoiceLines
      .map((l, idx) => {
        const qty = Math.max(1, Number(l.qty) || 1);
        const price = Math.max(0, Number(l.price) || 0);
        return `
        <tr>
          <td>${idx + 1}</td>
          <td>${escapeHTML(l.name || "Hạng mục dịch vụ")}</td>
          <td>${qty}</td>
          <td class="num">${formatVND(price)}</td>
          <td class="num"><strong>${formatVND(qty * price)}</strong></td>
        </tr>`;
      })
      .join("");

    const { subtotal, discount, vatPct, vatAmt, grandTotal } = getInvoiceSummary();
    document.getElementById("invPrevSubtotal").textContent = formatVND(subtotal);
    const discRow = document.getElementById("invPrevDiscountRow");
    if (discRow) {
      discRow.hidden = discount <= 0;
      document.getElementById("invPrevDiscount").textContent = `-${formatVND(discount)}`;
    }
    const vatRow = document.getElementById("invPrevVatRow");
    if (vatRow) {
      vatRow.hidden = vatPct <= 0;
      document.getElementById("invPrevVatPct").textContent = vatPct;
      document.getElementById("invPrevVat").textContent = formatVND(vatAmt);
    }
    document.getElementById("invPrevGrandTotal").textContent = formatVND(grandTotal);
    document.getElementById("invPrevWords").textContent = numberToVietnameseWords(grandTotal);

    const paper = document.getElementById("invoicePrintArea");
    if (paper) {
      paper.classList.toggle("paper-80mm", invoicePaper === "80mm");
      paper.classList.toggle("paper-a5", invoicePaper !== "80mm");
    }
  }

  function renderInvoicePanel() {
    if (!document.getElementById("invNumberInput")?.value) {
      resetInvoiceDraft({ division: "company" });
    } else {
      populateInvoiceCatalogDropdown(document.getElementById("invDivisionSelect")?.value || "company");
    }
    renderInvoiceLineInputs();
    renderInvoicePreview();
  }

  document.getElementById("invQuickUnitBar")?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-inv-unit]");
    if (!btn) return;
    const unit = btn.dataset.invUnit;
    document.getElementById("invDivisionSelect").value = unit;
    document.getElementById("invNumberInput").value = generateInvoiceNumber(unit);
    populateInvoiceCatalogDropdown(unit);
    renderInvoicePreview();
  });

  document.getElementById("invDivisionSelect")?.addEventListener("change", (e) => {
    const unit = e.target.value;
    populateInvoiceCatalogDropdown(unit);
    renderInvoicePreview();
  });

  ["invNumberInput", "invDateInput", "invCustomerName", "invCustomerPhone", "invVehicleInput", "invPaymentMethod", "invDiscountInput", "invVatSelect", "invNoteInput"].forEach((id) => {
    document.getElementById(id)?.addEventListener("input", renderInvoicePreview);
    document.getElementById(id)?.addEventListener("change", renderInvoicePreview);
  });

  document.getElementById("invLinesContainer")?.addEventListener("input", (e) => {
    const row = e.target.closest("[data-inv-line]");
    if (!row) return;
    const idx = Number(row.dataset.invLine);
    const field = e.target.dataset.invField;
    if (!invoiceLines[idx] || !field) return;
    invoiceLines[idx][field] = field === "name" ? e.target.value : Number(e.target.value) || 0;
    renderInvoicePreview();
  });

  document.getElementById("invLinesContainer")?.addEventListener("click", (e) => {
    const delBtn = e.target.closest("[data-inv-del-line]");
    if (!delBtn) return;
    const idx = Number(delBtn.dataset.invDelLine);
    if (invoiceLines.length <= 1) invoiceLines = [{ name: "", qty: 1, price: 0 }];
    else invoiceLines.splice(idx, 1);
    renderInvoiceLineInputs();
    renderInvoicePreview();
  });

  document.getElementById("invAddFromCatalogBtn")?.addEventListener("click", () => {
    const opt = document.getElementById("invQuickCatalogSelect")?.selectedOptions?.[0];
    if (!opt) return;
    const name = opt.dataset.name || opt.textContent;
    const price = Number(opt.dataset.price) || 0;
    if (invoiceLines.length === 1 && !invoiceLines[0].name.trim() && Number(invoiceLines[0].price) === 0) {
      invoiceLines[0] = { name, qty: 1, price };
    } else {
      invoiceLines.push({ name, qty: 1, price });
    }
    renderInvoiceLineInputs();
    renderInvoicePreview();
  });

  document.getElementById("invAddBlankLineBtn")?.addEventListener("click", () => {
    invoiceLines.push({ name: "", qty: 1, price: 0 });
    renderInvoiceLineInputs();
    renderInvoicePreview();
  });

  document.getElementById("resetInvoiceBtn")?.addEventListener("click", () => {
    resetInvoiceDraft({ division: document.getElementById("invDivisionSelect")?.value || "company" });
    renderInvoiceLineInputs();
    renderInvoicePreview();
    showToast("Đã tạo mã hóa đơn mới");
  });

  document.getElementById("invPaperToggle")?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-inv-paper]");
    if (!btn) return;
    invoicePaper = btn.dataset.invPaper === "80mm" ? "80mm" : "a5";
    document.querySelectorAll("#invPaperToggle [data-inv-paper]").forEach((el) => {
      el.classList.toggle("active", el.dataset.invPaper === invoicePaper);
    });
    renderInvoicePreview();
  });

  document.getElementById("printInvoiceBtn")?.addEventListener("click", () => window.print());

  document.getElementById("exportInvoiceXlsxBtn")?.addEventListener("click", () => {
    const divKey = document.getElementById("invDivisionSelect")?.value || "company";
    const branch = INVOICE_BRANCHES[divKey] || INVOICE_BRANCHES.company;
    const invNum = document.getElementById("invNumberInput")?.value.trim() || generateInvoiceNumber(divKey);
    const customer = document.getElementById("invCustomerName")?.value.trim() || "Khách lẻ";
    const vehicle = document.getElementById("invVehicleInput")?.value.trim() || "—";
    const { discount, vatPct, vatAmt, grandTotal } = getInvoiceSummary();

    const rows = invoiceLines.map((l, idx) => {
      const qty = Math.max(1, Number(l.qty) || 1);
      const price = Math.max(0, Number(l.price) || 0);
      return [idx + 1, l.name || "Hạng mục dịch vụ", qty, price, qty * price];
    });
    if (discount > 0) rows.push(["", "Chiết khấu / Giảm giá", "", "", -discount]);
    if (vatPct > 0) rows.push(["", `Thuế GTGT (VAT ${vatPct}%)`, "", "", vatAmt]);

    window.HLDHExcel.downloadXlsx(`hoa-don-${invNum.toLowerCase()}.xlsx`, [
      {
        name: "Hóa đơn",
        title: `HÓA ĐƠN ${invNum} — ${branch.short.toUpperCase()}`,
        subtitle: `Khách: ${customer} · Xe: ${vehicle} · Tổng thanh toán: ${formatVND(grandTotal)} (${numberToVietnameseWords(grandTotal)})`,
        headers: ["STT", "Tên hàng hóa / Dịch vụ", "Số lượng", "Đơn giá (VNĐ)", "Thành tiền (VNĐ)"],
        rows,
        numericCols: [2, 3, 4],
        sumCols: [4],
      },
    ]);
    showToast(`Đã xuất file Excel hóa đơn ${invNum}.xlsx`);
  });

  document.getElementById("copyInvoiceZaloBtn")?.addEventListener("click", async () => {
    const divKey = document.getElementById("invDivisionSelect")?.value || "company";
    const branch = INVOICE_BRANCHES[divKey] || INVOICE_BRANCHES.company;
    const invNum = document.getElementById("invNumberInput")?.value.trim() || "";
    const customer = document.getElementById("invCustomerName")?.value.trim() || "Quý khách";
    const vehicle = document.getElementById("invVehicleInput")?.value.trim() || "";
    const { grandTotal } = getInvoiceSummary();
    const itemsTxt = invoiceLines
      .map((l, i) => `${i + 1}. ${l.name} (x${Math.max(1, Number(l.qty) || 1)}): ${formatVND(Math.max(1, Number(l.qty) || 1) * (Number(l.price) || 0))}`)
      .join("\n");
    const msg = [
      `HÓA ĐƠN ${invNum} — ${branch.short}`,
      `${branch.address} · ${branch.hotline}`,
      `Khách hàng: ${customer}${vehicle ? ` · Xe: ${vehicle}` : ""}`,
      itemsTxt,
      `TỔNG THANH TOÁN: ${formatVND(grandTotal)} (${numberToVietnameseWords(grandTotal)})`,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(msg);
      showToast(`Đã copy nội dung hóa đơn ${invNum} — dán gửi khách qua Zalo!`);
    } catch {
      showToast("Không truy cập được clipboard trên trình duyệt này.");
    }
  });

  // 1-Click Open Invoice from ANY Transaction Row
  document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-invoice-tx]");
    if (!btn) return;
    const tx = Store.getTransactions().find((t) => t.id === btn.dataset.invoiceTx);
    if (!tx) return;
    const unit = INVOICE_BRANCHES[tx.division] ? tx.division : "company";
    const lineName = `${tx.itemCode ? `[${tx.itemCode}] ` : ""}${tx.itemName}${tx.txType === "wash" && tx.carType ? ` (${tx.carType})` : ""}`;
    resetInvoiceDraft({
      division: unit,
      date: toLocalYMD(new Date(tx.createdAt || Date.now())),
      vehicle: tx.carType && tx.txType === "wash" ? tx.carType : tx.note || "",
      note: tx.note ? `Ghi chú: ${tx.note} · Cảm ơn Quý khách!` : "Bảo hành theo quy định xưởng · Cảm ơn Quý khách!",
      lines: [
        {
          name: lineName,
          qty: Math.max(1, Number(tx.quantity) || 1),
          price: Number(tx.unitPrice) || Number(tx.totalAmount) || 0,
        },
      ],
    });
    switchTab("invoice");
    showToast(`Đã nạp giao dịch "${tx.itemName}" vào Hóa Đơn (${INVOICE_BRANCHES[unit].short})!`);
  });

  // ================= TAILORED EXCEL (.XLSX) & GOOGLE SHEETS PER SUBSIDIARY + COMPANY =================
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

  // --- AUTO Đức Hiếu Excel Specs ---
  function buildDhWashSheetSpec() {
    const rows = getDateFilteredTransactions()
      .filter((t) => t.division === "duc-hieu" && t.txType === "wash")
      .map((t) => [formatDateTime(t.createdAt), t.itemName, t.carType || "-", Number(t.totalAmount) || 0, t.note || ""]);
    return {
      name: "ĐH - Xe rửa & DV",
      title: "AUTO ĐỨC HIẾU — BÁO CÁO XE ĐÃ RỬA & DỊCH VỤ (751 QL18, HÀ TU)",
      subtitle: `Kỳ báo cáo: ${getDateRangeLabel()} · Xuất lúc ${formatDateTime(new Date().toISOString())}`,
      headers: ["Thời gian", "Dịch vụ", "Cỡ xe", "Số tiền (VNĐ)", "Biển số / Ghi chú"],
      rows,
      numericCols: [3],
      sumCols: [3],
    };
  }

  function buildDhCareTxSheetSpec() {
    const rows = getDateFilteredTransactions()
      .filter((t) => t.division === "duc-hieu" && (t.txType === "import" || t.txType === "export"))
      .map((t) => [
        formatDateTime(t.createdAt),
        t.txType === "import" ? "Nhập đồ chăm sóc" : "Xuất / Bán đồ chăm sóc",
        t.itemName,
        Number(t.quantity) || 0,
        Number(t.unitPrice) || 0,
        Number(t.totalAmount) || 0,
        t.note || "",
      ]);
    return {
      name: "ĐH - Nhập Xuất Đồ CS",
      title: "AUTO ĐỨC HIẾU — NHẬP / XUẤT ĐỒ CHĂM SÓC XE",
      subtitle: `Kỳ báo cáo: ${getDateRangeLabel()} · Xuất lúc ${formatDateTime(new Date().toISOString())}`,
      headers: ["Thời gian", "Loại phiếu", "Tên sản phẩm", "Số lượng", "Đơn giá (VNĐ)", "Thành tiền (VNĐ)", "Ghi chú"],
      rows,
      numericCols: [3, 4, 5],
      sumCols: [3, 5],
    };
  }

  function buildDhCareStockSheetSpec() {
    const rows = Store.getCareProducts().map((c) => [
      c.name,
      CARE_CAT_NAMES[c.category] || c.category,
      Number(c.price) || 0,
      Number(c.stockQty) || 0,
      c.status || "Sẵn tại xưởng",
      c.desc || "",
    ]);
    return {
      name: "ĐH - Tồn kho Đồ CS",
      title: "AUTO ĐỨC HIẾU — TỒN KHO ĐỒ CHĂM SÓC XE HIỆN TẠI",
      subtitle: `Cập nhật lúc ${formatDateTime(new Date().toISOString())}`,
      headers: ["Tên sản phẩm", "Nhóm", "Giá bán (VNĐ)", "Tồn kho", "Trạng thái", "Mô tả"],
      rows,
      numericCols: [2, 3],
      sumCols: [3],
    };
  }

  // --- Phụ tùng Ô tô Hoàng Sơn Excel Specs ---
  function buildHsTxSheetSpec() {
    const rows = getDateFilteredTransactions()
      .filter((t) => t.division === "hoang-son" && (t.txType === "import" || t.txType === "export"))
      .map((t) => [
        formatDateTime(t.createdAt),
        t.txType === "import" ? "Nhập kho" : "Xuất / Bán",
        t.itemCode || "-",
        t.itemName,
        Number(t.quantity) || 0,
        Number(t.unitPrice) || 0,
        Number(t.totalAmount) || 0,
        t.note || "",
      ]);
    return {
      name: "HS - Nhập Xuất PT",
      title: "PHỤ TÙNG Ô TÔ HOÀNG SƠN — NHẬP / XUẤT KHO PHỤ TÙNG (83 QL18)",
      subtitle: `Kỳ báo cáo: ${getDateRangeLabel()} · Xuất lúc ${formatDateTime(new Date().toISOString())}`,
      headers: ["Thời gian", "Loại phiếu", "Mã hàng", "Tên phụ tùng", "Số lượng", "Đơn giá (VNĐ)", "Thành tiền (VNĐ)", "Ghi chú"],
      rows,
      numericCols: [4, 5, 6],
      sumCols: [4, 6],
    };
  }

  function buildHsStockSheetSpec() {
    const rows = Store.getParts().map((p) => [
      p.code,
      p.name,
      Number(p.price) || 0,
      Number(p.stockQty) || 0,
      p.status || "Sẵn hàng",
      p.compat || "",
    ]);
    return {
      name: "HS - Tồn kho PT",
      title: "PHỤ TÙNG Ô TÔ HOÀNG SƠN — TỒN KHO PHỤ TÙNG HIỆN TẠI (83 QL18)",
      subtitle: `Cập nhật lúc ${formatDateTime(new Date().toISOString())}`,
      headers: ["Mã hàng", "Tên phụ tùng", "Giá bán (VNĐ)", "Tồn kho", "Trạng thái", "Dòng xe tương thích"],
      rows,
      numericCols: [2, 3],
      sumCols: [3],
    };
  }

  // --- Bơm kim Hoàng Long Excel Specs ---
  function buildHlTxSheetSpec() {
    const rows = getDateFilteredTransactions()
      .filter((t) => t.division === "hoang-long")
      .map((t) => [
        formatDateTime(t.createdAt),
        t.txType === "import" ? "Nhập kho HL" : t.txType === "export" ? "Xuất / Bán HL" : "Công sửa chữa HL",
        t.itemCode || "-",
        t.itemName,
        t.txType === "wash" ? t.carType || "1 lượt" : Number(t.quantity) || 0,
        Number(t.unitPrice) || 0,
        Number(t.totalAmount) || 0,
        t.note || "",
      ]);
    return {
      name: "HL - Nhập Xuất & Công",
      title: "BƠM KIM CAO ÁP HOÀNG LONG — NHẬP / XUẤT & CÔNG SỬA CHỮA (485 VŨ VĂN HIẾU)",
      subtitle: `Kỳ báo cáo: ${getDateRangeLabel()} · Xuất lúc ${formatDateTime(new Date().toISOString())}`,
      headers: ["Thời gian", "Loại phiếu", "Mã hàng", "Tên linh kiện / Hạng mục", "SL / Xe", "Đơn giá (VNĐ)", "Thành tiền (VNĐ)", "Ghi chú"],
      rows,
      numericCols: [5, 6],
      sumCols: [6],
    };
  }

  function buildHlStockSheetSpec() {
    const rows = Store.getHlItems().map((p) => [
      p.code,
      p.name,
      HL_CAT_NAMES[p.category] || p.category,
      Number(p.price) || 0,
      Number(p.stockQty) || 0,
      p.status || "Sẵn hàng",
      p.compat || "",
    ]);
    return {
      name: "HL - Tồn kho Kim bơm",
      title: "BƠM KIM CAO ÁP HOÀNG LONG — TỒN KHO KIM BƠM HIỆN TẠI (485 VŨ VĂN HIẾU)",
      subtitle: `Cập nhật lúc ${formatDateTime(new Date().toISOString())}`,
      headers: ["Mã hàng", "Tên linh kiện", "Nhóm", "Đơn giá (VNĐ)", "Tồn kho", "Trạng thái", "Dòng xe tương thích"],
      rows,
      numericCols: [3, 4],
      sumCols: [4],
    };
  }

  // --- Tổng Công Ty Combined Stock Spec ---
  function buildAllStockSheetSpec() {
    const dhRows = Store.getCareProducts().map((c) => [
      "AUTO Đức Hiếu (Đồ chăm sóc)",
      "-",
      c.name,
      Number(c.price) || 0,
      Number(c.stockQty) || 0,
      c.status || "Sẵn tại xưởng",
      c.desc || "",
    ]);
    const hsRows = Store.getParts().map((p) => [
      "Phụ tùng Ô tô Hoàng Sơn",
      p.code,
      p.name,
      Number(p.price) || 0,
      Number(p.stockQty) || 0,
      p.status || "Sẵn hàng",
      p.compat || "",
    ]);
    const hlRows = Store.getHlItems().map((h) => [
      "Bơm Kim Cao Áp Hoàng Long",
      h.code,
      h.name,
      Number(h.price) || 0,
      Number(h.stockQty) || 0,
      h.status || "Sẵn hàng",
      h.compat || "",
    ]);
    return {
      name: "Tồn kho 3 xưởng",
      title: "TỔNG CÔNG TY CP HOÀNG LONG ĐỨC HIẾU — TỒN KHO CẢ 3 XƯỞNG",
      subtitle: `Cập nhật lúc ${formatDateTime(new Date().toISOString())}`,
      headers: ["Kho / Công ty con", "Mã hàng", "Tên mặt hàng", "Đơn giá (VNĐ)", "Tồn kho", "Trạng thái", "Ghi chú / Dòng xe"],
      rows: [...dhRows, ...hsRows, ...hlRows],
      numericCols: [3, 4],
      sumCols: [4],
    };
  }

  // --- Excel Export Triggers (Per Subsidiary & Full Company) ---
  function exportDhAllXlsx() {
    window.HLDHExcel.downloadXlsx(`auto-duc-hieu-${getDateRangeFileSuffix()}.xlsx`, [
      buildDhWashSheetSpec(),
      buildDhCareTxSheetSpec(),
      buildDhCareStockSheetSpec(),
    ]);
    showToast(`Đã xuất Excel AUTO Đức Hiếu (3 Sheet .xlsx) — ${getDateRangeLabel()}`);
  }

  function exportHsAllXlsx() {
    window.HLDHExcel.downloadXlsx(`phu-tung-hoang-son-${getDateRangeFileSuffix()}.xlsx`, [
      buildHsTxSheetSpec(),
      buildHsStockSheetSpec(),
    ]);
    showToast(`Đã xuất Excel Phụ tùng Hoàng Sơn (2 Sheet .xlsx) — ${getDateRangeLabel()}`);
  }

  function exportHlAllXlsx() {
    window.HLDHExcel.downloadXlsx(`bom-kim-hoang-long-${getDateRangeFileSuffix()}.xlsx`, [
      buildHlTxSheetSpec(),
      buildHlStockSheetSpec(),
    ]);
    showToast(`Đã xuất Excel Bơm kim Hoàng Long (2 Sheet .xlsx) — ${getDateRangeLabel()}`);
  }

  document.getElementById("expCompanyAllXlsxBtn")?.addEventListener("click", () => {
    window.HLDHExcel.downloadXlsx(`bao-cao-tong-cong-ty-hldh-${getDateRangeFileSuffix()}.xlsx`, [
      buildDhWashSheetSpec(),
      buildDhCareTxSheetSpec(),
      buildHsTxSheetSpec(),
      buildHlTxSheetSpec(),
      buildAllStockSheetSpec(),
    ]);
    showToast(`Đã xuất Excel Tổng hợp Toàn Công Ty (5 Sheet .xlsx) — ${getDateRangeLabel()}`);
  });

  document.getElementById("expCompanyStockXlsxBtn")?.addEventListener("click", () => {
    window.HLDHExcel.downloadXlsx(`ton-kho-3-xuong-hldh-${new Date().toISOString().slice(0, 10)}.xlsx`, [buildAllStockSheetSpec()]);
    showToast("Đã xuất Excel Tồn kho cả 3 xưởng (.xlsx)");
  });

  document.getElementById("expDashDhXlsxBtn")?.addEventListener("click", exportDhAllXlsx);
  document.getElementById("expDashHsXlsxBtn")?.addEventListener("click", exportHsAllXlsx);
  document.getElementById("expDashHlXlsxBtn")?.addEventListener("click", exportHlAllXlsx);

  // Per-subsidiary buttons
  document.getElementById("expDhAllXlsxBtn")?.addEventListener("click", exportDhAllXlsx);
  document.getElementById("expDhWashXlsxBtn")?.addEventListener("click", () => {
    window.HLDHExcel.downloadXlsx(`duc-hieu-xe-rua-${getDateRangeFileSuffix()}.xlsx`, [buildDhWashSheetSpec()]);
    showToast(`Đã xuất Excel Xe đã rửa AUTO Đức Hiếu (.xlsx)`);
  });
  document.getElementById("expDhCareTxXlsxBtn")?.addEventListener("click", () => {
    window.HLDHExcel.downloadXlsx(`duc-hieu-nhap-xuat-do-cs-${getDateRangeFileSuffix()}.xlsx`, [buildDhCareTxSheetSpec()]);
    showToast(`Đã xuất Excel Nhập / Xuất Đồ chăm sóc ĐH (.xlsx)`);
  });
  document.getElementById("expDhCareStockXlsxBtn")?.addEventListener("click", () => {
    window.HLDHExcel.downloadXlsx(`duc-hieu-ton-kho-do-cs-${new Date().toISOString().slice(0, 10)}.xlsx`, [buildDhCareStockSheetSpec()]);
    showToast("Đã xuất Excel Tồn kho Đồ chăm sóc ĐH (.xlsx)");
  });

  document.getElementById("expHsAllXlsxBtn")?.addEventListener("click", exportHsAllXlsx);
  document.getElementById("expHsTxXlsxBtn")?.addEventListener("click", () => {
    window.HLDHExcel.downloadXlsx(`hoang-son-nhap-xuat-pt-${getDateRangeFileSuffix()}.xlsx`, [buildHsTxSheetSpec()]);
    showToast("Đã xuất Excel Nhập / Xuất Phụ tùng Hoàng Sơn (.xlsx)");
  });
  document.getElementById("expHsStockXlsxBtn")?.addEventListener("click", () => {
    window.HLDHExcel.downloadXlsx(`hoang-son-ton-kho-pt-${new Date().toISOString().slice(0, 10)}.xlsx`, [buildHsStockSheetSpec()]);
    showToast("Đã xuất Excel Tồn kho Phụ tùng Hoàng Sơn (.xlsx)");
  });

  document.getElementById("expHlAllXlsxBtn")?.addEventListener("click", exportHlAllXlsx);
  document.getElementById("expHlTxXlsxBtn")?.addEventListener("click", () => {
    window.HLDHExcel.downloadXlsx(`hoang-long-nhap-xuat-kim-bom-${getDateRangeFileSuffix()}.xlsx`, [buildHlTxSheetSpec()]);
    showToast("Đã xuất Excel Nhập / Xuất & Công Bơm kim Hoàng Long (.xlsx)");
  });
  document.getElementById("expHlStockXlsxBtn")?.addEventListener("click", () => {
    window.HLDHExcel.downloadXlsx(`hoang-long-ton-kho-kim-bom-${new Date().toISOString().slice(0, 10)}.xlsx`, [buildHlStockSheetSpec()]);
    showToast("Đã xuất Excel Tồn kho Kim bơm Hoàng Long (.xlsx)");
  });

  // --- Google Sheets Copy & Push ---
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
    const mode = document.getElementById("gsheetReportSelect")?.value || "dh-wash";
    const map = {
      "dh-wash": buildDhWashSheetSpec,
      "dh-care-tx": buildDhCareTxSheetSpec,
      "hs-tx": buildHsTxSheetSpec,
      "hs-stock": buildHsStockSheetSpec,
      "hl-tx": buildHlTxSheetSpec,
      "hl-stock": buildHlStockSheetSpec,
      "all-stock": buildAllStockSheetSpec,
    };
    await copySpecAndOpenGoogleSheets((map[mode] || buildDhWashSheetSpec)());
  });

  document.getElementById("gsheetDhWashBtn")?.addEventListener("click", () => copySpecAndOpenGoogleSheets(buildDhWashSheetSpec()));
  document.getElementById("gsheetHsStockBtn")?.addEventListener("click", () => copySpecAndOpenGoogleSheets(buildHsStockSheetSpec()));
  document.getElementById("gsheetHlBtn")?.addEventListener("click", () => copySpecAndOpenGoogleSheets(buildHlStockSheetSpec()));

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

    const payload = {
      exportedAt: formatDateTime(new Date().toISOString()),
      dateRangeLabel: getDateRangeLabel(),
      dhWashRows: buildDhWashSheetSpec().rows,
      dhCareTxRows: buildDhCareTxSheetSpec().rows,
      hsTxRows: buildHsTxSheetSpec().rows,
      hlTxRows: buildHlTxSheetSpec().rows,
      allStockRows: buildAllStockSheetSpec().rows,
    };

    await withBusy(btn, "Đang đẩy lên Sheets...", async () => {
      try {
        await fetch(cfg.webhookUrl, {
          method: "POST",
          mode: "no-cors",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify(payload),
        });
        showToast("Đã gửi đầy đủ 5 bảng của 3 công ty con lên Google Trang tính!");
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

  // ================= TAB 6: CLOUD SYNC & SETTINGS =================
  function renderCloudPanel() {
    const cfg = Store.getCloudConfig();
    const sess = Store.getCloudSession();
    const gsCfg = Store.getGoogleSheetConfig();
    document.getElementById("cloudUrlInput").value = cfg.url || "";
    document.getElementById("cloudKeyInput").value = cfg.anonKey || "";
    document.getElementById("gsheetWebhookInput").value = gsCfg.webhookUrl || "";
    document.getElementById("gsheetUrlInput").value = gsCfg.sheetUrl || "";

    const statusEl = document.getElementById("cloudAuthStatusText");
    const logoutBtn = document.getElementById("cloudLogoutBtn");
    const loginBtn = document.getElementById("cloudLoginBtn");
    if (sess) {
      const role = sess.user?.app_metadata?.role;
      statusEl.innerHTML = `Đang đăng nhập Cloud với tài khoản <strong>${escapeHTML(sess.user?.email || "")}</strong>${role === "admin" ? " (Quyền Admin đã xác thực)" : " (Chưa cấp role admin trong app_metadata)"}.`;
      logoutBtn.hidden = false;
      loginBtn.textContent = "Đổi tài khoản Cloud";
    } else {
      statusEl.textContent =
        "Đăng nhập tài khoản Admin Supabase để mọi thao tác up hàng, sửa giá và nhập/xuất kho được ghi thẳng lên đám mây cho tất cả khách hàng cùng xem.";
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
    await withBusy(e.currentTarget, "Đang đẩy dữ liệu...", async () => {
      try {
        const counts = await Store.pushAllToCloud();
        showToast(`Đã đẩy lên Cloud: ${counts.parts} PT HS, ${counts.hlItems} HL, ${counts.services} DV, ${counts.care} ĐH.`);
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
      showToast("Không tải được supabase-setup.sql.");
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
      case "duc-hieu":
        renderDucHieuPanel();
        break;
      case "hoang-son":
        renderHoangSonPanel();
        break;
      case "hoang-long":
        renderHoangLongPanel();
        break;
      case "invoice":
        renderInvoicePanel();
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
