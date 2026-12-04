/* Supabase storefront/admin integration for the existing public.orders schema. */
(function () {
  "use strict";
  const SUPABASE_URL = "https://eedlpkrxndlhvzraevkc.supabase.co";
  const SUPABASE_ANON_KEY = "sb_publishable_fx7qBiPijwKVs8bJ2MQwXA_yBNee030";
  const ADMIN_EMAIL = "queensky0001@gmail.com";
  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>\"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]));
  let clientPromise;
  let ordersCache = [];
  let realtimeChannel = null;
  let refreshTimer = null;
  let refreshInProgress = false;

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

  function setAdminVisible(visible) {
    const login = $("login"), dash = $("dash");
    if (login) { login.hidden = visible; login.style.display = visible ? "none" : "grid"; }
    if (dash) { dash.hidden = !visible; dash.style.display = visible ? "block" : "none"; }
  }

  function ensurePhoneField() {
    const box = $("coBox"), name = $("nm");
    if (!box || !name || $("hp")) return;
    const label = document.createElement("label");
    label.htmlFor = "hp";
    label.textContent = "No. HP / WhatsApp";
    const input = document.createElement("input");
    input.type = "tel"; input.id = "hp"; input.autocomplete = "tel"; input.required = true; input.style.width = "100%";
    name.insertAdjacentElement("afterend", label);
    label.insertAdjacentElement("afterend", input);
  }
  const checkoutObserver = new MutationObserver(ensurePhoneField);
  if ($("coBox")) checkoutObserver.observe($("coBox"), { childList: true, subtree: true });
  ensurePhoneField();

  function readCheckout() {
    ensurePhoneField();
    const method = document.querySelector('input[name="md"]:checked');
    const payment = document.querySelector('input[name="py"]:checked');
    const items = [];
    document.querySelectorAll("#coBox .ci").forEach((row) => {
      const spans = row.querySelectorAll("span");
      if (spans.length >= 2) items.push({ description: spans[0].textContent.trim(), price: spans[1].textContent.trim() });
      else if (row.textContent.trim()) items.push({ description: row.textContent.trim(), price: "" });
    });
    const totalEl = $("tt") || document.querySelector("#coBox .tot span:last-child");
    const totalText = totalEl ? totalEl.textContent.trim() : "";
    const total = totalText.replace(/[^0-9]/g, "") || String(items.reduce((sum, item) => sum + Number(String(item.price).replace(/[^0-9]/g, "") || 0), 0));
    return {
      name: $("nm") ? $("nm").value.trim() : "",
      phone: $("hp") ? $("hp").value.trim() : "",
      method: method ? method.value : "",
      payment: payment ? payment.value : "",
      address: $("ad") ? $("ad").value.trim() : "",
      note: $("nt") ? $("nt").value.trim() : "",
      items: items.length ? items : [{ description: "Detail item tidak tersedia", price: "" }],
      total
    };
  }

  async function submitCheckout() {
    const button = $("pay"), error = $("err"), order = readCheckout();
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
      const orderId = "RM-" + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase();
      const notes = [order.note, "Total: Rp" + Number(order.total).toLocaleString("id-ID")].filter(Boolean).join("\n");
      const { error: insertError } = await client.from("orders").insert([{
        id: orderId,
        created_at: new Date().toISOString(),
        customer_name: order.name,
        phone: order.phone,
        pickup_method: order.method,
        payment_method: order.payment,
        location: order.address || null,
        notes,
        items: order.items,
        total: order.total
      }]);
      if (insertError) throw insertError;
      if (typeof cart !== "undefined") { cart = {}; if (typeof upd === "function") upd(); }
      if ($("coBox")) {
        $("coBox").innerHTML = '<button class="x" aria-label="Tutup">×</button><div style="text-align:center"><div style="font-size:64px">🎂</div><h3 style="font-size:28px">Pesanan diterima!</h3><p>Pesanan berhasil tersimpan.</p><p>Kode pesanan: <b>' + esc(orderId) + '</b></p><button class="pill" id="supabaseDone">Kembali ke menu</button></div>';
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
    const query = $("oq") ? $("oq").value.trim().toLowerCase() : "";
    const filtered = orders.filter((o) => [o.id, o.customer_name, o.phone, o.notes, JSON.stringify(o.items || [])].join(" ").toLowerCase().includes(query));
    stats.innerHTML = '<div class="sc"><b>' + orders.length + '</b><small>Pesanan</small></div>';
    list.innerHTML = filtered.length ? filtered.map((o) => {
      const itemList = Array.isArray(o.items) ? o.items.map((item) => '<span>' + esc(item.description || item.n || item) + (item.price ? ' — ' + esc(item.price) : '') + '</span>').join("") : esc(o.items || "");
      return '<article class="or"><b class="oid">' + esc(o.id) + '</b><div class="om"><b>' + esc(o.customer_name || "") + '</b> <small>' + esc(o.created_at ? new Date(o.created_at).toLocaleString("id-ID") : "") + '</small><div class="chips">' + itemList + '</div><small>' + esc(o.phone || "") + ' · ' + esc(o.pickup_method || "") + ' · ' + esc(o.payment_method || "") + (o.location ? ' · ' + esc(o.location) : "") + (o.notes ? '<br>' + esc(o.notes).replace(/\n/g, "<br>") : "") + '</small></div><div class="ot"><b>Rp' + Number(o.total || 0).toLocaleString("id-ID") + '</b><div class="oa"><button class="ib" data-supabase-o="delete" data-id="' + esc(o.id) + '" title="Hapus">🗑</button></div></div></article>';
    }).join("") : '<p class="sub">' + (orders.length ? "Tidak ada pesanan yang cocok." : "Belum ada pesanan di Supabase.") + '</p>';
  }

  async function fetchAdminOrders() {
    const client = await getClient();
    const { data: sessionData, error: sessionError } = await client.auth.getSession();
    if (sessionError) throw sessionError;
    if (!sessionData.session || sessionData.session.user.email !== ADMIN_EMAIL) throw new Error("Login dengan akun admin yang diizinkan.");
    const { data, error } = await client.from("orders").select("*").order("created_at", { ascending: false });
    if (error) throw error;
    renderAdminOrders(data || []);
  }

  async function refreshAdminOrders() {
    if (refreshInProgress || location.hash !== "#orders") return;
    refreshInProgress = true;
    try { await fetchAdminOrders(); }
    catch (e) {
      const list = $("olist");
      if (list) list.innerHTML = '<p class="sub">Gagal memuat pesanan: ' + esc(e.message || e) + '</p>';
    } finally { refreshInProgress = false; }
  }

  async function startAdminUpdates() {
    const client = await getClient();
    const { data, error } = await client.auth.getSession();
    if (error) throw error;
    if (!data.session || data.session.user.email !== ADMIN_EMAIL) return;
    setAdminVisible(true);
    await refreshAdminOrders();
    if (realtimeChannel) await client.removeChannel(realtimeChannel);
    realtimeChannel = client.channel("admin-orders-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "orders" }, () => refreshAdminOrders())
      .subscribe((status) => {
        // Polling is a fallback if Realtime is not enabled for public.orders.
        if (status === "SUBSCRIBED") {
          if (refreshTimer) { clearInterval(refreshTimer); refreshTimer = null; }
        } else if (!refreshTimer && location.hash === "#orders") {
          refreshTimer = setInterval(refreshAdminOrders, 10000);
        }
      });
    if (!refreshTimer) refreshTimer = setInterval(refreshAdminOrders, 30000);
  }

  function stopAdminUpdates() {
    if (refreshTimer) { clearInterval(refreshTimer); refreshTimer = null; }
    if (realtimeChannel && clientPromise) clientPromise.then((client) => client.removeChannel(realtimeChannel)).catch(() => {});
    realtimeChannel = null;
  }

  async function syncAdminRoute() {
    if (location.hash !== "#orders") { stopAdminUpdates(); setAdminVisible(false); return; }
    try { await startAdminUpdates(); }
    catch (e) {
      setAdminVisible(false);
      const message = $("lgE");
      if (message) message.textContent = "Tidak dapat memuat pesanan: " + (e.message || e);
    }
  }

  async function deleteOrder(id) {
    const client = await getClient();
    const { error } = await client.from("orders").delete().eq("id", id);
    if (error) throw error;
    await refreshAdminOrders();
  }

  document.addEventListener("click", function (event) {
    if (event.target.closest("#pay")) { event.preventDefault(); event.stopImmediatePropagation(); submitCheckout(); return; }
    if (event.target.closest("#lgBtn")) {
      event.preventDefault(); event.stopImmediatePropagation();
      const password = $("pw") ? $("pw").value : "", error = $("lgE");
      if (!password) { if (error) error.textContent = "Masukkan password admin."; return; }
      getClient().then(async (client) => {
        const { data, error: loginError } = await client.auth.signInWithPassword({ email: ADMIN_EMAIL, password });
        if (loginError || !data.session) { if (error) error.textContent = "Login gagal: " + (loginError ? loginError.message : "Tidak ada sesi"); return; }
        if ($("pw")) $("pw").value = "";
        await syncAdminRoute();
      }).catch((e) => { if (error) error.textContent = "Login gagal: " + (e.message || e); });
      return;
    }
    if (event.target.closest("#lo")) {
      event.preventDefault(); event.stopImmediatePropagation();
      getClient().then(async (client) => { stopAdminUpdates(); await client.auth.signOut(); setAdminVisible(false); }).catch((e) => alert(e.message || e));
      return;
    }
    if (event.target.closest("#rf")) { event.preventDefault(); event.stopImmediatePropagation(); refreshAdminOrders(); return; }
    const action = event.target.closest("[data-supabase-o]");
    if (action) {
      event.preventDefault(); event.stopImmediatePropagation();
      if (!action.dataset.confirmed) { action.dataset.confirmed = "1"; action.title = "Klik lagi untuk menghapus"; return; }
      deleteOrder(action.dataset.id).catch((e) => alert("Gagal: " + (e.message || e)));
    }
  }, true);

  document.addEventListener("input", (event) => {
    if (event.target && event.target.id === "oq" && location.hash === "#orders") renderAdminOrders(ordersCache);
  }, true);
  window.addEventListener("hashchange", () => setTimeout(syncAdminRoute, 0));
  getClient().then((client) => {
    client.auth.onAuthStateChange(() => setTimeout(syncAdminRoute, 0));
    syncAdminRoute();
  }).catch((e) => { if ($("lgE") && location.hash === "#orders") $("lgE").textContent = e.message || String(e); });
})();
