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
    if ($( "#order-tools-styles")) return;
    const style = document.createElement("style");
    style.id = "order-tools-styles";
    style.textContent = `
      #order-history-panel{display:none;margin:20px auto;padding:18px;background:var(--card,#fff6ef);border:1px solid #e2553b66;border-radius:18px;max-width:1100px}
      #order-history-panel.on{display:block}#order-history-panel table{width:100%;border-collapse:collapse}
      #order-history-panel th,#order-history-panel td{padding:9px;text-align:left;border-bottom:1px solid #e2553b44;vertical-align:top}
      #order-history-panel .history-scroll{overflow:auto}
      @media print{
        body.order-print-mode{background:#fff!important;color:#222!important}
        body.order-print-mode>*:not(.print-order-root){visibility:hidden!important}
        body.order-print-mode .print-order-root,body.order-print-mode .print-order-root *{visibility:visible!important}
        body.order-print-mode .print-order-root{position:absolute!important;left:0!important;top:0!important;width:210mm!important;min-height:297mm!important;padding:18mm!important;background:#fff6ef!important;color:#4b4560!important;font-family:Nunito,Arial,sans-serif!important}
        body.order-print-mode .print-order-root button,body.order-print-mode .print-order-root .no-print{display:none!important}
      }
      .print-order-root{background:#fff6ef;color:#4b4560;border:2px solid #e2553b;border-radius:24px;padding:26px;max-width:720px;margin:auto}.print-order-root h2{color:#8a3e78;margin:0}.print-order-root .print-date{color:#716;opacity:.8}.print-order-root table{width:100%;border-collapse:separate;border-spacing:0 8px}.print-order-root td{background:#fff;border:1.5px solid #235a5a55;border-radius:12px;padding:12px}.print-order-root td:last-child{text-align:right}.print-order-root .print-total{display:flex;justify-content:space-between;align-items:center;font-size:22px;font-weight:800;margin-top:16px;color:#30252a}.print-order-root dl{display:grid;grid-template-columns:150px 1fr;gap:8px}.print-order-root dt{font-weight:800}.print-order-root dd{margin:0}
    `;
    document.head.appendChild(style);
  }

  function addNavLink() {
    const nav = $("nav");
    if (nav && !$("[data-order-tracking-link]", nav)) {
      const link = document.createElement("a"); link.href = "./tracking.html"; link.textContent = "Lacak Pesanan"; link.setAttribute("data-order-tracking-link", ""); nav.appendChild(link);
    }
  }
  function showToast(message) { const toast = $("#toast"); if (!toast) return; toast.textContent = message; toast.classList.add("on"); setTimeout(() => toast.classList.remove("on"), 3000); }

  function drawHistory(panel, rows) {
    if (!rows.length) { panel.innerHTML = '<h3>Riwayat pesanan dihapus</h3><p>Belum ada pesanan yang dihapus.</p>'; return; }
    const body = rows.map((row) => { const order = row.order_data || {}; const items = Array.isArray(order.items) ? order.items.map((item) => typeof item === "string" ? item : (item.quantity || item.q || 1) + "× " + (item.name || item.n || "Menu")).join(", ") : ""; return '<tr><td>' + esc(row.order_id) + '</td><td>' + esc(new Date(row.deleted_at).toLocaleString("id-ID")) + '</td><td>' + esc(order.customer_name || "") + '</td><td>' + esc(items) + '</td><td>Rp' + Number(order.total || 0).toLocaleString("id-ID") + '</td><td>' + esc(order.status || "") + '</td></tr>'; }).join("");
    panel.innerHTML = '<h3>Riwayat pesanan dihapus</h3><p>Arsip pesanan yang dihapus dari daftar aktif.</p><div class="history-scroll"><table><thead><tr><th>ID</th><th>Dihapus</th><th>Nama TikTok</th><th>Pesanan</th><th>Total</th><th>Status</th></tr></thead><tbody>' + body + '</tbody></table></div>';
  }
  async function loadHistory(panel) {
    panel.innerHTML = "<h3>Riwayat pesanan dihapus</h3><p>Memuat arsip…</p>";
    try { const supabase = await db(); const { data: sessionData, error: sessionError } = await supabase.auth.getSession(); if (sessionError) throw sessionError; if (!sessionData.session || sessionData.session.user.email !== ADMIN_EMAIL) throw new Error("Silakan masuk sebagai Admin untuk melihat riwayat."); const { data, error } = await supabase.from("deleted_orders_history").select("order_id,deleted_at,order_data").order("deleted_at", { ascending: false }).limit(500); if (error) throw error; drawHistory(panel, data || []); } catch (error) { panel.innerHTML = '<h3>Riwayat pesanan dihapus</h3><p>' + esc(error.message || "Riwayat gagal dimuat.") + '</p><p>Pastikan migration SQL fitur arsip sudah dijalankan di Supabase.</p>'; }
  }

  function findOrderIdFromCard(card) {
    const id = card.querySelector(".oid")?.textContent?.trim();
    if (id) return id;
    const text = card.textContent || "";
    const match = text.match(/RM-[A-Z0-9]+/i);
    return match ? match[0] : "";
  }

  async function printOrder(id) {
    let order = null;
    if (typeof orders !== "undefined") order = orders.find((item) => item.id === id);
    if (!order) {
      try { const supabase = await db(); const { data, error } = await supabase.from("orders").select("*").eq("id", id).maybeSingle(); if (error) throw error; order = data; } catch (error) { showToast("Pesanan gagal dimuat untuk dicetak."); return; }
    }
    if (!order) return showToast("Pesanan tidak ditemukan.");
    const items = Array.isArray(order.items) ? order.items : [];
    const itemRows = items.map((item) => { const name = typeof item === "string" ? item : (item.name || item.n || "Menu"); const qty = typeof item === "string" ? 1 : (item.quantity || item.q || 1); const price = typeof item === "string" ? 0 : Number(item.subtotal || item.price || item.p || 0); return '<tr><td>' + esc(qty + "× " + name) + '</td><td>Rp' + Number(price).toLocaleString("id-ID") + '</td></tr>'; }).join("");
    const root = document.createElement("section"); root.className = "print-order-root";
    root.innerHTML = '<button class="no-print" type="button" style="float:right" onclick="window.print()">Cetak PDF</button><h2>' + esc(order.id) + '</h2><p class="print-date">' + esc(new Date(order.created_at || Date.now()).toLocaleString("id-ID")) + '</p><h3>Data pelanggan</h3><dl><dt>Nama TikTok</dt><dd>' + esc(order.customer_name || "-") + '</dd><dt>No. HP</dt><dd>' + esc(order.phone || "-") + '</dd><dt>Pengambilan</dt><dd>' + esc(order.pickup_method || "-") + '</dd><dt>Pembayaran</dt><dd>' + esc(order.payment_method || "-") + '</dd><dt>Catatan</dt><dd>' + esc(order.notes || "-") + '</dd></dl><h3>Isi pesanan</h3><table>' + itemRows + '</table><div class="print-total"><span>Total</span><span>Rp' + Number(order.total || 0).toLocaleString("id-ID") + '</span></div>';
    document.body.appendChild(root); document.body.classList.add("order-print-mode");
    root.scrollIntoView();
    setTimeout(() => window.print(), 150);
    window.addEventListener("afterprint", () => { document.body.classList.remove("order-print-mode"); root.remove(); }, { once: true });
  }

  function makeJpg() { const list = $("#olist"); if (!list) return showToast("Daftar pesanan belum tersedia."); const cards = Array.from(list.querySelectorAll(".gc, tbody tr, .lr")); if (!cards.length) return showToast("Tidak ada pesanan untuk disimpan."); const lines = cards.map((card) => card.innerText.replace(/\s+/g," · ").trim().slice(0,180)); const width=1400,padding=48,lineHeight=42,headerHeight=112; const height=Math.min(12000,headerHeight+padding*2+lines.length*lineHeight); const canvas=document.createElement("canvas");canvas.width=width;canvas.height=height; const c=canvas.getContext("2d"); c.fillStyle="#fff6ef";c.fillRect(0,0,width,height);c.fillStyle="#235a5a";c.font="bold 36px Arial";c.fillText("Remind Me! — Daftar Pesanan",padding,65);c.fillStyle="#555";c.font="18px Arial";c.fillText(new Date().toLocaleString("id-ID"),padding,94);c.font="20px Arial";lines.slice(0,Math.floor((height-headerHeight-padding)/lineHeight)).forEach((line,i)=>{const y=headerHeight+i*lineHeight;c.fillStyle=i%2?"#fff":"#ffdfd0";c.fillRect(padding,y,width-padding*2,lineHeight);c.fillStyle="#30252a";c.fillText(line,padding+12,y+28,width-padding*2-24)});canvas.toBlob((blob)=>{if(!blob)return showToast("Gambar JPG gagal dibuat.");const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="daftar-pesanan.jpg";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)},"image/jpeg",.92); }

  function attachAdminTools() {
    const dash = $("#dash"), tools = dash && $(".tools", dash), list = $("#olist"); if (!dash || !tools || !list) return;
    if (!$("#jpg-orders")) { const jpg=document.createElement("button");jpg.id="jpg-orders";jpg.className="pill out";jpg.type="button";jpg.textContent="Unduh JPG";jpg.addEventListener("click",makeJpg);tools.insertBefore(jpg,$("#lo",tools)); }
    if (!$("#deleted-orders-toggle")) { const history=document.createElement("button");history.id="deleted-orders-toggle";history.className="pill out";history.type="button";history.textContent="Riwayat dihapus";history.addEventListener("click",()=>{let panel=$("#order-history-panel");if(!panel){panel=document.createElement("section");panel.id="order-history-panel";list.insertAdjacentElement("afterend",panel)}panel.classList.toggle("on");if(panel.classList.contains("on"))loadHistory(panel)});tools.insertBefore(history,$("#lo",tools)); }

    if (!list.dataset.orderPrintButtons) {
      list.dataset.orderPrintButtons="1";
      document.addEventListener("click",(event)=>{
        const card=event.target.closest(".gc,.lr,tbody tr");
        if (!card || event.target.closest("button,select,a")) return;
        const id=findOrderIdFromCard(card); if (id) printOrder(id);
      });
    }
  }

  function init(){ensureStyles();addNavLink();attachAdminTools();const observer=new MutationObserver(()=>{addNavLink();attachAdminTools();});observer.observe(document.body,{childList:true,subtree:true});}
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();
