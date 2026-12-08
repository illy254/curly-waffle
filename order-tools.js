(function () {
  "use strict";
  const SUPABASE_URL = "https://eedlpkrxndlhvzraevkc.supabase.co";
  const SUPABASE_ANON_KEY = "sb_publishable_fx7qBiPijwKVs8bJ2MQwXA_yBNee030";
  const ADMIN_EMAIL = "queensky0001@gmail.com";
  const $ = (selector, root) => (root || document).querySelector(selector);
  const esc = (value) => String(value == null ? "" : value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]));
  let dbPromise;

  function db() {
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
      #order-history-panel.on{display:block}
      #order-history-panel table{width:100%;border-collapse:collapse}
      #order-history-panel th,#order-history-panel td{padding:9px;text-align:left;border-bottom:1px solid #e2553b44;vertical-align:top}
      #order-history-panel .history-scroll{overflow:auto}
      @media print{body.order-print-mode *{visibility:hidden!important}body.order-print-mode #olist,body.order-print-mode #olist *{visibility:visible!important}body.order-print-mode #olist{position:absolute;left:0;top:0;width:100%;padding:16px;background:#fff;color:#111}body.order-print-mode #olist .oa button{display:none!important}body.order-print-mode #olist button,body.order-print-mode #olist select{display:none!important}body.order-print-mode #olist article{break-inside:avoid;border:1px solid #aaa;margin:8px;padding:12px}body.order-print-mode #olist table{width:100%;border-collapse:collapse}body.order-print-mode #olist th,body.order-print-mode #olist td{border:1px solid #aaa;padding:6px;color:#111}}
    `;
    document.head.appendChild(style);
  }

  function addNavLink() {
    const nav = $("nav");
    if (nav && !$("[data-order-tracking-link]", nav)) {
      const link = document.createElement("a");
      link.href = "./tracking.html";
      link.textContent = "Lacak Pesanan";
      link.setAttribute("data-order-tracking-link", "");
      nav.appendChild(link);
    }
  }

  function showToast(message) {
    const toast = $("#toast");
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add("on");
    setTimeout(() => toast.classList.remove("on"), 3000);
  }

  function drawHistory(panel, rows) {
    if (!rows.length) {
      panel.innerHTML = '<h3>Riwayat pesanan dihapus</h3><p>Belum ada pesanan yang dihapus.</p>';
      return;
    }
    const body = rows.map((row) => {
      const order = row.order_data || {};
      const items = Array.isArray(order.items) ? order.items.map((item) => {
        if (typeof item === "string") return item;
        return (item.quantity || item.q || 1) + "× " + (item.name || item.n || "Menu");
      }).join(", ") : "";
      return '<tr><td>' + esc(row.order_id) + '</td><td>' + esc(new Date(row.deleted_at).toLocaleString("id-ID")) + '</td><td>' + esc(order.customer_name || "") + '</td><td>' + esc(items) + '</td><td>Rp' + Number(order.total || 0).toLocaleString("id-ID") + '</td><td>' + esc(order.status || "") + '</td></tr>';
    }).join("");
    panel.innerHTML = '<h3>Riwayat pesanan dihapus</h3><p>Arsip pesanan yang dihapus dari daftar aktif.</p><div class="history-scroll"><table><thead><tr><th>ID</th><th>Dihapus</th><th>Nama TikTok</th><th>Pesanan</th><th>Total</th><th>Status</th></tr></thead><tbody>' + body + '</tbody></table></div>';
  }

  async function loadHistory(panel) {
    panel.innerHTML = "<h3>Riwayat pesanan dihapus</h3><p>Memuat arsip…</p>";
    try {
      const supabase = await db();
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      if (!sessionData.session || sessionData.session.user.email !== ADMIN_EMAIL) throw new Error("Silakan masuk sebagai Admin untuk melihat riwayat.");
      const { data, error } = await supabase.from("deleted_orders_history").select("order_id,deleted_at,order_data").order("deleted_at", { ascending: false }).limit(500);
      if (error) throw error;
      drawHistory(panel, data || []);
    } catch (error) {
      panel.innerHTML = '<h3>Riwayat pesanan dihapus</h3><p>' + esc(error.message || "Riwayat gagal dimuat.") + '</p><p>Pastikan migration SQL fitur arsip sudah dijalankan di Supabase.</p>';
    }
  }

  function makeJpg() {
    const orders = $("#olist");
    if (!orders) return showToast("Daftar pesanan belum tersedia.");
    const rows = Array.from(orders.querySelectorAll(".gc, tbody tr, .lr"));
    if (!rows.length) return showToast("Tidak ada pesanan untuk disimpan.");
    const lines = rows.map((row) => row.innerText.replace(/\s+/g, " · ").trim().slice(0, 180));
    const width = 1400, padding = 48, lineHeight = 42, headerHeight = 112;
    const height = Math.min(12000, headerHeight + padding * 2 + lines.length * lineHeight);
    const canvas = document.createElement("canvas");
    canvas.width = width; canvas.height = height;
    const context = canvas.getContext("2d");
    context.fillStyle = "#fff6ef"; context.fillRect(0, 0, width, height);
    context.fillStyle = "#235a5a"; context.font = "bold 36px Arial"; context.fillText("Remind Me! — Daftar Pesanan", padding, 65);
    context.fillStyle = "#555"; context.font = "18px Arial"; context.fillText(new Date().toLocaleString("id-ID"), padding, 94);
    context.font = "20px Arial";
    lines.slice(0, Math.floor((height - headerHeight - padding) / lineHeight)).forEach((line, index) => {
      const y = headerHeight + index * lineHeight;
      context.fillStyle = index % 2 ? "#fff" : "#ffdfd0"; context.fillRect(padding, y, width - padding * 2, lineHeight);
      context.fillStyle = "#30252a"; context.fillText(line, padding + 12, y + 28, width - padding * 2 - 24);
    });
    canvas.toBlob((blob) => {
      if (!blob) return showToast("Gambar JPG gagal dibuat.");
      const url = URL.createObjectURL(blob), anchor = document.createElement("a");
      anchor.href = url; anchor.download = "daftar-pesanan.jpg"; anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, "image/jpeg", 0.92);
  }

  function attachAdminTools() {
    const dash = $("#dash"), tools = dash && $(".tools", dash), list = $("#olist");
    if (!dash || !tools || !list) return;
    if (!$("#print-orders")) {
      const pdf = document.createElement("button");
      pdf.id = "print-orders"; pdf.className = "pill out"; pdf.type = "button"; pdf.textContent = "Cetak / Simpan PDF";
      pdf.addEventListener("click", () => {
        document.body.classList.add("order-print-mode");
        const cleanup = () => document.body.classList.remove("order-print-mode");
        window.addEventListener("afterprint", cleanup, { once: true });
        window.print(); setTimeout(cleanup, 3000);
      });
      tools.insertBefore(pdf, $("#lo", tools));
    }
    if (!$("#jpg-orders")) {
      const jpg = document.createElement("button");
      jpg.id = "jpg-orders"; jpg.className = "pill out"; jpg.type = "button"; jpg.textContent = "Unduh JPG";
      jpg.addEventListener("click", makeJpg);
      tools.insertBefore(jpg, $("#lo", tools));
    }
    if (!$("#deleted-orders-toggle")) {
      const historyButton = document.createElement("button");
      historyButton.id = "deleted-orders-toggle"; historyButton.className = "pill out"; historyButton.type = "button"; historyButton.textContent = "Riwayat dihapus";
      historyButton.addEventListener("click", () => {
        let panel = $("#order-history-panel");
        if (!panel) { panel = document.createElement("section"); panel.id = "order-history-panel"; list.insertAdjacentElement("afterend", panel); }
        panel.classList.toggle("on");
        if (panel.classList.contains("on")) loadHistory(panel);
      });
      tools.insertBefore(historyButton, $("#lo", tools));
    }
  }

  function init() {
    ensureStyles(); addNavLink(); attachAdminTools();
    const observer = new MutationObserver(() => { addNavLink(); attachAdminTools(); });
    observer.observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
})();
