/* Supabase integration for the GitHub Pages storefront and admin dashboard. */
(function () {
  const SUPABASE_URL = "https://eedlpkrxndlhvzraevkc.supabase.co";
  const SUPABASE_ANON_KEY = "sb_publishable_fx7qBiPijwKVs8bJ2MQwXA_yBNee030";
  const ADMIN_EMAIL = "queensky0001@gmail.com";

  function loadSupabase() {
    if (window.supabase && window.supabase.createClient) return Promise.resolve(window.supabase);
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";
      script.crossOrigin = "anonymous";
      script.onload = () => window.supabase ? resolve(window.supabase) : reject(new Error("Supabase SDK unavailable"));
      script.onerror = () => reject(new Error("Could not load Supabase SDK"));
      document.head.appendChild(script);
    });
  }

  let clientPromise;
  function getClient() {
    if (!clientPromise) clientPromise = loadSupabase().then((sdk) => sdk.createClient(SUPABASE_URL, SUPABASE_ANON_KEY));
    return clientPromise;
  }

  const $ = (id) => document.getElementById(id);
  const rp = (n) => "Rp" + Number(n || 0).toLocaleString("id-ID");

  function readCheckout() {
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

    const totalElement = $("tt") || document.querySelector("#coBox .tot span:last-child");
    return {
      name,
      phone,
      method: method ? method.value : null,
      payment: payment ? payment.value : null,
      address,
      note,
      items,
      total: totalElement ? totalElement.textContent.trim() : "",
      created_at: new Date().toISOString()
    };
  }

  async function submitCheckout() {
    const pay = $("pay");
    const err = $("err");
    const order = readCheckout();
    if (!order.name) {
      if (err) err.textContent = "Isi nama Tiktok dulu.";
      return;
    }

    if (pay) { pay.disabled = true; pay.textContent = "Mengirim..."; }
    try {
      const client = await getClient();
      const { data, error } = await client
        .from("orders")
        .insert([{ name: order.name, phone: order.phone || null, method: order.method, payment: order.payment, address: [order.address, order.note].filter(Boolean).join(" — "), items: order.items, total: order.total, status: "Baru", created_at: order.created_at }])
        .select("order_id")
        .single();
      if (error) throw error;

      const code = data.order_id || "Tersimpan";
      if ($("cartCount")) $("cartCount").textContent = "0";
      if ($("coBox")) {
        $("coBox").innerHTML = '<button class="x" aria-label="Tutup">×</button><div style="text-align:center"><div style="font-size:64px">🎂</div><h3 style="font-size:28px">Pesanan diterima!</h3><p>Pesanan berhasil tersimpan.</p><p style="font-size:13px">Kode: <b>' + String(code).replace(/[<>]/g, "") + '</b></p><button class="pill" id="supabaseDone">Kembali ke menu</button></div>';
        $("supabaseDone").onclick = () => location.reload();
      }
    } catch (error) {
      if (pay) { pay.disabled = false; pay.textContent = "Buat pesanan"; }
      if (err) err.textContent = "Gagal menyimpan pesanan: " + (error.message || "Unknown error");
      else console.error(error);
    }
  }

  async function loadAdminOrders() {
    const client = await getClient();
    const { data, error } = await client.from("orders").select("*").order("created_at", { ascending: false });
    if (error) throw error;
    return data || [];
  }

  function renderAdminOrders(orders) {
    const stats = $("stats");
    const list = $("olist");
    if (!stats || !list) return;

    const count = (status) => orders.filter((o) => o.status === status).length;
    const sum = orders.reduce((total, o) => total + Number(String(o.total || "0").replace(/[^0-9]/g, "")), 0);
    stats.innerHTML = '<div class="sc"><b>' + orders.length + '</b><small>Pesanan</small></div>' +
      '<div class="sc"><b>' + count("Baru") + '</b><small>Baru</small></div>' +
      '<div class="sc"><b>' + count("Diproses") + '</b><small>Diproses</small></div>' +
      '<div class="sc"><b>' + count("Selesai") + '</b><small>Selesai</small></div>' +
      '<div class="sc"><b>' + rp(sum) + '</b><small>Data harga</small></div>';

    list.innerHTML = orders.length ? orders.map((o) => {
      const items = Array.isArray(o.items) ? o.items.map((item) => '<span>' + String(item.description || item.n || "Menu").replace(/[<>]/g, "") + '</span>').join("") : "";
      return '<article class="or"><b class="oid">' + String(o.order_id || o.id).replace(/[<>]/g, "") + '</b><div class="om"><b>' + String(o.name || "").replace(/[<>]/g, "") + '</b><div class="chips">' + items + '</div><small>' + String(o.method || "") + ' · ' + String(o.payment || "") + '</small></div><div class="ot"><b>' + rp(String(o.total).replace(/[^0-9]/g, "") || 0) + '</b><span class="st">' + String(o.status || "Baru") + '</span><div class="oa"><button class="ib" data-supabase-o="status" data-id="' + o.id + '" title="Ubah status">✓</button><button class="ib" data-supabase-o="delete" data-id="' + o.id + '" title="Hapus">🗑</button></div></div></article>';
    }).join("") : '<p class="sub">Belum ada pesanan.</p>';
  }

  async function showAdmin() {
    $("login") && ($("login").hidden = true);
    $("dash") && ($("dash").hidden = false);
    try {
      const orders = await loadAdminOrders();
      renderAdminOrders(orders);
    } catch (error) {
      if ($("olist")) $("olist").innerHTML = '<p class="sub">Gagal memuat pesanan: ' + String(error.message || error) + '</p>';
    }
  }

  async function setStatus(id) {
    const client = await getClient();
    const { data, error } = await client.from("orders").select("status").eq("id", id).single();
    if (error) throw error;
    const next = data.status === "Baru" ? "Diproses" : data.status === "Diproses" ? "Selesai" : "Baru";
    const result = await client.from("orders").update({ status: next }).eq("id", id);
    if (result.error) throw result.error;
  }

  async function deleteOrder(id) {
    const client = await getClient();
    const result = await client.from("orders").delete().eq("id", id);
    if (result.error) throw result.error;
  }

  document.addEventListener("DOMContentLoaded", async function () {
    const client = await getClient();
    const { data } = await client.auth.getSession();
    if (data.session && data.session.user.email === ADMIN_EMAIL) showAdmin();
  });

  document.addEventListener("click", function (event) {
    if (event.target.closest("#pay")) {
      event.preventDefault();
      event.stopImmediatePropagation();
      submitCheckout();
      return;
    }

    const login = event.target.closest("#lgBtn");
    if (login) {
      event.preventDefault();
      event.stopImmediatePropagation();
      const password = $("pw") ? $("pw").value : "";
      if (!password) { if ($("lgE")) $("lgE").textContent = "Masukkan password."; return; }
      getClient().then(async (client) => {
        const { data, error } = await client.auth.signInWithPassword({ email: ADMIN_EMAIL, password });
        if (error || !data.session) { if ($("lgE")) $("lgE").textContent = "Login gagal: " + (error ? error.message : "Tidak ada sesi"); return; }
        showAdmin();
      });
      return;
    }

    const logout = event.target.closest("#lo");
    if (logout) {
      event.preventDefault();
      event.stopImmediatePropagation();
      getClient().then(async (client) => { await client.auth.signOut(); location.reload(); });
      return;
    }

    const action = event.target.closest("[data-supabase-o]");
    if (action) {
      event.preventDefault();
      event.stopImmediatePropagation();
      const id = action.dataset.id;
      const type = action.dataset.supabaseO;
      (async () => {
        try {
          if (type === "status") await setStatus(id);
          if (type === "delete") {
            if (!action.dataset.confirmed) { action.dataset.confirmed = "1"; action.title = "Tekan sekali lagi untuk hapus"; return; }
            await deleteOrder(id);
          }
          showAdmin();
        } catch (error) { alert("Gagal: " + (error.message || error)); }
      })();
    }
  }, true);

  window.addEventListener("hashchange", () => setTimeout(() => {
    getClient().then(async (client) => {
      const { data } = await client.auth.getSession();
      if (data.session && data.session.user.email === ADMIN_EMAIL && location.hash === "#orders") showAdmin();
    });
  }, 50));
})();
