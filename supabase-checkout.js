/* Supabase checkout integration for index.html */
(function () {
  const SUPABASE_URL = "https://eedlpkrxndlhvzraevkc.supabase.co";
  const SUPABASE_ANON_KEY = "sb_publishable_fx7qBiPijwKVs8bJ2MQwXA_yBNee030";
  const ORDERS_TABLE = "orders";

  function loadSupabase() {
    return new Promise((resolve, reject) => {
      if (window.supabase && window.supabase.createClient) {
        resolve(window.supabase);
        return;
      }

      const existing = document.querySelector('script[data-supabase-client]');
      if (existing) {
        existing.addEventListener("load", () => resolve(window.supabase));
        existing.addEventListener("error", () => reject(new Error("Could not load Supabase client")));
        return;
      }

      const script = document.createElement("script");
      script.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";
      script.crossOrigin = "anonymous";
      script.dataset.supabaseClient = "true";
      script.onload = () => resolve(window.supabase);
      script.onerror = () => reject(new Error("Could not load Supabase client"));
      document.head.appendChild(script);
    });
  }

  let clientPromise = null;

  function getClient() {
    if (!clientPromise) {
      clientPromise = loadSupabase()
        .then((sdk) => sdk.createClient(SUPABASE_URL, SUPABASE_ANON_KEY));
    }
    return clientPromise;
  }

  async function saveOrder(order) {
    try {
      const client = await getClient();
      const { error } = await client
        .from(ORDERS_TABLE)
        .insert([order]);

      if (error) throw error;
      return { ok: true };
    } catch (error) {
      console.error("Supabase checkout error:", error);
      return { ok: false, error };
    }
  }

  window.supabaseCheckout = {
    saveOrder,
    table: ORDERS_TABLE
  };

  function readCheckoutOrder() {
    const nameInput = document.getElementById("nm");
    const phoneInput = document.getElementById("hp");
    const addressInput = document.getElementById("ad");

    if (!nameInput || !phoneInput) return null;

    const methodInput = document.querySelector('input[name="md"]:checked');
    const paymentInput = document.querySelector('input[name="py"]:checked');

    const name = nameInput.value.trim();
    const phone = phoneInput.value.trim();
    if (!name || !phone) return null;

    const items = [];
    document.querySelectorAll("#coBox .ci").forEach((row) => {
      const spans = row.querySelectorAll("span");
      if (spans.length === 2) {
        items.push({
          description: spans[0].textContent.trim(),
          price: spans[1].textContent.trim()
        });
      }
    });

    const totalElement = document.querySelector("#coBox .tot span:last-child");

    return {
      name,
      phone,
      method: methodInput ? methodInput.value : null,
      payment: paymentInput ? paymentInput.value : null,
      address: addressInput ? addressInput.value.trim() : "",
      items,
      total: totalElement ? totalElement.textContent.trim() : "",
      created_at: new Date().toISOString()
    };
  }

  document.addEventListener("click", (event) => {
    const button = event.target.closest("#pay");
    if (!button) return;

    const order = readCheckoutOrder();
    if (!order) return;

    queueMicrotask(async () => {
      const result = await saveOrder(order);
      if (!result.ok) {
        const message = document.createElement("p");
        message.style.color = "var(--coral)";
        message.textContent = "Pesanan dibuat, tetapi belum tersimpan ke Supabase: " +
          (result.error && result.error.message ? result.error.message : "Unknown error");
        const box = document.getElementById("coBox");
        if (box) box.appendChild(message);
      }
    });
  });
})();
