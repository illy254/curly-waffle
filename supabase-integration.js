/* Supabase integration for the GitHub Pages storefront and admin dashboard. */
(function () {
  "use strict";
  const SUPABASE_URL = "https://eedlpkrxndlhvzraevkc.supabase.co";
  const SUPABASE_ANON_KEY = "sb_publishable_fx7qBiPijwKVs8bJ2MQwXA_yBNee030";
  const ADMIN_EMAIL = "queensky0001@gmail.com";
  const $ = (id) => document.getElementById(id);
  const esc = (value) => String(value == null ? "" : value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]));
  const rp = (n) => "Rp" + Number(n || 0).toLocaleString("id-ID");

  // Do not allow the old browser-only admin session to display localStorage orders.
  try { sessionStorage.removeItem("rm-adm"); } catch (_) {}
  try { if (typeof adm !== "undefined") adm = false; } catch (_) {}

  let clientPromise;
  function getClient() {
    if (!clientPromise) {
      clientPromise = new Promise((resolve, reject) => {
        if (window.supabase && window.supabase.createClient) return resolve(window.supabase);
        const script = document.createElement("script");
        script.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";
        script.crossOrigin = "anonymous";
        script.onload = () => window.supabase ? resolve(window.supabase) : reject(new Error("Supabase SDK tidak tersedia"));
        script.onerror = () => reject(new Error("Supabase SDK gagal dimuat"));
        document.head.appendChild(script);
      }).then((sdk) => sdk.createClient(SUPABASE_URL, SUPABASE_ANON_KEY));
    }
    return clientPromise;
  }

  let ordersCache = [];
  function setAdminVisible(isVisible) {
    const login = $("login"), dash = $("dash");
    if (login) { login.hidden = isVisible; login.style.display = isVisible ? "none" : "grid"; }
    if (dash) { dash.hidden = !isVisible; dash.style.display = isVisible ? "block" : "none"; }
    const refresh = $("rf");
    if (refresh) refresh.hidden = !isVisible;
  }

  function ensurePhoneField() {
    const box = $("coBox"), name = $("nm");
    if (!box || !name || $("hp")) return;
    const label = document.createElement("label");
    label.htmlFor = "hp";
    label.textContent = "No. HP / WhatsApp";
    const input = document.createElement("input");
    input.type = "tel";
    input.id = "hp";
    input.autocomplete = "tel";
    input.required = true;
    input.style.width = "100%";
    name.insertAdjacentElement("afterend", label);
    label.insertAdjacentElement("afterend", input);
  }

  const checkoutObserver = new MutationObserver(ensurePhoneField);
  function startObserver() {
    const box = $("coBox");
    if (box) checkoutObserver.observe(box, { childList: true, subtree: true });
    ensurePhoneField();
  }
  startObserver();

  function checkoutPayload() {
    ensurePhoneField();
    const name = $("nm") ? $("nm").value.trim() : "";
    const phone = $("hp") ? $("hp").value.trim() : "";
    const method = document.querySelector('input[name="md"]:checked');
    const payment = document.querySelector('input[name="py"]:checked');
    const address = $("ad") ? $("ad").value.trim() : "";
    const note = $("nt") ? $("nt").value.trim() : "";
    const items = [];
    document.querySelectorAll("#coBox .ci").forEach((row) => {
      const spans = row.querySelectorAll("span");
      if (spans.length === 2) items.push({ description: spans[0].textContent.trim(), price: spans[1].textContent.trim() });
    });
    const total = $("tt") || document.querySelector("#coBox .tot span:last-child");
    return { name, phone, method: method ? method.value : "", payment: payment ? payment.value : "", address, note, items, total: total ? total.textContent.trim() : "" };
  }

  async function submitCheckout() {
    const button = $("pay"), error = $("err"), order = checkoutPayload();
    if (!order.name || !order.phone) {
      if (error) error.textContent = !order.name ? "Isi nama Tiktok dulu." : "Isi nomor HP / WhatsApp dulu.";
      return;
    }
    if (order.method === "Akses Kulkas" && !order.address) {
      if (error) error.textContent = "Isi lokasi / detail akses.";
      return;
    }
    if (button) { button.disabled = true; button.textContent = "Mengirim..."; }
    try {
      const client = await getClient();
      const orderCode = "RM-" + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase();
      const total = order.total.replace(/[^0-9]/g, "");
      const { error: insertError } = await client.from("orders").insert([{
        order_id: orderCode,
        name: order.name,
        phone: order.phone,
        method: order.method,
        payment: order.payment,
        address: [order.address, order.note].filter(Boolean).join(" — "),
        items: order.items,
        total,
        status: "Baru"
      }]);
      if (insertError) throw insertError;
      if (typeof cart !== "undefined") { cart = {}; if (typeof upd === "function") upd(); }
      if ($("coBox")) {
        $("coBox").innerHTML = '<button class="x" aria-label="Tutup">×</button><div style="text-align:center"><div style="font-size:64px">🎂</div><h3 style="font-size:28px">Pesanan diterima!</h3><p>Pesanan berhasil tersimpan.</p><p>Kode: <b>' + esc(orderCode) + '</b></p><button class="pill" id="supabaseDone">Kembali ke menu</button></div>';
        $("coBox").querySelector(".x").onclick = () => location.reload();
        $("supabaseDone").onclick = () => location.reload();
      }
    } catch (e) {
      if (button) { button.disabled = false; button.textContent = "Buat pesanan"; }
      if (error) error.textContent = "Gagal menyimpan pesanan: " + (e && e.message ? e.message : "Coba lagi.");
    }
  }

  function renderAdminOrders(orders) {
    ordersCache = orders;
    const stats = $("stats"), list = $("olist");
    if (!stats || !list) return;
    const count = (status) => orders.filter((o) => o.status === status).length;
    const sum = orders.reduce((n, o) => n + Number(String(o.total || "0").replace(/[^0-9]/g, "")), 0);
    stats.innerHTML = [["📦", orders.length, "Pesanan"], ["🆕", count("Baru"), "Baru"], ["🔥", count("Diproses"), "Diproses"], ["✅", count("Selesai"), "Selesai"], ["💰", rp(sum), "Total"]]
      .map((x) => '<div class="sc"><span>' + x[0] + '</span><b>' + esc(x[1]) + '</b><small>' + x[2] + '</small></div>').join("");
    const query = $("oq") ? $("oq").value.trim().toLowerCase() : "";
    const filtered = orders.filter((o) => [o.order_id, o.name, o.phone, JSON.stringify(o.items)].join(" ").toLowerCase().includes(query));
    list.innerHTML = filtered.length ? filtered.map((o) => {
      const items = Array.isArray(o.items) ? o.items.map((item) => '<span>' + esc(item.description || item.n || "Menu") + '</span>').join("") : "";
      const statusClass = o.status === "Baru" ? "s1" : o.status === "Diproses" ? "s2" : "s3";
      return '<article class="or"><b class="oid">' + esc(o.order_id || o.id) + '</b><div class="om"><b>' + esc(o.name) + '</b> <small>' + esc(new Date(o.created_at).toLocaleString("id-ID")) + '</small><div class="chips">' + items + '</div><small>' + esc(o.phone || "") + ' · ' + esc(o.method || "") + ' · ' + esc(o.payment || "") + (o.address ? ' · ' + esc(o.address) : "") + '</small></div><div class="ot"><b>' + rp(String(o.total || "0").replace(/[^0-9]/g, "")) + '</b><span class="st ' + statusClass + '">' + esc(o.status || "Baru") + '</span><div class="oa"><button class="ib" data-supabase-o="status" data-id="' + esc(o.id) + '" title="Ubah status">✓</button><button class="ib" data-supabase-o="delete" data-id="' + esc(o.id) + '" title="Hapus">🗑</button></div></div></article>';
    }).join("") : '<p class="sub">' + (orders.length ? "Tidak ada pesanan yang cocok." : "Belum ada pesanan di Supabase.") + '</p>';
  }

  async function loadAdminOrders() {
    const client = await getClient();
    const { data: sessionData, error: sessionError } = await client.auth.getSession();
    if (sessionError) throw sessionError;
    if (!sessionData.session || sessionData.session.user.email !== ADMIN_EMAIL) throw new Error("Login dengan akun admin yang diizinkan.");
    const { data, error } = await client.from("orders").select("*").order("created_at", { ascending: false });
    if (error) throw error;
    renderAdminOrders(data || []);
  }

  async function showAdmin() {
    setAdminVisible(true);
    const list = $("olist");
    if (list) list.textContent = "Memuat pesanan dari Supabase…";
    try { await loadAdminOrders(); }
    catch (e) {
      setAdminVisible(false);
      const message = $("lgE");
      if (message) message.textContent = "Tidak dapat memuat pesanan: " + (e.message || e);
      else if (list) list.textContent = "Tidak dapat memuat pesanan: " + (e.message || e);
    }
  }

  async function syncAdminRoute() {
    if (location.hash !== "#orders") { setAdminVisible(false); return; }
    try {
      const client = await getClient();
      const { data, error } = await client.auth.getSession();
      if (error) throw error;
      if (data.session && data.session.user.email === ADMIN_EMAIL) await showAdmin();
      else setAdminVisible(false);
    } catch (e) {
      setAdminVisible(false);
      const message = $("lgE");
      if (message) message.textContent = "Supabase tidak tersedia: " + (e.message || e);
    }
  }

  async function changeStatus(id) {
    const client = await getClient();
    const { data, error } = await client.from("orders").select("status").eq("id", id).single();
    if (error) throw error;
    const status = data.status === "Baru" ? "Diproses" : data.status === "Diproses" ? "Selesai" : "Baru";
    const result = await client.from("orders").update({ status }).eq("id", id);
    if (result.error) throw result.error;
    await loadAdminOrders();
  }

  async function deleteOrder(id) {
    const client = await getClient();
    const result = await client.from("orders").delete().eq("id", id);
    if (result.error) throw result.error;
    await loadAdminOrders();
  }

  // Capture events before the old local-only inline handlers can show localStorage orders.
  document.addEventListener("click", function (event) {
    if (event.target.closest("#pay")) {
      event.preventDefault(); event.stopImmediatePropagation(); submitCheckout(); return;
    }
    if (event.target.closest("#lgBtn")) {
      event.preventDefault(); event.stopImmediatePropagation();
      const password = $("pw") ? $("pw").value : "";
      const error = $("lgE");
      if (!password) { if (error) error.textContent = "Masukkan password admin."; return; }
      getClient().then(async (client) => {
        const { data, error: loginError } = await client.auth.signInWithPassword({ email: ADMIN_EMAIL, password });
        if (loginError || !data.session) { if (error) error.textContent = "Login gagal: " + (loginError ? loginError.message : "Tidak ada sesi"); return; }
        if ($("pw")) $("pw").value = "";
        await showAdmin();
      }).catch((e) => { if (error) error.textContent = "Login gagal: " + (e.message || e); });
      return;
    }
    if (event.target.closest("#lo")) {
      event.preventDefault(); event.stopImmediatePropagation();
      getClient().then(async (client) => { await client.auth.signOut(); setAdminVisible(false); if (location.hash !== "#orders") location.hash = "#orders"; }).catch((e) => alert(e.message || e));
      return;
    }
    if (event.target.closest("#rf")) {
      event.preventDefault(); event.stopImmediatePropagation(); loadAdminOrders().catch((e) => alert(e.message || e)); return;
    }
    if (event.target.closest("#csv") && location.hash === "#orders") {
      event.preventDefault(); event.stopImmediatePropagation();
      const quote = (v) => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"';
      const csv = ["ID,Nama,HP,Metode,Pembayaran,Alamat,Items,Total,Status,Waktu"].concat(ordersCache.map((o) => [o.order_id, o.name, o.phone, o.method, o.payment, o.address, JSON.stringify(o.items), o.total, o.status, o.created_at].map(quote).join(","))).join("\n");
      navigator.clipboard.writeText(csv).then(() => { if (typeof toast === "function") toast("CSV Supabase disalin"); }, () => alert("Gagal menyalin CSV")); return;
    }
    const action = event.target.closest("[data-supabase-o]");
    if (action) {
      event.preventDefault(); event.stopImmediatePropagation();
      const id = action.dataset.id, type = action.dataset.supabaseO;
      if (type === "delete" && !action.dataset.confirmed) { action.dataset.confirmed = "1"; action.title = "Klik lagi untuk menghapus"; return; }
      (type === "status" ? changeStatus(id) : deleteOrder(id)).catch((e) => alert("Gagal: " + (e.message || e)));
    }
  }, true);

  document.addEventListener("input", function (event) {
    if (event.target && event.target.id === "oq" && location.hash === "#orders") {
      event.stopImmediatePropagation(); renderAdminOrders(ordersCache);
    }
  }, true);

  window.addEventListener("hashchange", () => setTimeout(syncAdminRoute, 0));
  getClient().then(async (client) => {
    client.auth.onAuthStateChange(() => setTimeout(syncAdminRoute, 0));
    await syncAdminRoute();
  }).catch((e) => {
    if ($("lgE") && location.hash === "#orders") $("lgE").textContent = "Supabase tidak tersedia: " + (e.message || e);
  });
})();
