/* Supabase storefront and admin integration for public.orders. */
(function () {
  "use strict";

  const SUPABASE_URL = "https://eedlpkrxndlhvzraevkc.supabase.co";
  const SUPABASE_ANON_KEY = "sb_publishable_fx7qBiPijwKVs8bJ2MQwXA_yBNee030";
  const ADMIN_EMAIL = "queensky0001@gmail.com";
  const $ = (id) => document.getElementById(id);
  const esc = (value) => String(value == null ? "" : value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]));
  const money = (value) => "Rp" + Number(value || 0).toLocaleString("id-ID");
  let clientPromise;
  let orders = [];
  let channel = null;
  let pollTimer = null;
  let orderLoadPromise = null;
  let ordersFetched = false;
  let adminStart = null;
  let admin = false;
  const filters = { status: "", method: "", day: "", sort: "new", view: "grid" };
  const states = ["Baru", "Diproses", "Selesai"];
  const PROOF_BUCKET = "order-proofs";
  const LEGACY_SYNC_KEY = "rm-storefront-cloud-v1";
  let storefrontWrite = Promise.resolve();
  let storefrontSyncError = null;

  function readLocalJson(key) {
    try {
      const value = localStorage.getItem(key);
      return value ? JSON.parse(value) : null;
    } catch (error) {
      console.warn("Could not read legacy storefront data:", key, error);
      return null;
    }
  }

  const legacyStorefront = {
    menu: readLocalJson("rm-menu"),
    vouchers: readLocalJson("rm-vouchers")
  };

  function normalizeMenu(value) {
    const menu = value && typeof value === "object" ? value : {};
    const objectOrEmpty = (item) => item && typeof item === "object" && !Array.isArray(item) ? item : {};
    return {
      add: Array.isArray(menu.add) ? menu.add : [],
      hide: objectOrEmpty(menu.hide),
      min: objectOrEmpty(menu.min),
      disc: objectOrEmpty(menu.disc)
    };
  }

  function normalizeStorefrontConfig(value) {
    const config = value && typeof value === "object" ? value : {};
    return {
      menu: normalizeMenu(config.menu),
      vouchers: Array.isArray(config.vouchers) ? config.vouchers : []
    };
  }

  function mergeLegacyMenu(remote, legacy) {
    const current = normalizeMenu(remote), previous = normalizeMenu(legacy);
    const additions = new Map();
    [...current.add, ...previous.add].forEach((item) => {
      if (item && item.id != null) additions.set(String(item.id), item);
    });
    return {
      add: Array.from(additions.values()),
      hide: { ...current.hide, ...previous.hide },
      min: { ...current.min, ...previous.min },
      disc: { ...current.disc, ...previous.disc }
    };
  }

  function mergeLegacyVouchers(remote, legacy) {
    const vouchers = new Map();
    [...(Array.isArray(remote) ? remote : []), ...(Array.isArray(legacy) ? legacy : [])].forEach((item) => {
      if (item && item.code) vouchers.set(String(item.code).replace(/\s+/g, "").toUpperCase(), item);
    });
    return Array.from(vouchers.values());
  }

  function applyStorefrontConfig(value) {
    const config = normalizeStorefrontConfig(value);
    if (typeof window.applyRemoteMenuState === "function") window.applyRemoteMenuState(config.menu);
    if (typeof window.applyRemoteVouchers === "function") window.applyRemoteVouchers(config.vouchers);
  }

  async function loadStorefrontConfig() {
    const { data, error } = await (await client()).rpc("get_storefront_config");
    if (error) throw error;
    if (!data) return null;
    const config = normalizeStorefrontConfig(data);
    if (!admin) applyStorefrontConfig(config);
    return config;
  }

  async function reloadStorefrontVouchers() {
    const { data, error } = await (await client()).rpc("get_storefront_config");
    if (error) throw error;
    const vouchers = normalizeStorefrontConfig(data).vouchers;
    if (typeof window.applyRemoteVouchers === "function") window.applyRemoteVouchers(vouchers);
    return vouchers;
  }

  async function persistStorefrontSection(section, value) {
    if (!admin) throw new Error("Admin sign-in is required to save storefront settings.");
    if (section !== "menu" && section !== "vouchers") throw new Error("Unsupported storefront settings section.");
    const snapshot = JSON.parse(JSON.stringify(value));
    const operation = storefrontWrite.then(async () => {
      const supabase = await client();
      const { data, error: readError } = await supabase.from("storefront_config").select("config").eq("id", "main").maybeSingle();
      if (readError) throw readError;
      const config = normalizeStorefrontConfig(data && data.config);
      config[section] = section === "menu" ? normalizeMenu(snapshot) : snapshot;
      const { error } = await supabase.from("storefront_config").upsert(
        { id: "main", config, updated_at: new Date().toISOString() },
        { onConflict: "id" }
      );
      if (error) throw error;
    });
    storefrontWrite = operation.catch(() => {});
    return operation;
  }

  async function migrateLegacyStorefrontConfig() {
    const supabase = await client();
    const { data, error } = await supabase.from("storefront_config").select("config").eq("id", "main").maybeSingle();
    if (error) throw error;
    let migrated = false;
    try { migrated = localStorage.getItem(LEGACY_SYNC_KEY) === "1"; }
    catch (storageError) { console.warn("Could not check legacy storefront migration state:", storageError); }
    let config = normalizeStorefrontConfig(data && data.config);
    if (!data || !migrated) {
      if (!migrated) {
        config.menu = mergeLegacyMenu(config.menu, legacyStorefront.menu);
        config.vouchers = mergeLegacyVouchers(config.vouchers, legacyStorefront.vouchers);
      }
      const { error: writeError } = await supabase.from("storefront_config").upsert(
        { id: "main", config, updated_at: new Date().toISOString() },
        { onConflict: "id" }
      );
      if (writeError) throw writeError;
      try { localStorage.setItem(LEGACY_SYNC_KEY, "1"); }
      catch (storageError) { console.warn("Could not mark legacy storefront data as migrated:", storageError); }
    }
    applyStorefrontConfig(config);
  }

  window.persistStorefrontSection = persistStorefrontSection;
  window.reloadStorefrontVouchers = reloadStorefrontVouchers;

  function client() {
    if (!clientPromise) clientPromise = new Promise((resolve, reject) => {
      if (window.supabase && window.supabase.createClient) return resolve(window.supabase);
      let script = document.getElementById("supabase-js-sdk");
      if (script) {
        script.addEventListener("load", () => window.supabase ? resolve(window.supabase) : reject(new Error("Supabase SDK tidak tersedia")), { once: true });
        script.addEventListener("error", () => reject(new Error("Supabase SDK gagal dimuat")), { once: true });
        return;
      }
      script = document.createElement("script");
      script.id = "supabase-js-sdk";
      script.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";
      script.crossOrigin = "anonymous";
      script.onload = () => window.supabase ? resolve(window.supabase) : reject(new Error("Supabase SDK tidak tersedia"));
      script.onerror = () => reject(new Error("Supabase SDK gagal dimuat"));
      document.head.appendChild(script);
    }).then((sdk) => sdk.createClient(SUPABASE_URL, SUPABASE_ANON_KEY));
    return clientPromise;
  }

  window.getSupabaseClient = client;
  window.isSupabaseAdmin = () => admin;
  window.getSupabaseOrderForJpg = (id) => {
    if (!admin) return null;
    const order = orders.find((item) => item.id === id);
    if (!order) return null;
    return {
      id: order.id,
      t: new Date(order.created_at).getTime(),
      nm: order.customer_name,
      hp: order.phone,
      md: order.pickup_method,
      py: order.payment_method,
      ad: order.location || order.address,
      nt: order.notes,
      items: order.items.map((item) => ({ n: item.name, q: item.quantity, p: item.price, ok: item.ready })),
      sum: order.total,
      st: order.status === "Baru" ? "Menunggu" : order.status
    };
  };

  function toast(message) {
    const node = $("toast");
    if (!node) return;
    node.textContent = message;
    node.classList.add("on");
    clearTimeout(node._supabaseTimer);
    node._supabaseTimer = setTimeout(() => node.classList.remove("on"), 2400);
  }

  function setAdminVisible(visible) {
    const login = $("login"), dash = $("dash");
    if (login) { login.hidden = visible; login.style.display = visible ? "none" : "grid"; }
    if (dash) { dash.hidden = !visible; dash.style.display = visible ? "block" : "none"; }
  }

  function gate() {
    setAdminVisible(admin);
    if (admin) renderOrders();
    else if ($("lgS")) $("lgS").textContent = "Masuk dengan akun admin untuk melihat pesanan dari Supabase.";
    if ($("lgT")) $("lgT").textContent = "Login Admin";
    if ($("lgBtn")) $("lgBtn").textContent = "Masuk";
    if ($("pw2w")) $("pw2w").hidden = true;
    if ($("rf")) $("rf").hidden = false;
  }

  window.gate = gate;
  window.drawO = renderOrders;

  // Phone number is intentionally optional and is not added to the checkout UI.
  function ensurePhoneField() { return; }

  function itemRows() {
    const rows = [];
    if (typeof cart === "undefined" || typeof find !== "function") return rows;
    Object.entries(cart).forEach(([id, quantity]) => {
      const product = find(id);
      if (!product || !Number(quantity)) return;
      const price = Number(product.price) || 0;
      rows.push({ name: product.name, quantity: Number(quantity), price, subtotal: price * Number(quantity), ready: false });
    });
    if ($("jk") && $("jk").checked) rows.push({ name: "Tambahan Jaskut Lantai ke Kulkas", quantity: 1, price: 90, subtotal: 90, ready: false });
    return rows;
  }

  function readCheckout() {
    const method = document.querySelector('input[name="md"]:checked');
    const payment = document.querySelector('input[name="py"]:checked');
    const addressField = $("ad");
    const accessLocation = addressField && !$("adw")?.hidden ? addressField.value.trim() : "";
    const rows = itemRows();
    const jaskutTotal = $("jk") && $("jk").checked ? 90 : 0;
    const fallbackCartTotal = rows.reduce((sum, item) => sum + item.subtotal, 0) - jaskutTotal;
    const cartTotal = typeof window.total === "function" ? Number(window.total()) : fallbackCartTotal;
    const total = cartTotal + jaskutTotal;
    return {
      customer_name: $("nm") ? $("nm").value.trim() : "",
      phone: null,
      pickup_method: method ? method.value : "Susun Lantai",
      payment_method: payment ? payment.value : "QRIS",
      location: accessLocation || null,
      address: null,
      notes: $("nt") ? $("nt").value.trim() || null : null,
      items: rows,
      total
    };
  }

  function newOrderId() {
    return "RM-" + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 7).toUpperCase();
  }

  async function submitCheckout() {
    const button = $("pay"), error = $("err"), order = readCheckout();
    if (!order.customer_name) {
      if (error) error.textContent = "Isi nama TikTok dulu.";
      return;
    }
    if (!order.items.length) { if (error) error.textContent = "Cart kosong. Tambahkan menu terlebih dahulu."; return; }
    if (order.pickup_method === "Akses Kulkas" && !order.location) {
      if (error) error.textContent = "Isi lokasi / detail akses.";
      return;
    }
    if (!Number.isSafeInteger(order.total) || order.total < 0) { if (error) error.textContent = "Total pesanan tidak valid."; return; }
    if (button) { button.disabled = true; button.textContent = "Mengirim..."; }
    try {
      const id = newOrderId();
      const payload = {
        id,
        created_at: new Date().toISOString(),
        customer_name: order.customer_name,
        phone: null,
        pickup_method: order.pickup_method,
        payment_method: order.payment_method,
        location: order.location,
        notes: order.notes,
        items: order.items,
        total: order.total,
        status: "Baru",
        address: order.address
      };
      const { error: insertError } = await (await client()).from("orders").insert(payload);
      if (insertError) throw insertError;
      const customer = order.customer_name;
      if (typeof cart !== "undefined") { cart = {}; if (typeof upd === "function") upd(); }
      const box = $("coBox");
      if (box) {
        box.innerHTML = '<button class="x" aria-label="Tutup">×</button><div style="text-align:center"><div style="font-size:64px">🎂</div><h3 style="font-size:28px">Pesanan diterima!</h3><p>Terima kasih, ' + esc(customer) + '.</p><p>Kode pesanan: <b class="copyid" role="button" tabindex="0" title="Klik untuk menyalin" data-copy="' + esc(id) + '">' + esc(id) + '</b></p><p class="copyhint">Ketuk ID untuk menyalin.</p><button class="pill" id="supabaseDone">Kembali ke menu</button></div>';
        box.querySelector(".x").onclick = () => { const modal = $("co"); if (modal) modal.classList.remove("on"); };
        $("supabaseDone").onclick = () => { const modal = $("co"); if (modal) modal.classList.remove("on"); if (location.hash !== "#top") location.hash = "top"; };
      }
      orders.unshift(payload);
      toast("Pesanan tersimpan di Supabase.");
    } catch (err) {
      if (button) { button.disabled = false; button.textContent = "Buat pesanan"; }
      if (error) error.textContent = "Pesanan gagal disimpan. Periksa koneksi atau hubungi admin.";
      console.error("Supabase checkout error:", err);
    }
  }

  function orderItems(order) {
    if (Array.isArray(order.items)) return order.items.map((item) => {
      if (typeof item === "string") return { name: item, quantity: 1, price: 0, ready: false };
      const quantity = Number(item.quantity ?? item.q ?? 1) || 1;
      const priceValue = item.price ?? item.p ?? item.unit_price ?? 0;
      const price = Number(String(priceValue).replace(/[^0-9]/g, "")) || 0;
      return { name: String(item.name ?? item.n ?? item.description ?? "Menu"), quantity, price, subtotal: Number(item.subtotal) || price * quantity, ready: Boolean(item.ready ?? item.ok) };
    });
    if (order.items && typeof order.items === "object") return Object.entries(order.items).map(([name, value]) => ({ name, quantity: Number(value) || 1, price: 0, subtotal: 0, ready: false }));
    return [];
  }

  function normalize(order) {
    return {
      id: String(order.id || ""),
      created_at: order.created_at || new Date().toISOString(),
      customer_name: String(order.customer_name || ""),
      phone: String(order.phone || ""),
      pickup_method: String(order.pickup_method || ""),
      payment_method: String(order.payment_method || ""),
      location: order.location || "",
      notes: order.notes || "",
      items: orderItems(order),
      total: Number(order.total) || 0,
      status: String(order.status || "Baru"),
      address: order.address || ""
    };
  }

    async function trackOrderById(id) {
    const { data, error } = await (await client()).rpc("track_order", { p_order_id: id });
    if (error) throw error;
    return data ? normalize(data) : null;
  }

  window.trackOrderById = trackOrderById;

  function statusClass(status) { return status === "Baru" ? "s1" : status === "Diproses" ? "s2" : "s3"; }
  function dateLabel(value, detailed) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "Waktu tidak tersedia" : date.toLocaleString("id-ID", detailed ? {} : { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  }
  function itemSummary(order) { return order.items.map((item) => item.quantity + "× " + item.name).join("; "); }
  function filteredOrders() {
    const query = $("oq") ? $("oq").value.trim().toLowerCase() : "";
    const dayStart = new Date(); dayStart.setHours(0, 0, 0, 0);
    const sevenDays = Date.now() - 7 * 24 * 60 * 60 * 1000;
    return orders.filter((o) => {
      const haystack = [o.id, o.customer_name, o.phone, o.pickup_method, o.payment_method, o.location, o.notes, JSON.stringify(o.items)].join(" ").toLowerCase();
      const date = new Date(o.created_at).getTime();
      return (!filters.status || o.status === filters.status) && (!filters.method || o.pickup_method === filters.method) && (!filters.day || (filters.day === "today" ? date >= dayStart.getTime() : date >= sevenDays)) && haystack.includes(query);
    }).sort((a, b) => filters.sort === "old" ? new Date(a.created_at) - new Date(b.created_at) : filters.sort === "hi" ? b.total - a.total : filters.sort === "lo" ? a.total - b.total : new Date(b.created_at) - new Date(a.created_at));
  }

  function renderOrders() {
    if (!admin || !$("olist")) return;
    const list = $("olist"), stats = $("stats"), visible = filteredOrders();
    const count = (status) => orders.filter((o) => o.status === status).length;
    if (stats) stats.innerHTML = '<div class="sc"><span>📦</span><b>' + orders.length + '</b><small>pesanan</small></div><div class="sc"><span>💰</span><b>' + money(orders.reduce((sum, o) => sum + o.total, 0)) + '</b><small>total</small></div>';
    if ($("fSt")) $("fSt").innerHTML = ["", ...states].map((s) => '<button data-supa-filter="status" data-value="' + esc(s) + '" aria-pressed="' + (filters.status === s) + '">' + (s || "Semua") + ' ' + (s ? count(s) : orders.length) + '</button>').join("");
    document.querySelectorAll("[data-vw]").forEach((button) => button.setAttribute("aria-pressed", button.dataset.vw === filters.view));
    if ($("fc")) $("fc").textContent = 'Tampil ' + visible.length + ' · ' + money(visible.reduce((sum, o) => sum + o.total, 0));
    const actions = (o) => '<span class="oa"><select class="ss ' + statusClass(o.status) + '" data-supa-status="' + esc(o.id) + '" aria-label="Status ' + esc(o.id) + '">' + states.map((s) => '<option value="' + esc(s) + '"' + (s === o.status ? ' selected' : '') + '>' + esc(s) + '</option>').join("") + '</select><button class="ib mi" data-supa-action="preview" data-id="' + esc(o.id) + '" aria-label="Detail pesanan" title="Detail">👁</button><button class="ib mi" data-supa-action="copy" data-id="' + esc(o.id) + '" aria-label="Salin" title="Salin">⧉</button><button class="ib mi" data-supa-action="delete" data-id="' + esc(o.id) + '" aria-label="Hapus" title="Hapus">🗑</button></span>';
    const card = (o) => '<article class="gc"><div class="t"><b class="oid copyid" role="button" tabindex="0" data-copy="' + esc(o.id) + '" title="Klik untuk menyalin">' + esc(o.id) + '</b><span class="st ' + statusClass(o.status) + '">' + esc(o.status) + '</span></div><b>' + esc(o.customer_name) + '</b><small>' + esc(dateLabel(o.created_at, false)) + ' · ' + esc(o.pickup_method) + '</small><div class="chips">' + o.items.slice(0, 3).map((i) => '<span>' + i.quantity + '× ' + esc(i.name) + '</span>').join("") + (o.items.length > 3 ? '<span>+' + (o.items.length - 3) + '</span>' : '') + '</div><div class="t"><b>' + money(o.total) + '</b>' + actions(o) + '</div></article>';
    let html;
    if (!visible.length) html = '<p class="sub">' + (orders.length ? 'Tidak ada pesanan yang cocok.' : 'Belum ada pesanan di Supabase.') + '</p>';
    else if (filters.view === "list") html = visible.map((o) => '<div class="lr"><b class="oid copyid" role="button" tabindex="0" data-copy="' + esc(o.id) + '" title="Klik untuk menyalin">' + esc(o.id) + '</b><span><b>' + esc(o.customer_name) + '</b> <small class="md">' + esc(o.pickup_method) + '</small></span><span class="it" title="' + esc(itemSummary(o)) + '">' + esc(itemSummary(o)) + '</span><b>' + money(o.total) + '</b><span class="st ' + statusClass(o.status) + '">' + esc(o.status) + '</span>' + actions(o) + '</div>').join("");
    else if (filters.view === "table") html = '<div style="overflow:auto"><table class="tb"><thead><tr><th>ID</th><th>Waktu</th><th>TikTok</th><th>Pesanan</th><th>Metode</th><th>Total</th><th>Status &amp; aksi</th></tr></thead><tbody>' + visible.map((o) => '<tr><td><b class="oid copyid" role="button" tabindex="0" data-copy="' + esc(o.id) + '" title="Klik untuk menyalin">' + esc(o.id) + '</b></td><td>' + esc(dateLabel(o.created_at, false)) + '</td><td>' + esc(o.customer_name) + '<br><small>' + esc(o.phone) + '</small></td><td>' + esc(itemSummary(o)) + '</td><td>' + esc(o.pickup_method) + ' · ' + esc(o.payment_method) + '</td><td><b>' + money(o.total) + '</b></td><td>' + actions(o) + '</td></tr>').join("") + '</tbody></table></div>';
    else html = '<div class="og2">' + visible.map(card).join("") + '</div>';
    list.innerHTML = html;
  }

  function showPreview(id) {
    const o = orders.find((order) => order.id === id);
    if (!o || !$("pvBox") || !$("pv")) return;
    $("pvBox").innerHTML = '<button class="x" aria-label="Tutup">×</button><h3 style="font-size:30px">' + esc(o.id) + '</h3><p class="pvm">' + esc(dateLabel(o.created_at, true)) + '</p><div class="pvs"><select class="ss ' + statusClass(o.status) + '" data-supa-status="' + esc(o.id) + '" aria-label="Status pesanan">' + states.map((s) => '<option value="' + esc(s) + '"' + (s === o.status ? ' selected' : '') + '>' + esc(s) + '</option>').join("") + '</select></div><h4>Data pelanggan</h4><dl class="pvd"><dt>TikTok</dt><dd>' + esc(o.customer_name) + '</dd><dt>No. HP</dt><dd>' + esc(o.phone || "-") + '</dd><dt>Pengambilan</dt><dd>' + esc(o.pickup_method) + '</dd><dt>Pembayaran</dt><dd>' + esc(o.payment_method) + '</dd>' + (o.location ? '<dt>Lokasi</dt><dd>' + esc(o.location) + '</dd>' : '') + (o.address ? '<dt>Alamat</dt><dd>' + esc(o.address) + '</dd>' : '') + (o.notes ? '<dt>Catatan</dt><dd>' + esc(o.notes) + '</dd>' : '') + '</dl><h4>Isi pesanan</h4><div class="pvi">' + o.items.map((item, index) => '<label class="pvr' + (item.ready ? ' ok' : '') + '"><input type="checkbox" data-supa-ready="' + esc(o.id) + '" data-index="' + index + '"' + (item.ready ? ' checked' : '') + '><span>' + item.quantity + '× ' + esc(item.name) + '</span><b>' + money(item.subtotal) + '</b></label>').join("") + '</div><div class="tot"><span>Total</span><span>' + money(o.total) + '</span></div><p class="pva"><button class="pill out" data-supa-action="copy" data-id="' + esc(o.id) + '">Salin pesanan</button></p>';
    $("pvBox").querySelector(".x").onclick = () => $("pv").classList.remove("on");
    $("pv").classList.add("on");
  }

  function showRecap() {
    const active = orders.filter((o) => o.status !== "Selesai"), remaining = new Map();
    active.forEach((o) => o.items.forEach((item) => { if (!item.ready) remaining.set(item.name, (remaining.get(item.name) || 0) + item.quantity); }));
    if (!$("pvBox") || !$("pv")) return;
    $("pvBox").innerHTML = '<button class="x" aria-label="Tutup">×</button><h3 style="font-size:30px">Rekap pesanan</h3><p class="pvm">' + active.length + ' pesanan aktif · ' + money(active.reduce((sum, o) => sum + o.total, 0)) + '</p><h4>Menu yang perlu disiapkan</h4>' + (remaining.size ? Array.from(remaining.entries()).sort((a, b) => b[1] - a[1]).map(([name, quantity]) => '<div class="ci"><span>' + esc(name) + '</span><b>' + quantity + '×</b></div>').join("") : '<p>Semua menu sudah siap.</p>');
    $("pvBox").querySelector(".x").onclick = () => $("pv").classList.remove("on");
    $("pv").classList.add("on");
  }

  async function refreshOrders() {
    if (location.hash !== "#orders" || !admin) return;
    if (orderLoadPromise) return orderLoadPromise;
    orderLoadPromise = (async () => {
      try {
        const { data, error } = await (await client()).from("orders").select("*").order("created_at", { ascending: false });
        if (error) throw error;
        orders = (data || []).map(normalize);
        ordersFetched = true;
        renderOrders();
      } catch (error) {
        ordersFetched = false;
        console.error("Supabase order fetch error:", error);
        if ($("olist")) $("olist").innerHTML = '<p class="sub">Pesanan gagal dimuat dari Supabase. Periksa koneksi dan izin Admin.</p>';
      } finally {
        orderLoadPromise = null;
      }
    })();
    return orderLoadPromise;
  }

  window.listSupabaseOrdersForPhotos = async () => {
    if (!admin) throw new Error("Admin sign-in is required to list orders.");
    await refreshOrders();
    if (!ordersFetched) throw new Error("Supabase orders are not available.");
    return orders.map((order) => ({
      id: order.id,
      nm: order.customer_name,
      st: order.status,
      created_at: order.created_at
    }));
  };

  window.listOrderProofs = async () => {
    if (!admin) throw new Error("Admin sign-in is required to list order proofs.");
    const supabase = await client();
    const { data, error } = await supabase.from("order_proofs").select("order_id,object_path,updated_at");
    if (error) throw error;
    return (data || []).map((proof) => ({
      id: String(proof.order_id),
      path: proof.object_path,
      url: supabase.storage.from(PROOF_BUCKET).getPublicUrl(proof.object_path).data.publicUrl,
      updated_at: proof.updated_at
    }));
  };

  window.uploadOrderProof = async (id, blob) => {
    if (!admin) throw new Error("Admin sign-in is required to upload a proof.");
    if (!(blob instanceof Blob) || blob.type !== "image/jpeg" || blob.size > 3145728) {
      throw new Error("Proof must be a JPEG image no larger than 3 MB.");
    }
    await refreshOrders();
    const order = orders.find((item) => item.id === String(id));
    if (!order || order.status !== "Selesai") throw new Error("Foto bukti hanya dapat diunggah untuk pesanan Selesai.");
    const supabase = await client();
    const { data: previous, error: previousError } = await supabase.from("order_proofs").select("object_path").eq("order_id", order.id).maybeSingle();
    if (previousError) throw previousError;
    const filename = crypto.randomUUID() + ".jpg";
    const path = order.id.replace(/[^A-Za-z0-9_-]/g, "_") + "/" + filename;
    const { error: uploadError } = await supabase.storage.from(PROOF_BUCKET).upload(path, blob, {
      contentType: "image/jpeg",
      cacheControl: "3600",
      upsert: false
    });
    if (uploadError) throw uploadError;
    const { error: saveError } = await supabase.from("order_proofs").upsert(
      { order_id: order.id, object_path: path, updated_at: new Date().toISOString() },
      { onConflict: "order_id" }
    );
    if (saveError) {
      const { error: cleanupError } = await supabase.storage.from(PROOF_BUCKET).remove([path]);
      if (cleanupError) console.error("Could not remove an unlinked order proof:", cleanupError);
      throw saveError;
    }
    let cleanupWarning = false;
    if (previous && previous.object_path && previous.object_path !== path) {
      const { error: cleanupError } = await supabase.storage.from(PROOF_BUCKET).remove([previous.object_path]);
      if (cleanupError) {
        console.error("Could not remove replaced order proof:", cleanupError);
        cleanupWarning = true;
      }
    }
    return {
      url: supabase.storage.from(PROOF_BUCKET).getPublicUrl(path).data.publicUrl,
      cleanupWarning
    };
  };

  window.deleteOrderProof = async (id) => {
    if (!admin) throw new Error("Admin sign-in is required to delete a proof.");
    const supabase = await client();
    const orderId = String(id);
    const { data, error } = await supabase.from("order_proofs").select("object_path").eq("order_id", orderId).maybeSingle();
    if (error) throw error;
    if (!data) return;
    const { error: rowError } = await supabase.from("order_proofs").delete().eq("order_id", orderId);
    if (rowError) throw rowError;
    const { error: storageError } = await supabase.storage.from(PROOF_BUCKET).remove([data.object_path]);
    if (storageError) {
      console.error("Could not remove unlinked order proof:", storageError);
      return { cleanupWarning: true };
    }
    return { cleanupWarning: false };
  };

  window.getOrderProofUrl = async (id) => {
    const supabase = await client();
    const { data, error } = await supabase.rpc("get_order_proof_path", { p_order_id: String(id) });
    if (error) throw error;
    return data ? supabase.storage.from(PROOF_BUCKET).getPublicUrl(data).data.publicUrl : null;
  };
  function ensurePolling(interval) { if (!pollTimer) pollTimer = setInterval(refreshOrders, interval); }
  function stopAdminUpdates() {
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
    const oldChannel = channel; channel = null; adminStart = null;
    if (oldChannel && clientPromise) clientPromise.then((supabase) => supabase.removeChannel(oldChannel)).catch(() => {});
  }

  async function syncAdminRoute() {
    if (location.hash !== "#orders") {
      stopAdminUpdates();
      admin = false;
      setAdminVisible(false);
      return;
    }
    try {
      const supabase = await client();
      const { data, error } = await supabase.auth.getSession();
      if (error) throw error;
      const user = data.session && data.session.user;
      admin = Boolean(user && user.email === ADMIN_EMAIL);
      if (!admin) { setAdminVisible(false); if (user) await supabase.auth.signOut(); return; }
      try {
        await migrateLegacyStorefrontConfig();
        storefrontSyncError = null;
      } catch (error) {
        storefrontSyncError = error;
        console.error("Supabase storefront migration error:", error);
        toast("Login berhasil, tetapi sinkron menu/diskon gagal. Jalankan SQL fitur Supabase.");
      }
      setAdminVisible(true);
      await refreshOrders();
      if (!channel) {
        channel = supabase.channel("admin-orders-live")
          .on("postgres_changes", { event: "*", schema: "public", table: "orders" }, refreshOrders)
          .subscribe((status) => {
            if (status === "SUBSCRIBED") ensurePolling(30000);
            else if (["CHANNEL_ERROR", "TIMED_OUT", "CLOSED"].includes(status)) ensurePolling(10000);
          });
      }
      ensurePolling(30000);
    } catch (error) {
      admin = false;
      setAdminVisible(false);
      if ($("lgE")) $("lgE").textContent = "Tidak dapat menghubungi Supabase. Coba muat ulang halaman.";
      console.error("Supabase admin startup error:", error);
    }
  }

  async function loginAdmin() {
    const password = $("pw") ? $("pw").value : "";
    if (!password) { if ($("lgE")) $("lgE").textContent = "Masukkan password Admin."; return; }
    if ($("lgE")) $("lgE").textContent = "";
    if ($("lgBtn")) { $("lgBtn").disabled = true; $("lgBtn").textContent = "Memeriksa…"; }
    try {
      const { data, error } = await (await client()).auth.signInWithPassword({ email: ADMIN_EMAIL, password });
      if (error || !data.session || data.session.user.email !== ADMIN_EMAIL) throw error || new Error("Akun ini tidak diizinkan.");
      admin = true;
      if ($("pw")) $("pw").value = "";
      setAdminVisible(true);
      await syncAdminRoute();
      if (!storefrontSyncError) toast("Login Admin berhasil.");
    } catch (error) {
      if ($("lgE")) $("lgE").textContent = "Login gagal. Periksa password Admin dan coba lagi.";
      console.error("Supabase admin login error:", error);
    } finally { if ($("lgBtn")) { $("lgBtn").disabled = false; $("lgBtn").textContent = "Masuk"; } }
  }

  async function updateOrder(id, patch) {
    const { error } = await (await client()).from("orders").update(patch).eq("id", id);
    if (error) throw error;
    const order = orders.find((item) => item.id === id);
    if (order) Object.assign(order, patch, patch.items ? { items: orderItems({ items: patch.items }) } : {});
    renderOrders();
    if ($("pv") && $("pv").classList.contains("on")) showPreview(id);
  }
  async function deleteOrder(id, button) {
    if (!button.dataset.confirmed) { button.dataset.confirmed = "1"; button.title = "Klik lagi untuk menghapus"; toast("Klik tombol hapus sekali lagi untuk konfirmasi."); return; }
    const { error } = await (await client()).from("orders").delete().eq("id", id);
    if (error) { toast("Gagal menghapus pesanan."); console.error(error); return; }
    orders = orders.filter((order) => order.id !== id);
    renderOrders();
    toast("Pesanan dihapus dari Supabase.");
  }

  async function copyOrder(id) {
    const order = orders.find((item) => item.id === id);
    if (!order) return;
    const text = [order.id, "TikTok: " + order.customer_name, order.phone ? "HP: " + order.phone : "", order.pickup_method + " · " + order.payment_method, order.location ? "Lokasi: " + order.location : "", ...order.items.map((item) => item.quantity + "× " + item.name), "Total: " + money(order.total), "Status: " + order.status].filter(Boolean).join("\n");
    try { await navigator.clipboard.writeText(text); toast("Pesanan disalin."); }
    catch (_) { toast("Clipboard tidak tersedia di browser ini."); }
  }

  function exportCsv() {
    const quote = (value) => '"' + String(value == null ? "" : value).replace(/"/g, '""') + '"';
    const rows = [["ID", "Waktu", "Nama TikTok", "No. HP", "Metode", "Pembayaran", "Lokasi", "Catatan", "Pesanan", "Total", "Status"], ...filteredOrders().map((o) => [o.id, dateLabel(o.created_at, true), o.customer_name, o.phone, o.pickup_method, o.payment_method, o.location, o.notes, itemSummary(o), o.total, o.status])];
    navigator.clipboard.writeText(rows.map((row) => row.map(quote).join(",")).join("\n")).then(() => toast("CSV disalin."), () => toast("Tidak dapat menyalin CSV."));
  }

  document.addEventListener("click", async (event) => {
    const target = event.target;
    const button = target && target.closest ? target.closest("button,[data-supa-action]") : null;
    if (target && target.closest && target.closest("#pay")) { event.preventDefault(); event.stopImmediatePropagation(); await submitCheckout(); return; }
    if (target && target.closest && target.closest("#lgBtn")) { event.preventDefault(); event.stopImmediatePropagation(); await loginAdmin(); return; }
    if (target && target.closest && target.closest("#lo")) {
      event.preventDefault(); event.stopImmediatePropagation();
      try { stopAdminUpdates(); await (await client()).auth.signOut(); admin = false; setAdminVisible(false); toast("Logout berhasil."); }
      catch (error) { toast("Logout gagal."); console.error(error); }
      return;
    }
    if (target && target.closest && target.closest("#rf")) { event.preventDefault(); event.stopImmediatePropagation(); await refreshOrders(); toast("Pesanan dimuat ulang."); return; }
    if (target && target.closest && target.closest("#csv")) { event.preventDefault(); event.stopImmediatePropagation(); exportCsv(); return; }
    if (target && target.closest && target.closest("#rk")) { event.preventDefault(); event.stopImmediatePropagation(); showRecap(); return; }
    if (button && button.dataset.supaAction) {
      event.preventDefault(); event.stopImmediatePropagation();
      const id = button.dataset.id;
      if (button.dataset.supaAction === "preview") showPreview(id);
      else if (button.dataset.supaAction === "copy") await copyOrder(id);
      else if (button.dataset.supaAction === "delete") await deleteOrder(id, button);
      return;
    }
    if (button && button.dataset.o) { event.preventDefault(); event.stopImmediatePropagation(); if (button.dataset.o === "pv") showPreview(button.dataset.id); return; }
    if (button && (button.dataset.f || button.dataset.vw)) { event.preventDefault(); event.stopImmediatePropagation(); return; }
    if (target && target.classList && target.classList.contains("ov") && target.id === "pv") target.classList.remove("on");
  }, true);

  document.addEventListener("change", async (event) => {
    const target = event.target;
    if (!target || !target.matches) return;
    if (target.matches("[data-supa-status]")) {
      event.stopImmediatePropagation();
      try { await updateOrder(target.dataset.supaStatus, { status: target.value }); toast("Status tersimpan."); }
      catch (error) { toast("Status gagal disimpan."); console.error(error); await refreshOrders(); }
      return;
    }
    if (target.matches("[data-supa-ready]")) {
      event.stopImmediatePropagation();
      const order = orders.find((item) => item.id === target.dataset.supaReady);
      if (!order) return;
      const items = order.items.map((item, index) => ({ name: item.name, quantity: item.quantity, price: item.price, subtotal: item.subtotal, ready: index === Number(target.dataset.index) ? target.checked : item.ready }));
      try { await updateOrder(order.id, { items }); toast("Checklist tersimpan."); }
      catch (error) { toast("Checklist gagal disimpan."); console.error(error); await refreshOrders(); }
      return;
    }
    if (target.id === "fMd") { event.stopImmediatePropagation(); filters.method = target.value; renderOrders(); }
    if (target.id === "fDay") { event.stopImmediatePropagation(); filters.day = target.value; renderOrders(); }
    if (target.id === "fSort") { event.stopImmediatePropagation(); filters.sort = target.value; renderOrders(); }
    if (target.id === "jk") { /* storefront add-on checkbox; not an order write */ }
  }, true);

  document.addEventListener("input", (event) => {
    if (event.target && event.target.id === "oq") { event.stopImmediatePropagation(); renderOrders(); }
  }, true);

  document.addEventListener("click", (event) => {
    const filter = event.target.closest && event.target.closest("[data-supa-filter]");
    if (filter) { filters.status = filter.dataset.value; renderOrders(); return; }
    const view = event.target.closest && event.target.closest("[data-vw]");
    if (view) { filters.view = view.dataset.vw; try { localStorage.setItem("rm-vw", filters.view); } catch (_) {} renderOrders(); }
  }, true);

  admin = false;
  setAdminVisible(false);
  try { sessionStorage.removeItem("rm-adm"); }
  catch (error) { console.warn("Could not clear the legacy local admin session:", error); }
  window.addEventListener("hashchange", () => setTimeout(syncAdminRoute, 0));
  client().then((supabase) => {
    loadStorefrontConfig().catch((error) => console.error("Supabase storefront config load error:", error));
    supabase.auth.onAuthStateChange((_event, session) => {
      admin = Boolean(session && session.user && session.user.email === ADMIN_EMAIL);
      if (location.hash === "#orders") setTimeout(syncAdminRoute, 0);
      else if (!admin) stopAdminUpdates();
    });
    syncAdminRoute();
  }).catch((error) => {
    console.error("Supabase initialization error:", error);
    if ($("lgE") && location.hash === "#orders") $("lgE").textContent = "Supabase gagal dimuat. Periksa koneksi lalu muat ulang.";
  });
})();
