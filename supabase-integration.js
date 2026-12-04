/* Supabase integration aligned with the existing public.orders table schema. */
(function () {
  "use strict";
  const SUPABASE_URL = "https://eedlpkrxndlhvzraevkc.supabase.co";
  const SUPABASE_ANON_KEY = "sb_publishable_fx7qBiPijwKVs8bJ2MQwXA_yBNee030";
  const ADMIN_EMAIL = "queensky0001@gmail.com";
  const $ = (id) => document.getElementById(id);
  const esc = (value) => String(value == null ? "" : value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]));
  const rp = (n) => "Rp" + Number(n || 0).toLocaleString("id-ID");

  try { sessionStorage.removeItem("rm-adm"); } catch (_) {}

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
      if (spans.length === 2) items.push(spans[0].textContent.trim() + " — " + spans[1].textContent.trim());
    });
    const total = $("tt") || document.querySelector("#coBox .tot span:last-child");
    return {
      name,
      phone,
      method: method ? method.value : "",
      payment: payment ? payment.value : "",
      address,
      note,
      items,
      total: total ? total.textContent.trim() : ""
    };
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
      const orderId = "RM-" + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase();
      const itemSummary = order.items.length ? "Pesanan:\n" + order.items.join("\n") : "Pesanan: -";
      const noteSummary = [order.note, itemSummary, "Total: " + order.total].filter(Boolean).join("\n");

      // Use the exact columns already present in Table Editor.
      const { error: insertError } = await client.from("orders").insert([{
        id: orderId,
        created_at: new Date().toISOString(),
        customer_name: order.name,
        phone: order.phone,
        pickup_method: order.method,
        payment_method: order.payment,
        location: order.address || null,
        notes: noteSummary
      }]);
      if (insertError) throw insertError;

      if (typeof cart !== "undefined") { cart = {}; if (typeof upd === "function") upd(); }
      if ($("coBox")) {
        $("coBox").innerHTML = '<button class="x" aria-label="Tutup">×</button><div style="text-align:center"><div style="font-size:64px">🎂</div><h3 style="font-size:28px">Pesanan diterima!</h3><p>Pesanan berhasil tersimpan.</p><p>Kode: <b>' + esc(orderId) + '</b></p><button class="pill" id="supabaseDone">Kembali ke menu</button></div>';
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
    const filtered = orders.filter((o) => [o.id, o.customer_name, o.phone, o.notes].join(" ").toLowerCase().includes(query));
    stats.innerHTML = '<div class="sc"><b>' + orders.length + '</b><small>Pesanan</small></div>';

    list.innerHTML = filtered.length ? filtered.map((o) => {
      const notes = String(o.notes || "").replace(/\n/g, "<br>");
      const address = o.location ? '<br>Lokasi: ' + esc(o.location) : "";
      return '<article class="or"><b class="oid">' + esc(o.id) + '</b><div class="om"><b>' + esc(o.customer_name || "") + '</b> <small>' + esc(o.created_at ? new Date(o.created_at).toLocaleString("id-ID") : "") + '</small><div class="chips"><span>' + esc(o.pickup_method || "") + '</span><span>' + esc(o.payment_method || "") + '</span></div><small>' + esc(o.phone || "") + address + '<br>' + esc(o.notes || "") + '</small></div><div class="ot"><div class="oa"><button class="ib" data-supabase-o="delete" data-id="' + esc(o.id) + '" title="Hapus">🗑</button></div></div></article>';
    }).join("") : '<p class="sub">' + (orders.length ? "Tidak ada pesanan yang cocok." : "Belum ada pesanan di Supabase.") + '</p>';
  }

  async function loadAdminOrders() {
    const client = await getClient();
    const { data: sessionData, error: sessionError } = await client.auth.getSession();
    if (sessionError) throw sessionError;
    if (!sessionData.session || sessionData.session.user.email !== ADMIN_EMAIL) throw new Error("Login dengan akun admin yang diizinkan.");

    // Existing table schema: id, created_at, customer_name, phone, pickup_method,
    // payment_method, location, notes.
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
      if ($("lgE")) $("lgE").textContent = "Tidak dapat memuat pesanan: " + (e.message || e);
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
    } catch (e) { setAdminVisible(false); }
  }

  async function deleteOrder(id) {
    const client = await getClient();
    const result = await client.from("orders").delete().eq("id", id);
    if (result.error) throw result.error;
    await loadAdminOrders();
  }

  document.addEventListener("click", function (event) {
    if (event.target.closest("#pay")) {
      event.preventDefault(); event.stopImmediatePropagation(); submitCheckout(); return;
    }
    if (event.target.closest("#lgBtn")) {
      event.preventEvent();
    }
  }, true);

  // Preserve the original login listener, but prevent stale browser-only local admin logic
  // from taking over the same button; this listener adds Supabase authentication.
  document.addEventListener("click", function (event) {
    if (event.target.closest("#lgBtn")) {
      event.preventDefault(); event.stopImmediatePropagation();
      const password = $("pw") ? $("pw").value : "", error = $("lgE");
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
      getClient().then(async (client) => { await client.auth.signOut(); setAdminVisible(false); location.hash = "#orders"; });
      return;
    }
    const action = event.target.closest("[data-supabase-o]");
    if (action) {
      event.preventDefault(); event.stopImmediatePropagation();
      if (!action.dataset.confirmed) { action.dataset.confirmed = "1"; action.title = "Klik lagi untuk menghapus"; return; }
      deleteOrder(action.dataset.id).catch((e) => alert("Gagal: " + (e.message || e)));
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
  }).catch(() => {});
})();
