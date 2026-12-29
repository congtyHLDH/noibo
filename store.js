/* =========================================================
   HLDHStore — Shared Data & Sync Layer
   - Syncs Customer Web (index.html) <-> Internal Admin Web (admin.html)
   - Local live sync via localStorage + BroadcastChannel
   - Cloud sync via Supabase REST API when configured (Step 2)
   ========================================================= */

(() => {
  const STORAGE_KEYS = {
    THEME: "hldh_theme_v3",
    PIN: "hldh_admin_pin_v4",
    PARTS: "hldh_parts_v3",
    HL_ITEMS: "hldh_hl_items_v1",
    CARE_PRODUCTS: "hldh_care_products_v3",
    SERVICES: "hldh_services_v3",
    TRANSACTIONS: "hldh_transactions_v3",
    CLOUD_OVERRIDE: "hldh_cloud_override_v3",
    CLOUD_SESSION: "hldh_cloud_session_v3",
    GSHEET_CONFIG: "hldh_gsheet_config_v1",
  };

  const CHANNEL_NAME = "hldh_live_sync_channel";

  const CAR_TYPES = {
    sedan: { label: "Sedan", desc: "4–5 chỗ gầm thấp", washPrice: 100000 },
    cuv: { label: "CUV", desc: "5 chỗ gầm cao nhỏ", washPrice: 100000 },
    suv: { label: "SUV", desc: "5–7 chỗ gầm cao", washPrice: 100000 },
    mpv: { label: "MPV", desc: "7 chỗ gia đình", washPrice: 120000 },
    pickup: { label: "Bán tải", desc: "Pickup thùng sau", washPrice: 120000 },
  };

  const DIVISION_CONTACTS = {
    overview: {
      name: "Nguyễn Thị Thuyên",
      phone: "0972219288",
      phoneDisplay: "0972.219.288",
      zaloLabel: "Zalo Thuyên",
      callLabel: "0972.219.288",
      hash: "#tong-quan",
    },
    "duc-hieu": {
      name: "Đức Hữu",
      phone: "0983678282",
      phoneDisplay: "0983.678.282",
      zaloLabel: "Zalo Đức Hữu",
      callLabel: "0983.678.282",
      hash: "#duc-hieu-auto",
    },
    "hoang-son": {
      name: "Nguyễn Thị Thuyên",
      phone: "0972219288",
      phoneDisplay: "0972.219.288",
      zaloLabel: "Zalo Thuyên",
      callLabel: "0972.219.288",
      hash: "#phu-tung-hoang-son",
    },
    "hoang-long": {
      name: "Hoàng Long Bơm Kim",
      phone: "0398533566",
      phoneDisplay: "0398.533.566",
      zaloLabel: "Zalo Hoàng Long",
      callLabel: "0398.533.566",
      hash: "#bom-kim-hoang-long",
    },
  };

  const DEFAULT_SERVICES = [
    {
      id: "wash",
      categoryLabel: "CHỦ LỰC #01 · ĐỨC HIẾU",
      name: "Rửa xe ô tô tiêu chuẩn",
      shortDesc: "Quy trình 6 bước chuẩn Detailing: bọt tuyết pH trung tính, xịt gầm, vệ sinh la-zăng, hút bụi & lau khô microfiber.",
      time: "~30 – 40 phút",
      prices: { sedan: 100000, cuv: 100000, suv: 100000, mpv: 120000, pickup: 120000 },
      items: [
        "Xịt áp lực gầm, hốc bánh và rửa mâm la-zăng bằng cọ mềm riêng",
        "Ủ bọt tuyết pH trung tính & rửa 2 xô tránh xước xoáy",
        "Thổi khô kẽ nước, lau bằng khăn microfiber chuyên dụng",
        "Hút bụi khoang nội thất, cốp sau & dưỡng bóng lốp xe",
      ],
      tiers: [
        { label: "Sedan / CUV / SUV", price: "100.000đ", highlight: true },
        { label: "MPV / Bán tải", price: "120.000đ", highlight: true },
      ],
      sortOrder: 1,
    },
    {
      id: "glass",
      categoryLabel: "BỔ SUNG AN TOÀN LÁI XE",
      name: "Tẩy ố kính & Phủ Nano kính lái",
      shortDesc: "Loại bỏ váng dầu, ố cặn canxi trên kính và phủ Nano tạo hiệu ứng trôi nước rõ tầm nhìn khi đi mưa.",
      time: "~60 – 90 phút",
      prices: { sedan: 350000, cuv: 380000, suv: 400000, mpv: 420000, pickup: 400000 },
      items: [
        "Tẩy sạch cặn canxi, ố mốc và màng dầu bám trên kính lái & kính sườn",
        "Phủ lớp Nano kính lái chống bám nước mưa, giảm chói đèn ngược chiều",
        "Kèm vệ sinh lưỡi gạt mưa giúp gạt êm, không kêu rít",
      ],
      tiers: [
        { label: "Tẩy ố kính lái + Phủ Nano", price: "350.000đ – 420.000đ" },
        { label: "Khử mùi diệt khuẩn Ozone cabin", price: "200.000đ" },
      ],
      sortOrder: 2,
    },
    {
      id: "interior",
      categoryLabel: "LÀM SẠCH CHUYÊN SÂU",
      name: "Vệ sinh nội thất / Khoang máy",
      shortDesc: "Làm sạch sâu ghế da/nỉ, trần xe, taplo, khử mùi ẩm mốc và vệ sinh khoang động cơ an toàn giắc điện.",
      time: "~2 – 4 giờ",
      prices: { sedan: 900000, cuv: 1000000, suv: 1100000, mpv: 1200000, pickup: 1200000 },
      items: [
        "Vệ sinh sâu ghế da/nỉ, trần, sàn, tapi cửa và khe gió điều hòa",
        "Dưỡng mềm da chống nứt nẻ & khử mùi diệt khuẩn không gian xe gia đình",
        "Che chắn kỹ cảm biến, vệ sinh khoang máy & dưỡng nhựa/cao su",
      ],
      tiers: [
        { label: "Vệ sinh khoang máy (từ)", price: "450.000đ" },
        { label: "Vệ sinh nội thất Sedan / CUV", price: "900.000đ – 1.000.000đ" },
        { label: "Vệ sinh nội thất SUV / MPV / Bán tải", price: "1.100.000đ – 1.200.000đ" },
      ],
      sortOrder: 3,
    },
    {
      id: "polish",
      categoryLabel: "PHỤC HỒI BỀ MẶT SƠN",
      name: "Đánh bóng hiệu chỉnh sơn xe",
      shortDesc: "Tẩy nhựa đường, bụi sắt và đánh bóng nhiều bước xóa xước xoáy, phục hồi độ bóng sâu như mới.",
      time: "~4 – 6 giờ",
      prices: { sedan: 1500000, cuv: 1650000, suv: 1800000, mpv: 1950000, pickup: 2000000 },
      items: [
        "Rửa chi tiết, tẩy nhựa đường & đất sét loại bỏ bụi sơn bám lâu ngày",
        "Đánh bóng hiệu chỉnh sơn 3 bước xóa xước dăm, xước xoáy, mờ đục",
        "Phủ lớp sáp dưỡng bóng bảo vệ bề mặt sơn hoàn thiện",
      ],
      tiers: [
        { label: "Sedan / CUV", price: "1.500.000đ – 1.650.000đ" },
        { label: "SUV / MPV / Bán tải", price: "1.800.000đ – 2.000.000đ" },
      ],
      sortOrder: 4,
    },
    {
      id: "ceramic",
      categoryLabel: "BẢO VỆ SƠN CAO CẤP",
      name: "Phủ Ceramic bảo vệ sơn",
      shortDesc: "Tạo lớp phủ gốm cứng bảo vệ sơn trước tia UV, mưa axit, tăng độ bóng gương & hiệu ứng lá sen chống bám nước.",
      time: "~1 – 1.5 ngày",
      prices: { sedan: 5500000, cuv: 6000000, suv: 6500000, mpv: 7000000, pickup: 7200000 },
      items: [
        "Bao gồm toàn bộ quy trình rửa chi tiết & đánh bóng hiệu chỉnh sơn",
        "Phủ Ceramic chính hãng giúp sơn bóng gương, hạn chế ố nước & bạc màu",
        "Sổ bảo hành & lịch kiểm tra bảo dưỡng lớp phủ định kỳ tại xưởng",
      ],
      tiers: [
        { label: "Sedan / CUV (từ)", price: "5.500.000đ" },
        { label: "SUV / MPV / Bán tải (từ)", price: "6.500.000đ" },
      ],
      sortOrder: 5,
    },
    {
      id: "film",
      categoryLabel: "CHỦ LỰC #02 · ĐỨC HIẾU",
      name: "Dán Film cách nhiệt / PPF",
      shortDesc: "Cách nhiệt chống nắng tối đa, cản 99% tia UV bảo vệ da và nội thất; dán PPF bảo vệ sơn khỏi đá văng trầy xước.",
      time: "~2 – 4 giờ (Film) · 1 – 2 ngày (PPF)",
      prices: { sedan: 4500000, cuv: 4800000, suv: 5200000, mpv: 5600000, pickup: 4800000 },
      items: [
        "Đo thông số cản nhiệt, cản tia UV trực tiếp bằng máy trước khi dán",
        "Thi công trong phòng kín sạch bụi, cắt & sấy form ôm khít mép kính",
        "Nhận dán PPF chi tiết (chén cửa, nội thất, đèn pha) hoặc full xe",
        "Bảo hành điện tử / phiếu bảo hành bong tróc, phồng rộp tại xưởng",
      ],
      tiers: [
        { label: "Film cách nhiệt Sedan / CUV (từ)", price: "4.500.000đ", highlight: true },
        { label: "Film cách nhiệt SUV / MPV (từ)", price: "5.200.000đ", highlight: true },
        { label: "Dán PPF bảo vệ chi tiết / Full xe", price: "Liên hệ báo giá" },
      ],
      sortOrder: 6,
    },
  ];

  const DEFAULT_PARTS = [
    { id: "hs1", name: "Lọc dầu động cơ Chính hãng (Spin-on Oil Filter)", code: "90915-YZZD2", price: 185000, stockQty: 24, category: "dong-co", status: "Sẵn hàng", compat: "Toyota Fortuner, Hilux, Innova, Land Cruiser", image: "./assets/parts-filter.jpg" },
    { id: "hs2", name: "Đĩa phanh trước tản nhiệt & má phanh gốm Ceramic", code: "HS-BRK-43512", price: 1450000, stockQty: 10, category: "phanh-gam", status: "Sẵn hàng", compat: "Mazda CX-5, Honda CR-V, Hyundai Tucson, SantaFe", image: "./assets/parts-brake.jpg" },
    { id: "hs3", name: "Kim phun dầu điện tử Common Rail Bosch (Mới / Bảo hành)", code: "0445110-CR", price: 4200000, stockQty: 8, category: "may-dau", status: "Sẵn hàng", compat: "Hyundai SantaFe, Porter H150, Kia Sorento, Ford Ranger", image: "./assets/diesel-injector.jpg" },
    { id: "hs4", name: "Van điều khiển áp suất bơm cao áp SCV Denso", code: "294200-0360", price: 1650000, stockQty: 14, category: "may-dau", status: "Sẵn hàng", compat: "Toyota Hilux, Fortuner 2.5/3.0, Mitsubishi Triton, Isuzu D-Max", image: "./assets/diesel-pump.jpg" },
    { id: "hs5", name: "Bugi Iridium Tough Denso (Bộ 4 cây chính hãng)", code: "DENSO-IK20TT", price: 880000, stockQty: 16, category: "dien-bugi", status: "Sẵn hàng", compat: "Toyota Vios, Camry, Honda City, Civic, Kia Morning/K3", image: "./assets/parts-filter.jpg" },
    { id: "hs6", name: "Má phanh trước Bosch QuietCast (Bộ 4 miếng)", code: "BOSCH-0986494", price: 780000, stockQty: 12, category: "phanh-gam", status: "Sẵn hàng", compat: "Hyundai Accent, i10, Kia Seltos, VinFast Fadil", image: "./assets/parts-brake.jpg" },
  ];

  const DEFAULT_CARE_PRODUCTS = [
    { id: "dh1", name: "Dung dịch rửa xe bọt tuyết pH trung tính 1L", category: "dung-dich", price: 160000, stockQty: 18, status: "Sẵn tại xưởng", desc: "An toàn cho mọi bề mặt sơn và lớp phủ Ceramic, tạo bọt dày giảm trầy xước khi tự rửa tại nhà." },
    { id: "dh2", name: "Chai xịt dưỡng bóng sơn nhanh Ceramic Spray", category: "dung-dich", price: 220000, stockQty: 15, status: "Sẵn tại xưởng", desc: "Xịt và lau sau khi rửa xe giúp bề mặt sơn bóng mịn, tạo hiệu ứng trôi nước tức thì." },
    { id: "dh3", name: "Dung dịch vệ sinh & dưỡng nội thất da 500ml", category: "dung-dich", price: 185000, stockQty: 12, status: "Sẵn tại xưởng", desc: "Làm sạch vết bẩn nhẹ trên ghế da, taplo và dưỡng mềm chống nứt nẻ dưới nắng nóng." },
    { id: "dh4", name: "Nước hoa ô tô kẹp cửa gió hương thanh mát", category: "phu-kien", price: 150000, stockQty: 20, status: "Sẵn tại xưởng", desc: "Thiết kế kim loại tối giản sang trọng, khử mùi dịu nhẹ dễ chịu cho cả gia đình." },
    { id: "dh5", name: "Bộ cần gạt mưa Silicone không xương (1 cặp)", category: "phu-kien", price: 240000, stockQty: 14, status: "Sẵn tại xưởng", desc: "Gạt êm không kêu rít, sạch nước mưa rõ tầm nhìn. Hỗ trợ lắp miễn phí tại xưởng." },
    { id: "dh6", name: "Bộ 3 khăn Microfiber lau xe không rụng lông", category: "dung-cu", price: 120000, stockQty: 30, status: "Sẵn tại xưởng", desc: "Sợi vải mềm mịn thấm hút gấp 7 lần, chia màu riêng biệt cho sơn, kính và nội thất." },
    { id: "dh7", name: "Bộ chổi cọ khe nội thất & găng tay rửa xe", category: "dung-cu", price: 145000, stockQty: 3, status: "Sắp hết hàng", desc: "Lông cọ siêu mềm làm sạch bụi khe gió điều hòa, nút bấm không gây trầy xước." },
    { id: "dh8", name: "Bọc vô lăng thể thao da Microfiber chỉ đỏ", category: "dung-cu", price: 290000, stockQty: 9, status: "Sẵn tại xưởng", desc: "Cầm chắc tay, thoáng khí chống mồ hôi, tăng điểm nhấn thể thao cho khoang lái." },
  ];

  const DIESEL_SYMPTOMS = {
    "hard-start": {
      title: "Khó nổ buổi sáng / Đề dai mới nổ",
      cause: "Thường do kim phun bị hở van hồi (dầu hồi quá nhiều làm tụt áp suất thanh Rail lúc khởi động), bơm cao áp yếu hoặc kẹt van điều tiết áp suất SCV/DRV.",
      action: "Hoàng Long sẽ kiểm tra áp suất Rail khi đề nổ bằng máy quét, sau đó tháo kim phun & bơm kiểm tra lưu lượng hồi trên băng thử điện tử để thay van hồi/căn chỉnh chính xác.",
    },
    smoke: {
      title: "Ra nhiều khói đen hoặc khói trắng khi đạp ga",
      cause: "Đầu béc kim phun bị đóng muội than, kim bị 'đái' (nhỏ giọt nhiên liệu) hoặc phun không tơi sương làm dầu cháy không hết trong buồng đốt.",
      action: "Tiến hành vệ sinh kim phun bằng sóng siêu âm phòng sạch, kiểm tra tia phun và thay đầu béc mới chuẩn Bosch/Denso/Delphi nếu lỗ phun đã mòn.",
    },
    knock: {
      title: "Động cơ rung giật, yếu máy, có tiếng gõ kim & hao dầu",
      cause: "Độ lệch lưu lượng phun giữa các xi-lanh vượt ngưỡng cho phép, kẹt ty kim hoặc sai lệch nhịp phun mồi (Pilot Injection).",
      action: "Tháo rời hiệu chỉnh shim cơ khí trên băng thử đạt đúng Test Plan hãng ở mọi dải tải, xuất mã IMA/QR Code mới và nạp lại vào ECU.",
    },
    "check-engine": {
      title: "Báo đèn Check Engine / Lỗi áp suất thanh Rail",
      cause: "Áp suất thực tế trong ống Rail không đạt hoặc vượt ngưỡng yêu cầu (mã lỗi P0087, P0088, P0093...) do van điều áp, cảm biến áp suất hoặc bơm cao áp sinh mạt sắt.",
      action: "Kiểm tra ngay dầu trong lọc nhiên liệu xem có mạt kim loại không, kiểm tra bơm CP3/CP4/HP3 trên băng test và súc rửa toàn bộ bình dầu + ống Rail nếu phát hiện nhiễm bẩn.",
    },
  };

  const CARE_CAT_NAMES = {
    "dung-dich": "Dung dịch",
    "phu-kien": "Phụ kiện",
    "dung-cu": "Dụng cụ trang trí & chăm sóc",
  };

  const PART_CAT_NAMES = {
    "dong-co": "Động cơ & Lọc",
    "phanh-gam": "Phanh & Gầm",
    "dien-bugi": "Điện & Bugi",
    "than-vo": "Thân vỏ & Đèn",
    "may-dau": "Phụ tùng máy dầu / Bơm kim",
  };

  const HL_CAT_NAMES = {
    "kim-phun": "Kim phun điện tử (Bosch / Denso / Delphi)",
    "bom-cao-ap": "Bơm cao áp (CP1 / CP3 / CP4 / HP3)",
    "van-cam-bien": "Van SCV / DRV & Cảm biến Rail",
    "dau-bec-gioang": "Đầu béc / Ty kim / Bộ gioăng phớt",
    "khac": "Phụ tùng & vật tư máy dầu khác",
  };

  const DEFAULT_HL_ITEMS = [
    {
      id: "hl_item_1",
      name: "Kim phun điện tử Bosch Common Rail 0445110",
      code: "HL-BOSCH-110",
      price: 3850000,
      stockQty: 6,
      category: "kim-phun",
      status: "Sẵn hàng",
      compat: "Hyundai Porter H150, Kia K200/K250, Santafe dầu",
      image: "./assets/diesel-injector.jpg",
    },
    {
      id: "hl_item_2",
      name: "Van điều áp bơm cao áp SCV Denso chính hãng",
      code: "HL-SCV-294200",
      price: 1650000,
      stockQty: 8,
      category: "van-cam-bien",
      status: "Sẵn hàng",
      compat: "Toyota Fortuner, Hilux, Mitsubishi Triton, Isuzu D-Max",
      image: "./assets/diesel-pump.jpg",
    },
    {
      id: "hl_item_3",
      name: "Đầu béc phun dầu DLLA150P2186 (Bosch)",
      code: "HL-DLLA-2186",
      price: 680000,
      stockQty: 12,
      category: "dau-bec-gioang",
      status: "Sẵn hàng",
      compat: "Xe tải nhẹ & bán tải máy dầu Common Rail",
      image: "./assets/diesel-injector.jpg",
    },
    {
      id: "hl_item_4",
      name: "Bộ gioăng phớt đại tu bơm cao áp CP3 / CP4",
      code: "HL-SEAL-CP34",
      price: 490000,
      stockQty: 10,
      category: "dau-bec-gioang",
      status: "Sẵn hàng",
      compat: "Bơm cao áp Bosch CP1, CP3, CP4",
      image: "./assets/diesel-pump.jpg",
    },
  ];

  // ================= LOCAL & BROADCAST HELPERS =================
  const memCache = new Map();

  function cloneValue(val) {
    if (typeof structuredClone === "function") {
      try {
        return structuredClone(val);
      } catch {
        // fallback below
      }
    }
    return JSON.parse(JSON.stringify(val));
  }

  function loadLocal(key, fallback) {
    if (memCache.has(key)) {
      return cloneValue(memCache.get(key));
    }
    try {
      const raw = localStorage.getItem(key);
      const parsed = raw ? JSON.parse(raw) : cloneValue(fallback);
      memCache.set(key, parsed);
      return cloneValue(parsed);
    } catch {
      return cloneValue(fallback);
    }
  }

  function saveLocal(key, data) {
    try {
      const serialized = JSON.stringify(data);
      localStorage.setItem(key, serialized);
      memCache.set(key, JSON.parse(serialized));
      return true;
    } catch {
      return false;
    }
  }

  const bc = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel(CHANNEL_NAME) : null;
  const listeners = new Set();

  function notifyChange(source = "local") {
    listeners.forEach((cb) => {
      try {
        cb(source);
      } catch {
        // ignore listener errors
      }
    });
  }

  function broadcastUpdate(topic) {
    bc?.postMessage({ topic, at: Date.now() });
    notifyChange("self");
  }

  if (bc) {
    bc.onmessage = () => {
      memCache.clear();
      notifyChange("broadcast");
    };
  }

  window.addEventListener("storage", (e) => {
    if (Object.values(STORAGE_KEYS).includes(e.key)) {
      memCache.delete(e.key);
      notifyChange("storage");
    }
  });

  // ================= CLOUD CONFIG & SUPABASE REST CLIENT =================
  function getCloudConfig() {
    const fileCfg = window.HLDH_SUPABASE_CONFIG || {};
    const override = loadLocal(STORAGE_KEYS.CLOUD_OVERRIDE, {});
    const url = (override.url || fileCfg.url || "").trim().replace(/\/+$/, "");
    const anonKey = (override.anonKey || fileCfg.anonKey || "").trim();
    return {
      url,
      anonKey,
      enabled: Boolean(url && anonKey),
      fromOverride: Boolean(override.url && override.anonKey),
    };
  }

  function saveCloudOverride(url, anonKey) {
    saveLocal(STORAGE_KEYS.CLOUD_OVERRIDE, {
      url: String(url || "").trim().replace(/\/+$/, ""),
      anonKey: String(anonKey || "").trim(),
    });
  }

  function getCloudSession() {
    const sess = loadLocal(STORAGE_KEYS.CLOUD_SESSION, null);
    return sess && sess.access_token ? sess : null;
  }

  function saveCloudSession(session) {
    if (!session) {
      try {
        localStorage.removeItem(STORAGE_KEYS.CLOUD_SESSION);
      } catch {
        // ignore
      }
      memCache.delete(STORAGE_KEYS.CLOUD_SESSION);
      return;
    }
    saveLocal(STORAGE_KEYS.CLOUD_SESSION, {
      access_token: session.access_token,
      refresh_token: session.refresh_token,
      expires_at: session.expires_at || Math.floor(Date.now() / 1000) + (session.expires_in || 3600),
      user: session.user ? { id: session.user.id, email: session.user.email, app_metadata: session.user.app_metadata } : null,
    });
  }

  async function ensureFreshToken() {
    const cfg = getCloudConfig();
    const sess = getCloudSession();
    if (!cfg.enabled || !sess) return null;

    const now = Math.floor(Date.now() / 1000);
    if (sess.expires_at && sess.expires_at - now > 60) {
      return sess.access_token;
    }
    if (!sess.refresh_token) return sess.access_token;

    try {
      const res = await fetch(`${cfg.url}/auth/v1/token?grant_type=refresh_token`, {
        method: "POST",
        headers: { apikey: cfg.anonKey, "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: sess.refresh_token }),
      });
      if (!res.ok) {
        saveCloudSession(null);
        return null;
      }
      const nextSess = await res.json();
      saveCloudSession(nextSess);
      return nextSess.access_token;
    } catch {
      return sess.access_token;
    }
  }

  async function signInCloud(email, password) {
    const cfg = getCloudConfig();
    if (!cfg.enabled) throw new Error("Chưa cấu hình Supabase URL và Publishable Key.");

    const res = await fetch(`${cfg.url}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: { apikey: cfg.anonKey, "Content-Type": "application/json" },
      body: JSON.stringify({ email: String(email || "").trim(), password: String(password || "") }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error_description || data.msg || `Đăng nhập thất bại (HTTP ${res.status})`);
    }
    saveCloudSession(data);
    return getCloudSession();
  }

  function signOutCloud() {
    saveCloudSession(null);
  }

  async function supaFetch(table, options = {}) {
    const cfg = getCloudConfig();
    if (!cfg.enabled) throw new Error("Cloud chưa được cấu hình");

    const { method = "GET", query = "", body = null, prefer = "return=representation", requireAuth = false } = options;
    const headers = {
      apikey: cfg.anonKey,
      "Content-Type": "application/json",
    };

    const token = await ensureFreshToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    } else if (requireAuth) {
      throw new Error("AUTH_REQUIRED");
    } else if (cfg.anonKey.startsWith("eyJ")) {
      headers.Authorization = `Bearer ${cfg.anonKey}`;
    }

    if (prefer && method !== "GET") headers.Prefer = prefer;

    const res = await fetch(`${cfg.url}/rest/v1/${table}${query}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });

    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      throw new Error(`Supabase HTTP ${res.status}: ${txt || res.statusText}`);
    }

    if (res.status === 204) return [];
    const text = await res.text();
    return text ? JSON.parse(text) : [];
  }

  async function tryCloudWrite(fn) {
    const cfg = getCloudConfig();
    if (!cfg.enabled) return { cloudSynced: false, reason: "local" };
    if (!getCloudSession()) return { cloudSynced: false, reason: "no_auth" };
    try {
      await fn();
      return { cloudSynced: true };
    } catch (err) {
      return { cloudSynced: false, reason: err.message };
    }
  }

  // Row Mappers (DB snake_case <-> JS camelCase)
  function mapPartFromDB(r) {
    return {
      id: r.id,
      name: r.name,
      code: r.code,
      price: Number(r.price) || 0,
      stockQty: Number(r.stock_qty) || 0,
      category: r.category || "dong-co",
      status: r.status || "Sẵn hàng",
      compat: r.compat || "",
      image: r.image || "./assets/parts-brake.jpg",
    };
  }

  function mapPartToDB(p) {
    return {
      id: p.id,
      name: p.name,
      code: p.code,
      price: Number(p.price) || 0,
      stock_qty: Number(p.stockQty) || 0,
      category: p.category || "dong-co",
      status: p.status || "Sẵn hàng",
      compat: p.compat || "",
      image: p.image || "./assets/parts-brake.jpg",
      updated_at: new Date().toISOString(),
    };
  }

  function mapCareFromDB(r) {
    return {
      id: r.id,
      name: r.name,
      category: r.category || "dung-dich",
      price: Number(r.price) || 0,
      stockQty: Number(r.stock_qty) || 0,
      status: r.status || "Sẵn tại xưởng",
      desc: r.description || "",
    };
  }

  function mapCareToDB(p) {
    return {
      id: p.id,
      name: p.name,
      category: p.category || "dung-dich",
      price: Number(p.price) || 0,
      stock_qty: Number(p.stockQty) || 0,
      status: p.status || "Sẵn tại xưởng",
      description: p.desc || "",
      updated_at: new Date().toISOString(),
    };
  }

  function mapServiceFromDB(r) {
    return {
      id: r.id,
      categoryLabel: r.category_label,
      name: r.name,
      shortDesc: r.short_desc || "",
      time: r.time_est || "",
      prices: r.prices_json || {},
      items: r.items_json || [],
      tiers: r.tiers_json || [],
      sortOrder: Number(r.sort_order) || 0,
    };
  }

  function mapServiceToDB(s) {
    return {
      id: s.id,
      category_label: s.categoryLabel,
      name: s.name,
      short_desc: s.shortDesc || "",
      time_est: s.time || "",
      prices_json: s.prices || {},
      items_json: s.items || [],
      tiers_json: s.tiers || [],
      sort_order: Number(s.sortOrder) || 0,
      updated_at: new Date().toISOString(),
    };
  }

  function mapTxFromDB(r) {
    return {
      id: r.id,
      txType: r.tx_type,
      division: r.division || "duc-hieu",
      itemId: r.item_id || "",
      itemCode: r.item_code || "",
      itemName: r.item_name,
      carType: r.car_type || "",
      quantity: Number(r.quantity) || 1,
      unitPrice: Number(r.unit_price) || 0,
      totalAmount: Number(r.total_amount) || 0,
      note: r.note || "",
      createdAt: r.created_at,
    };
  }

  function mapTxToDB(t) {
    return {
      id: t.id,
      tx_type: t.txType,
      division: t.division || "duc-hieu",
      item_id: t.itemId || "",
      item_code: t.itemCode || "",
      item_name: t.itemName,
      car_type: t.carType || "",
      quantity: Number(t.quantity) || 1,
      unit_price: Number(t.unitPrice) || 0,
      total_amount: Number(t.totalAmount) || 0,
      note: t.note || "",
      created_at: t.createdAt || new Date().toISOString(),
    };
  }

  // ================= PUBLIC STORE API =================
  const HLDHStore = {
    STORAGE_KEYS,
    CAR_TYPES,
    DIVISION_CONTACTS,
    DIESEL_SYMPTOMS,
    CARE_CAT_NAMES,
    PART_CAT_NAMES,
    HL_CAT_NAMES,
    DEFAULT_SERVICES,
    DEFAULT_PARTS,
    DEFAULT_HL_ITEMS,
    DEFAULT_CARE_PRODUCTS,

    getTheme() {
      try {
        return localStorage.getItem(STORAGE_KEYS.THEME) || "light";
      } catch {
        return "light";
      }
    },

    setTheme(theme) {
      const valid = theme === "dark" ? "dark" : "light";
      try {
        localStorage.setItem(STORAGE_KEYS.THEME, valid);
      } catch {
        // ignore
      }
      broadcastUpdate("theme");
      return valid;
    },

    getPin() {
      try {
        return localStorage.getItem(STORAGE_KEYS.PIN) || "2026";
      } catch {
        return "2026";
      }
    },

    setPin(newPin) {
      const clean = String(newPin || "").trim();
      if (clean.length < 4) return false;
      try {
        localStorage.setItem(STORAGE_KEYS.PIN, clean);
        return true;
      } catch {
        return false;
      }
    },

    getParts() { return loadLocal(STORAGE_KEYS.PARTS, DEFAULT_PARTS); },
    getHlItems() { return loadLocal(STORAGE_KEYS.HL_ITEMS, DEFAULT_HL_ITEMS); },
    getCareProducts() { return loadLocal(STORAGE_KEYS.CARE_PRODUCTS, DEFAULT_CARE_PRODUCTS); },
    getServices() {
      const list = loadLocal(STORAGE_KEYS.SERVICES, DEFAULT_SERVICES);
      return [...list].sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
    },
    getTransactions() { return loadLocal(STORAGE_KEYS.TRANSACTIONS, []); },

    getCloudConfig,
    saveCloudOverride,
    getCloudSession,
    signInCloud,
    signOutCloud,

    onUpdate(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },

    // Pull latest data from Supabase if Cloud is configured
    async syncFromCloud(options = { includeTransactions: false }) {
      const cfg = getCloudConfig();
      if (!cfg.enabled) return { synced: false, mode: "local" };

      const [partsRows, careRows, svcRows] = await Promise.all([
        supaFetch("hldh_parts", { query: "?select=*&order=updated_at.desc" }),
        supaFetch("hldh_care_products", { query: "?select=*&order=updated_at.desc" }),
        supaFetch("hldh_services", { query: "?select=*&order=sort_order.asc" }),
      ]);

      if (partsRows.length > 0 || localStorage.getItem(STORAGE_KEYS.PARTS) !== null) saveLocal(STORAGE_KEYS.PARTS, partsRows.map(mapPartFromDB));
      if (careRows.length > 0 || localStorage.getItem(STORAGE_KEYS.CARE_PRODUCTS) !== null) saveLocal(STORAGE_KEYS.CARE_PRODUCTS, careRows.map(mapCareFromDB));
      if (svcRows.length > 0 || localStorage.getItem(STORAGE_KEYS.SERVICES) !== null) saveLocal(STORAGE_KEYS.SERVICES, svcRows.map(mapServiceFromDB));

      if (options.includeTransactions && getCloudSession()) {
        const txRows = await supaFetch("hldh_transactions", { query: "?select=*&order=created_at.desc&limit=200", requireAuth: true });
        saveLocal(STORAGE_KEYS.TRANSACTIONS, txRows.map(mapTxFromDB));
        try {
          const hlRows = await supaFetch("hldh_hl_items", { query: "?select=*&order=updated_at.desc", requireAuth: true });
          if (hlRows.length > 0 || localStorage.getItem(STORAGE_KEYS.HL_ITEMS) !== null) {
            saveLocal(STORAGE_KEYS.HL_ITEMS, hlRows.map(mapPartFromDB));
          }
        } catch {
          // Gracefully keep local HL warehouse cache if table is unavailable
        }
      }

      notifyChange("cloud");
      return { synced: true, mode: "cloud" };
    },

    // Push all current local catalogs + transactions to Supabase (initial seed)
    async pushAllToCloud() {
      const cfg = getCloudConfig();
      if (!cfg.enabled) throw new Error("Chưa cấu hình Supabase URL và Publishable Key.");
      if (!getCloudSession()) throw new Error("Vui lòng đăng nhập Tài khoản Quản trị Supabase trước khi đẩy dữ liệu.");

      const parts = this.getParts().map(mapPartToDB);
      const hlItems = this.getHlItems().map(mapPartToDB);
      const care = this.getCareProducts().map(mapCareToDB);
      const svcs = this.getServices().map(mapServiceToDB);
      const txs = this.getTransactions().map(mapTxToDB);

      if (parts.length) {
        await supaFetch("hldh_parts", {
          method: "POST",
          query: "?on_conflict=id",
          prefer: "resolution=merge-duplicates",
          body: parts,
          requireAuth: true,
        });
      }
      if (hlItems.length) {
        try {
          await supaFetch("hldh_hl_items", {
            method: "POST",
            query: "?on_conflict=id",
            prefer: "resolution=merge-duplicates",
            body: hlItems,
            requireAuth: true,
          });
        } catch {
          // Ignore if hldh_hl_items unavailable
        }
      }
      if (care.length) {
        await supaFetch("hldh_care_products", {
          method: "POST",
          query: "?on_conflict=id",
          prefer: "resolution=merge-duplicates",
          body: care,
          requireAuth: true,
        });
      }
      if (svcs.length) {
        await supaFetch("hldh_services", {
          method: "POST",
          query: "?on_conflict=id",
          prefer: "resolution=merge-duplicates",
          body: svcs,
          requireAuth: true,
        });
      }
      if (txs.length) {
        await supaFetch("hldh_transactions", {
          method: "POST",
          query: "?on_conflict=id",
          prefer: "resolution=merge-duplicates",
          body: txs,
          requireAuth: true,
        });
      }
      return { parts: parts.length, hlItems: hlItems.length, care: care.length, services: svcs.length, transactions: txs.length };
    },

    // CRUD: Bơm Kim Hoàng Long Independent Warehouse Items
    async upsertHlItem(item) {
      const list = this.getHlItems();
      const idx = list.findIndex((p) => p.id === item.id);
      if (idx !== -1) list[idx] = item;
      else list.unshift(item);

      const saved = saveLocal(STORAGE_KEYS.HL_ITEMS, list);
      if (!saved) throw new Error("Bộ nhớ trình duyệt đầy, hãy chọn ảnh nhẹ hơn.");
      broadcastUpdate("hl_items");

      const sync = await tryCloudWrite(() =>
        supaFetch("hldh_hl_items", {
          method: "POST",
          query: "?on_conflict=id",
          prefer: "resolution=merge-duplicates",
          body: mapPartToDB(item),
          requireAuth: true,
        })
      );
      return { item, ...sync };
    },

    async deleteHlItem(id) {
      const list = this.getHlItems().filter((p) => p.id !== id);
      saveLocal(STORAGE_KEYS.HL_ITEMS, list);
      broadcastUpdate("hl_items");

      return tryCloudWrite(() =>
        supaFetch("hldh_hl_items", { method: "DELETE", query: `?id=eq.${encodeURIComponent(id)}`, requireAuth: true })
      );
    },

    async resetHlItems() {
      saveLocal(STORAGE_KEYS.HL_ITEMS, DEFAULT_HL_ITEMS);
      broadcastUpdate("hl_items");
      return tryCloudWrite(() =>
        supaFetch("hldh_hl_items", {
          method: "POST",
          query: "?on_conflict=id",
          prefer: "resolution=merge-duplicates",
          body: DEFAULT_HL_ITEMS.map(mapPartToDB),
          requireAuth: true,
        })
      );
    },

    // CRUD: Hoàng Sơn Parts
    async upsertPart(part) {
      const list = this.getParts();
      const idx = list.findIndex((p) => p.id === part.id);
      if (idx !== -1) list[idx] = part;
      else list.unshift(part);

      const saved = saveLocal(STORAGE_KEYS.PARTS, list);
      if (!saved) throw new Error("Bộ nhớ trình duyệt đầy, hãy chọn ảnh nhẹ hơn.");
      broadcastUpdate("parts");

      const sync = await tryCloudWrite(() =>
        supaFetch("hldh_parts", {
          method: "POST",
          query: "?on_conflict=id",
          prefer: "resolution=merge-duplicates",
          body: mapPartToDB(part),
          requireAuth: true,
        })
      );
      return { item: part, ...sync };
    },

    async deletePart(id) {
      const list = this.getParts().filter((p) => p.id !== id);
      saveLocal(STORAGE_KEYS.PARTS, list);
      broadcastUpdate("parts");

      return tryCloudWrite(() =>
        supaFetch("hldh_parts", { method: "DELETE", query: `?id=eq.${encodeURIComponent(id)}`, requireAuth: true })
      );
    },

    async resetParts() {
      saveLocal(STORAGE_KEYS.PARTS, DEFAULT_PARTS);
      broadcastUpdate("parts");
      return tryCloudWrite(() =>
        supaFetch("hldh_parts", {
          method: "POST",
          query: "?on_conflict=id",
          prefer: "resolution=merge-duplicates",
          body: DEFAULT_PARTS.map(mapPartToDB),
          requireAuth: true,
        })
      );
    },

    // CRUD: Đức Hiếu Care Products
    async upsertCareProduct(prod) {
      const list = this.getCareProducts();
      const idx = list.findIndex((p) => p.id === prod.id);
      if (idx !== -1) list[idx] = prod;
      else list.unshift(prod);

      saveLocal(STORAGE_KEYS.CARE_PRODUCTS, list);
      broadcastUpdate("care");

      const sync = await tryCloudWrite(() =>
        supaFetch("hldh_care_products", {
          method: "POST",
          query: "?on_conflict=id",
          prefer: "resolution=merge-duplicates",
          body: mapCareToDB(prod),
          requireAuth: true,
        })
      );
      return { item: prod, ...sync };
    },

    async deleteCareProduct(id) {
      const list = this.getCareProducts().filter((p) => p.id !== id);
      saveLocal(STORAGE_KEYS.CARE_PRODUCTS, list);
      broadcastUpdate("care");

      return tryCloudWrite(() =>
        supaFetch("hldh_care_products", { method: "DELETE", query: `?id=eq.${encodeURIComponent(id)}`, requireAuth: true })
      );
    },

    // CRUD: Services & Pricing
    async upsertService(svc) {
      const list = this.getServices();
      const idx = list.findIndex((s) => s.id === svc.id);
      if (idx !== -1) list[idx] = svc;
      else list.push(svc);

      saveLocal(STORAGE_KEYS.SERVICES, list);
      broadcastUpdate("services");

      const sync = await tryCloudWrite(() =>
        supaFetch("hldh_services", {
          method: "POST",
          query: "?on_conflict=id",
          prefer: "resolution=merge-duplicates",
          body: mapServiceToDB(svc),
          requireAuth: true,
        })
      );
      return { item: svc, ...sync };
    },

    async deleteService(id) {
      const list = this.getServices().filter((s) => s.id !== id);
      saveLocal(STORAGE_KEYS.SERVICES, list);
      broadcastUpdate("services");

      return tryCloudWrite(() =>
        supaFetch("hldh_services", { method: "DELETE", query: `?id=eq.${encodeURIComponent(id)}`, requireAuth: true })
      );
    },

    // Transactions: Wash / Import / Export (auto updates stock!)
    async recordTransaction(tx) {
      const list = this.getTransactions();
      const record = {
        id: tx.id || `${tx.txType}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        txType: tx.txType,
        division: tx.division || "duc-hieu",
        itemId: tx.itemId || "",
        itemCode: tx.itemCode || "",
        itemName: tx.itemName,
        carType: tx.carType || "",
        quantity: Math.max(1, Number(tx.quantity) || 1),
        unitPrice: Number(tx.unitPrice) || 0,
        totalAmount: (Number(tx.unitPrice) || 0) * Math.max(1, Number(tx.quantity) || 1),
        note: tx.note || "",
        createdAt: tx.createdAt || new Date().toISOString(),
      };

      list.unshift(record);
      saveLocal(STORAGE_KEYS.TRANSACTIONS, list);

      if ((record.txType === "import" || record.txType === "export") && record.itemId) {
        const delta = record.txType === "import" ? record.quantity : -record.quantity;
        if (record.division === "hoang-son") {
          const parts = this.getParts();
          const found = parts.find((x) => x.id === record.itemId);
          if (found) {
            const p = { ...found };
            p.stockQty = Math.max(0, (Number(p.stockQty) || 0) + delta);
            p.status = p.stockQty === 0 ? "Đặt hàng 1-2 ngày" : p.stockQty <= 2 ? "Sắp hết" : "Sẵn hàng";
            await this.upsertPart(p);
          }
        } else if (record.division === "hoang-long") {
          const hlList = this.getHlItems();
          const found = hlList.find((x) => x.id === record.itemId);
          if (found) {
            const p = { ...found };
            p.stockQty = Math.max(0, (Number(p.stockQty) || 0) + delta);
            p.status = p.stockQty === 0 ? "Đặt hàng 1-2 ngày" : p.stockQty <= 2 ? "Sắp hết" : "Sẵn hàng";
            await this.upsertHlItem(p);
          }
        } else if (record.division === "duc-hieu") {
          const prods = this.getCareProducts();
          const found = prods.find((x) => x.id === record.itemId);
          if (found) {
            const p = { ...found };
            p.stockQty = Math.max(0, (Number(p.stockQty) || 0) + delta);
            p.status = p.stockQty === 0 ? "Tạm hết hàng" : p.stockQty <= 3 ? "Sắp hết hàng" : "Sẵn tại xưởng";
            await this.upsertCareProduct(p);
          }
        }
      }

      broadcastUpdate("transactions");

      const sync = await tryCloudWrite(() =>
        supaFetch("hldh_transactions", { method: "POST", body: mapTxToDB(record), requireAuth: true })
      );
      return { item: record, ...sync };
    },

    async deleteTransaction(id, options = { revertStock: true }) {
      const currentList = this.getTransactions();
      const target = currentList.find((t) => t.id === id);
      const list = currentList.filter((t) => t.id !== id);
      saveLocal(STORAGE_KEYS.TRANSACTIONS, list);

      let stockReverted = false;
      if (options?.revertStock !== false && target && (target.txType === "import" || target.txType === "export") && target.itemId) {
        const revertDelta = target.txType === "import" ? -(Number(target.quantity) || 0) : Number(target.quantity) || 0;
        if (target.division === "hoang-son") {
          const found = this.getParts().find((x) => x.id === target.itemId);
          if (found) {
            const p = { ...found };
            p.stockQty = Math.max(0, (Number(p.stockQty) || 0) + revertDelta);
            p.status = p.stockQty === 0 ? "Đặt hàng 1-2 ngày" : p.stockQty <= 2 ? "Sắp hết" : "Sẵn hàng";
            await this.upsertPart(p);
            stockReverted = true;
          }
        } else if (target.division === "hoang-long") {
          const found = this.getHlItems().find((x) => x.id === target.itemId);
          if (found) {
            const p = { ...found };
            p.stockQty = Math.max(0, (Number(p.stockQty) || 0) + revertDelta);
            p.status = p.stockQty === 0 ? "Đặt hàng 1-2 ngày" : p.stockQty <= 2 ? "Sắp hết" : "Sẵn hàng";
            await this.upsertHlItem(p);
            stockReverted = true;
          }
        } else if (target.division === "duc-hieu") {
          const found = this.getCareProducts().find((x) => x.id === target.itemId);
          if (found) {
            const p = { ...found };
            p.stockQty = Math.max(0, (Number(p.stockQty) || 0) + revertDelta);
            p.status = p.stockQty === 0 ? "Tạm hết hàng" : p.stockQty <= 3 ? "Sắp hết hàng" : "Sẵn tại xưởng";
            await this.upsertCareProduct(p);
            stockReverted = true;
          }
        }
      }

      broadcastUpdate("transactions");

      const sync = await tryCloudWrite(() =>
        supaFetch("hldh_transactions", { method: "DELETE", query: `?id=eq.${encodeURIComponent(id)}`, requireAuth: true })
      );
      return { stockReverted, deleted: target || null, ...sync };
    },

    async clearTransactions(txType = null) {
      const next = txType ? this.getTransactions().filter((t) => t.txType !== txType) : [];
      saveLocal(STORAGE_KEYS.TRANSACTIONS, next);
      broadcastUpdate("transactions");

      const query = txType ? `?tx_type=eq.${encodeURIComponent(txType)}` : "?id=neq.__none__";
      return tryCloudWrite(() => supaFetch("hldh_transactions", { method: "DELETE", query, requireAuth: true }));
    },

    getGoogleSheetConfig() {
      const saved = loadLocal(STORAGE_KEYS.GSHEET_CONFIG, null) || {};
      return {
        webhookUrl: String(saved.webhookUrl || "").trim(),
        sheetUrl: String(saved.sheetUrl || "").trim(),
      };
    },

    saveGoogleSheetConfig(webhookUrl, sheetUrl) {
      const cleanWebhook = String(webhookUrl || "").trim();
      const cleanSheet = String(sheetUrl || "").trim();
      saveLocal(STORAGE_KEYS.GSHEET_CONFIG, { webhookUrl: cleanWebhook, sheetUrl: cleanSheet });
      return { webhookUrl: cleanWebhook, sheetUrl: cleanSheet };
    },

    async uploadPartImage(blob, originalName = "part.webp") {
      const cfg = getCloudConfig();
      if (!cfg.enabled) return { uploaded: false, reason: "local" };
      const token = await ensureFreshToken();
      if (!token) return { uploaded: false, reason: "no_auth" };

      const mime = blob?.type || "image/webp";
      const ext = mime.includes("webp") ? "webp" : mime.includes("png") ? "png" : "jpg";
      const slug = String(originalName || "part")
        .replace(/\.[^.]+$/, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 32) || "part";
      const objectPath = `${slug}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.${ext}`;

      try {
        const res = await fetch(`${cfg.url}/storage/v1/object/part-images/${objectPath}`, {
          method: "POST",
          headers: {
            apikey: cfg.anonKey,
            Authorization: `Bearer ${token}`,
            "Content-Type": mime,
            "x-upsert": "true",
          },
          body: blob,
        });
        if (!res.ok) {
          const txt = await res.text().catch(() => "");
          return { uploaded: false, reason: `HTTP ${res.status}: ${txt || res.statusText}` };
        }
        return {
          uploaded: true,
          publicUrl: `${cfg.url}/storage/v1/object/public/part-images/${objectPath}`,
        };
      } catch (err) {
        return { uploaded: false, reason: err.message };
      }
    },

    exportFullBackup() {
      return {
        exportedAt: new Date().toISOString(),
        company: "Công ty Cổ phần Hoàng Long Đức Hiếu",
        parts: this.getParts(),
        hlItems: this.getHlItems(),
        careProducts: this.getCareProducts(),
        services: this.getServices(),
        transactions: this.getTransactions(),
      };
    },

    async restoreFullBackup(payload) {
      if (!payload || typeof payload !== "object") throw new Error("Tệp sao lưu không hợp lệ.");
      if (Array.isArray(payload.parts)) saveLocal(STORAGE_KEYS.PARTS, payload.parts);
      if (Array.isArray(payload.hlItems)) saveLocal(STORAGE_KEYS.HL_ITEMS, payload.hlItems);
      if (Array.isArray(payload.careProducts)) saveLocal(STORAGE_KEYS.CARE_PRODUCTS, payload.careProducts);
      if (Array.isArray(payload.services)) saveLocal(STORAGE_KEYS.SERVICES, payload.services);
      if (Array.isArray(payload.transactions)) saveLocal(STORAGE_KEYS.TRANSACTIONS, payload.transactions);
      broadcastUpdate("restore");
      if (getCloudConfig().enabled) {
        await this.pushAllToCloud();
      }
    },
  };

  window.HLDHStore = HLDHStore;
})();
