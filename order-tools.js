(function () {
  "use strict";
  const SUPABASE_URL = "https://eedlpkrxndlhvzraevkc.supabase.co";
  const SUPABASE_ANON_KEY = "sb_publishable_fx7qBiPijwKVs8bJ2MQwXA_yBNee030";
  const ADMIN_EMAIL = "queensky0001@gmail.com";
  const $ = (selector, root) => (root || document).querySelector(selector);
  const esc = (value) => String(value == null ? "" : value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]));
  let dbPromise;

  function db() {
    if (typeof window.getSupabaseClient === "function") return window.getSupabaseClient();
    if (!dbPromise) dbPromise = new Promise((resolve, reject) => {
      let attempts = 0;
      const wait = () => {
        if (window.supabase && window.supabase.createClient) return resolve(window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY));
        if (++attempts > 100) return reject(new Error("Supabase SDK belum tersedia."));
        setTimeout(wait, 100);
      };
      wait();
    });
    return dbPromise;
  }

  function ensureStyles() {
    if ($("#order-tools-styles")) return;
    const style = document.createElement("style");
    style.id = "order-tools-styles";
    style.textContent = `
      #order-history-panel{display:none;margin:20px auto;padding:18px;background:var(--card,#fff6ef);border:1px solid #e2553b66;border-radius:18px;max-width:1100px}
      #order-history-panel.on{display:block}#order-history-panel table{width:100%;border-collapse:collapse}
      #order-history-panel th,#order-history-panel td{padding:9px;text-align:left;border-bottom:1px solid #e2553b44;vertical-align:top}
      #order-history-panel .history-scroll{overflow:auto}
      .order-export-actions{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
      .order-export-actions button{border:1px solid #235a5a;border-radius:99px;background:#fff6ef;color:#235a5a;padding:6px 11px;font:700 12px Nunito,system-ui,sans-serif;cursor:pointer}
      .order-export-actions button:hover{background:#ffdfd0}
      .print-order-root{display:none}
      @media print{
        @page{size:A5 portrait;margin:0}
        body.order-print-mode{margin:0!important;background:#fff6ef!important}
        body.order-print-mode>*:not(.print-order-root){display:none!important}
        body.order-print-mode .print-order-root{display:block!important;width:148mm;min-height:210mm;margin:0 auto;padding:14mm 12mm;background:#fff6ef!important;color:#4b4560!important;font-family:Nunito,Arial,sans-serif!important;print-color-adjust:exact;-webkit-print-color-adjust:exact}
      }
      .print-order-root{background:#fff6ef;color:#4b4560;border:2px solid #e2553b;border-radius:24px;padding:26px;max-width:620px;margin:20px auto;font:15px/1.5 Nunito,Arial,sans-serif}
      .print-order-root .receipt-brand{text-align:center;color:#235a5a;font-size:13px;font-weight:800;letter-spacing:2px;text-transform:uppercase;margin-bottom:16px}
      .print-order-root h2{color:#6a3fb0;text-align:center;font-size:28px;line-height:1.2;overflow-wrap:anywhere;margin:0}
      .print-order-root .receipt-date{text-align:center;color:#716778;font-size:13px;margin:8px 0 20px}
      .print-order-root .receipt-status{display:inline-block;background:#d5f5de;color:#17452b;border-radius:99px;padding:4px 12px;font-weight:800}
      .print-order-root .receipt-info{border-top:1px dashed #e2553b77;border-bottom:1px dashed #e2553b77;padding:12px 0;margin:16px 0}
      .print-order-root .receipt-info p{margin:5px 0;overflow-wrap:anywhere}
      .print-order-root h3{color:#235a5a;font-size:17px;margin:18px 0 8px}
      .print-order-root table{width:100%;border-collapse:separate;border-spacing:0 6px}
      .print-order-root td{background:#fff;border:1px solid #235a5a55;padding:9px 10px}
      .print-order-root td:first-child{border-radius:11px 0 0 11px}.print-order-root td:last-child{border-radius:0 11px 11px 0;text-align:right;white-space:nowrap}
      .print-order-root .receipt-check{color:#39936b;font-weight:900;margin-right:6px}
      .print-order-root .receipt-pending{color:#a46b2a;font-weight:900;margin-right:6px}
      .print-order-root .receipt-total{display:flex;justify-content:space-between;border-top:2px solid #235a5a;padding-top:12px;margin-top:14px;font-size:21px;font-weight:900;color:#30252a}
      .print-order-root .receipt-foot{text-align:center;color:#716778;margin-top:24px;font-size:12px}
    `;
    document.head.appendChild(style);
  }

  function addNavLink() {
    const nav = $("nav");
    if (nav && !$('[data-order-tracking-link]', nav)) {
      const link = document.createElement("a"); link.href = "#track"; link.dataset.g = "track"; link.textContent = "Lacak Pesanan"; link.setAttribute("data-order-tracking-link", ""); nav.appendChild(link);
    }
  }
  function showToast(message) { const toast = $("#toast"); if (!toast) return; toast.textContent = message; toast.classList.add("on"); clearTimeout(toast._orderToolsTimer); toast._orderToolsTimer = setTimeout(() => toast.classList.remove("on"), 3000); }

  function drawHistory(panel, rows) {
    if (!rows.length) { panel.innerHTML = '<h3>Riwayat pesanan dihapus</h3><p>Belum ada pesanan yang dihapus.</p>'; return; }
    const body = rows.map((row) => { const order = row.order_data || {}; const items = Array.isArray(order.items) ? order.items.map((item) => typeof item === "string" ? item : (item.quantity || item.q || 1) + "× " + (item.name || item.n || "Menu")).join(", ") : ""; return '<tr><td>' + esc(row.order_id) + '</td><td>' + esc(new Date(row.deleted_at).toLocaleString("id-ID")) + '</td><td>' + esc(order.customer_name || "") + '</td><td>' + esc(items) + '</td><td>Rp' + Number(order.total || 0).toLocaleString("id-ID") + '</td><td>' + esc(order.status || "") + '</td></tr>'; }).join("");
    panel.innerHTML = '<h3>Riwayat pesanan dihapus</h3><p>Arsip pesanan yang dihapus dari daftar aktif.</p><div class="history-scroll"><table><thead><tr><th>ID</th><th>Dihapus</th><th>Nama TikTok</th><th>Pesanan</th><th>Total</th><th>Status</th></tr></thead><tbody>' + body + '</tbody></table></div>';
  }
  async function loadHistory(panel) {
    panel.innerHTML = "<h3>Riwayat pesanan dihapus</h3><p>Memuat arsip…</p>";
    try { const supabase = await db(); const { data: sessionData, error: sessionError } = await supabase.auth.getSession(); if (sessionError) throw sessionError; if (!sessionData.session || sessionData.session.user.email !== ADMIN_EMAIL) throw new Error("Silakan masuk sebagai Admin untuk melihat riwayat."); const { data, error } = await supabase.from("deleted_orders_history").select("order_id,deleted_at,order_data").order("deleted_at", { ascending: false }).limit(500); if (error) throw error; drawHistory(panel, data || []); }
    catch (error) { panel.innerHTML = '<h3>Riwayat pesanan dihapus</h3><p>' + esc(error.message || "Riwayat gagal dimuat.") + '</p><p>Pastikan migration SQL fitur arsip sudah dijalankan di Supabase.</p>'; }
  }

  async function getOrder(id) {
    try {
      const supabase = await db();
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      if (!sessionData.session || sessionData.session.user.email !== ADMIN_EMAIL) throw new Error("Login Admin diperlukan untuk mengekspor pesanan.");
      const { data, error } = await supabase.from("orders").select("id,created_at,customer_name,status,pickup_method,payment_method,items,total,notes").eq("id", id).maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("Pesanan tidak ditemukan.");
      return data;
    } catch (error) { showToast(error.message || "Pesanan gagal dimuat."); return null; }
  }

  function receiptMarkup(order) {
    const rows = (Array.isArray(order.items) ? order.items : []).map((item) => {
      const stringItem = typeof item === "string";
      const name = stringItem ? item : (item.name || item.n || "Menu");
      const qty = stringItem ? 1 : (item.quantity || item.q || 1);
      const price = stringItem ? 0 : Number(item.subtotal ?? ((item.price ?? item.p ?? 0) * qty)) || 0;
      const ready = !stringItem && Boolean(item.ready ?? item.ok ?? false);
      return '<tr><td><span class="' + (ready ? 'receipt-check' : 'receipt-pending') + '">' + (ready ? '✓' : '○') + '</span>' + esc(qty + '× ' + name) + '</td><td>Rp' + price.toLocaleString("id-ID") + '</td></tr>';
    }).join("");
    const date = order.created_at ? new Date(order.created_at).toLocaleString("id-ID") : "-";
    return '<div class="receipt-brand">Lake Bakery · Remind Me!</div><h2>' + esc(order.id) + '</h2><p class="receipt-date">' + esc(date) + '</p><div class="receipt-info"><p><b>Status:</b> <span class="receipt-status">' + esc(order.status || "Baru") + '</span></p><p><b>Nama TikTok:</b> ' + esc(order.customer_name || "-") + '</p><p><b>Pengambilan:</b> ' + esc(order.pickup_method || "-") + '</p><p><b>Pembayaran:</b> ' + esc(order.payment_method || "-") + '</p>' + (order.notes ? '<p><b>Catatan:</b> ' + esc(order.notes) + '</p>' : '') + '</div><h3>Checklist menu</h3><table><tbody>' + rows + '</tbody></table><div class="receipt-total"><span>Total</span><span>Rp' + Number(order.total || 0).toLocaleString("id-ID") + '</span></div><p class="receipt-foot">Terima kasih telah memesan di Lake Bakery ♡</p>';
  }

  async function printPdf(id) {
    const order = await getOrder(id); if (!order) return;
    const root = document.createElement("section"); root.className = "print-order-root"; root.innerHTML = receiptMarkup(order);
    document.body.appendChild(root); document.body.classList.add("order-print-mode");
    const cleanup = () => { document.body.classList.remove("order-print-mode"); root.remove(); };
    window.addEventListener("afterprint", cleanup, { once: true });
    setTimeout(() => { window.print(); setTimeout(cleanup, 30000); }, 200);
  }

  function drawWrapped(context, text, x, y, maxWidth, lineHeight) {
    const words = String(text).split(/\s+/); let line = "";
    words.forEach((word) => { const candidate = line ? line + " " + word : word; if (line && context.measureText(candidate).width > maxWidth) { context.fillText(line, x, y); y += lineHeight; line = word; } else line = candidate; });
    if (line) { context.fillText(line, x, y); y += lineHeight; }
    return y;
  }

  async function downloadJpg(id) {
    const order = await getOrder(id); if (!order) return;
    const width = 1000, margin = 64, lineHeight = 58, items = Array.isArray(order.items) ? order.items : [];
    const height = Math.max(900, 590 + items.length * lineHeight);
    const canvas = document.createElement("canvas"); canvas.width = width; canvas.height = height;
    const c = canvas.getContext("2d");
    c.fillStyle = "#fff6ef"; c.fillRect(0, 0, width, height);
    c.strokeStyle = "#e2553b"; c.lineWidth = 5; c.beginPath(); c.roundRect(24, 24, width - 48, height - 48, 34); c.stroke();
    c.textAlign = "center"; c.fillStyle = "#235a5a"; c.font = "800 24px Arial"; c.fillText("LAKE BAKERY · REMIND ME!", width / 2, 92);
    c.fillStyle = "#6a3fb0"; c.font = "bold 42px Arial"; c.fillText(order.id, width / 2, 154);
    c.fillStyle = "#716778"; c.font = "22px Arial"; c.fillText(order.created_at ? new Date(order.created_at).toLocaleString("id-ID") : "-", width / 2, 194);
    c.textAlign = "left"; let y = 256;
    c.fillStyle = "#4b4560"; c.font = "bold 24px Arial";
    [["Status", order.status || "Baru"], ["Nama TikTok", order.customer_name || "-"], ["Pengambilan", order.pickup_method || "-"], ["Pembayaran", order.payment_method || "-"]].forEach(([label, value]) => { c.fillText(label + ":", margin, y); c.font = "24px Arial"; c.fillText(value, margin + 210, y, width - margin * 2 - 210); c.font = "bold 24px Arial"; y += 42; });
    y += 22; c.strokeStyle = "#e2553b88"; c.beginPath(); c.moveTo(margin, y); c.lineTo(width - margin, y); c.stroke(); y += 44;
    c.fillStyle = "#235a5a"; c.font = "bold 30px Arial"; c.fillText("Checklist menu", margin, y); y += 28;
    items.forEach((item, index) => {
      const text = typeof item === "string" ? item : (item.quantity || item.q || 1) + "× " + (item.name || item.n || "Menu");
      const ready = typeof item !== "string" && Boolean(item.ready ?? item.ok ?? false);
      y += 20; c.fillStyle = index % 2 ? "#fffaf4" : "#f1fbf4"; c.fillRect(margin, y - 28, width - margin * 2, 48);
      c.fillStyle = ready ? "#39936b" : "#a46b2a"; c.font = "bold 24px Arial"; c.fillText(ready ? "✓" : "○", margin + 14, y + 4);
      c.fillStyle = "#4b4560"; c.font = "22px Arial"; drawWrapped(c, text, margin + 58, y + 4, width - margin * 2 - 190, 28);
      c.textAlign = "right"; c.fillStyle = ready ? "#287453" : "#806f73"; c.font = "bold 18px Arial"; c.fillText(ready ? "Siap" : "Belum siap", width - margin - 14, y + 3); c.textAlign = "left";
      y += 24;
    });
    y += 20; c.strokeStyle = "#235a5a"; c.lineWidth = 3; c.beginPath(); c.moveTo(margin, y); c.lineTo(width - margin, y); c.stroke(); y += 54;
    c.fillStyle = "#30252a"; c.font = "bold 32px Arial"; c.fillText("Total", margin, y); c.textAlign = "right"; c.fillText("Rp" + Number(order.total || 0).toLocaleString("id-ID"), width - margin, y); c.textAlign = "center";
    c.fillStyle = "#716778"; c.font = "18px Arial"; c.fillText("Terima kasih telah memesan di Lake Bakery ♡", width / 2, height - 58);
    canvas.toBlob((blob) => { if (!blob) return showToast("Gambar JPG gagal dibuat."); const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = "pesanan-" + order.id + ".jpg"; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }, "image/jpeg", 0.94);
  }

  function addActions() {
    const list = $("#olist"); if (!list) return;
    list.querySelectorAll(".gc,.lr,tbody tr").forEach((card) => {
      if (card.querySelector(".order-export-actions")) return;
      const idNode = card.querySelector(".oid"); const id = idNode && idNode.textContent.trim(); if (!id) return;
      const actions = document.createElement(card.matches("tr") ? "span" : "div"); actions.className = "order-export-actions";
      actions.innerHTML = '<button type="button" data-order-export="pdf" data-id="' + esc(id) + '">Cetak PDF</button>';
      if (card.matches("tr")) { let cell = card.querySelector("td:last-child"); if (!cell) { cell = document.createElement("td"); card.appendChild(cell); } cell.appendChild(actions); }
      else card.appendChild(actions);
    });
  }

  function makeJpgList() {
    const list = $("#olist"); if (!list) return showToast("Daftar pesanan belum tersedia.");
    const rows = Array.from(list.querySelectorAll(".gc,tbody tr,.lr")); if (!rows.length) return showToast("Tidak ada pesanan untuk disimpan.");
    const text = rows.map((row) => row.innerText.replace(/Cetak PDF|Unduh JPG/g, "").replace(/\s+/g, " · ").trim().slice(0, 180));
    const canvas = document.createElement("canvas"); canvas.width = 1400; canvas.height = 180 + text.length * 52; const c = canvas.getContext("2d");
    c.fillStyle = "#fff6ef"; c.fillRect(0, 0, canvas.width, canvas.height); c.fillStyle = "#235a5a"; c.font = "bold 36px Arial"; c.fillText("Remind Me! — Daftar Pesanan", 48, 66); c.font = "18px Arial"; c.fillText(new Date().toLocaleString("id-ID"), 48, 104);
    text.forEach((line, i) => { const y = 140 + i * 52; c.fillStyle = i % 2 ? "#fffaf4" : "#ffdfd0"; c.fillRect(48, y, 1304, 48); c.fillStyle = "#30252a"; c.font = "20px Arial"; c.fillText(line, 62, y + 30, 1270); });
    canvas.toBlob((blob) => { if (!blob) return showToast("JPG gagal dibuat."); const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = "daftar-pesanan.jpg"; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }, "image/jpeg", 0.92);
  }

  function attachAdminTools() {
    const dash = $("#dash"), tools = dash && $(".tools", dash), list = $("#olist"); if (!dash || !tools || !list) return;
    addActions();
    if (!$("#jpg-orders")) { const jpg = document.createElement("button"); jpg.id = "jpg-orders"; jpg.className = "pill out"; jpg.type = "button"; jpg.textContent = "Unduh JPG daftar"; jpg.addEventListener("click", makeJpgList); tools.insertBefore(jpg, $("#lo", tools)); }
    if (!$("#deleted-orders-toggle")) { const history = document.createElement("button"); history.id = "deleted-orders-toggle"; history.className = "pill out"; history.type = "button"; history.textContent = "Riwayat dihapus"; history.addEventListener("click", () => { let panel = $("#order-history-panel"); if (!panel) { panel = document.createElement("section"); panel.id = "order-history-panel"; list.insertAdjacentElement("afterend", panel); } panel.classList.toggle("on"); if (panel.classList.contains("on")) loadHistory(panel); }); tools.insertBefore(history, $("#lo", tools)); }
  }

  document.addEventListener("click", (event) => {
    const button = event.target.closest("[data-order-export]"); if (!button) return;
    event.preventDefault(); event.stopPropagation();
    const id = button.dataset.id;
    if (button.dataset.orderExport === "pdf") printPdf(id);
    else if (button.dataset.orderExport === "jpg") downloadJpg(id);
  }, true);

  function init() { ensureStyles(); addNavLink(); attachAdminTools(); const observer = new MutationObserver(() => { addNavLink(); attachAdminTools(); }); observer.observe(document.body, { childList: true, subtree: true }); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true }); else init();
})();
