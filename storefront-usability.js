(function () {
  "use strict";
  const STYLE_ID = "storefront-usability-overrides";
  const MAX_QUANTITY = 9999;

  function addStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = `
      /* Desktop-only submenu composition. */
      @media(min-width:900px){
        #menuwrap.cl{position:relative!important;box-sizing:border-box!important;display:grid!important;width:100%!important;max-width:none!important;margin:0!important;padding:24px clamp(24px,4vw,64px)!important;grid-template-columns:280px minmax(0,1fr)!important;column-gap:24px!important;align-items:start!important;background:var(--ab,var(--sec))!important}
        #menuwrap.cl #side.side{grid-column:1!important;grid-row:1!important;justify-self:start!important;align-self:start!important;position:sticky!important;top:88px!important;box-sizing:border-box!important;width:280px!important;min-width:280px!important;max-width:280px!important;height:auto!important;margin:0!important;padding:16px 14px!important;display:flex!important;flex-direction:column!important;gap:4px!important;overflow:visible!important;border:2px solid #2b2140!important;border-radius:24px!important;background:var(--bg,#fffaf4)!important;box-shadow:0 12px 28px -12px rgba(43,33,64,.4)!important}
        #menuwrap.cl #side.side .sh{display:block!important;margin:0 0 8px!important;padding:0 6px!important;font-size:16px!important}
        #menuwrap.cl #side.side a{display:flex!important;align-items:center!important;flex:none!important;box-sizing:border-box!important;width:100%!important;min-width:0!important;min-height:38px!important;padding:7px 9px!important;border:0!important;border-radius:12px!important;white-space:normal!important;overflow-wrap:anywhere!important;line-height:1.35!important;font-size:13.5px!important}
        #menuwrap.cl #side.side a.ss{margin-left:8px!important;width:calc(100% - 8px)!important}
        #menuwrap.cl .cm{grid-column:2!important;grid-row:1!important;min-width:0!important;width:100%!important;margin:0!important}
        #menuwrap.cl .cm>section{width:100%!important;max-width:none!important;margin:0!important;box-sizing:border-box!important}
        #menuwrap #sub{background-color:var(--ab,var(--sec1))!important;background-image:var(--pat,radial-gradient(rgba(106,63,176,.08) 1.5px,transparent 2px))!important;background-size:36px 36px!important}
      }

      /* Existing cart quantity behavior. */
      #cartBox .ci{align-items:center;gap:12px}
      #cartBox .ci>span:first-child{min-width:0;flex:1;overflow-wrap:anywhere}
      #cartBox .ci .qty{display:inline-flex;align-items:center;gap:7px;flex:none}
      #cartBox .manual-quantity{width:64px;min-width:64px;height:36px;padding:4px 6px;border:1px solid var(--teal,#235a5a);border-radius:8px;background:var(--card,#fff6ef);color:var(--ink,#235a5a);font:700 14px Nunito,system-ui,sans-serif;text-align:center;-moz-appearance:textfield}
      #cartBox .manual-quantity::-webkit-inner-spin-button,#cartBox .manual-quantity::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}
      #cartBox .qty button{width:36px;height:36px;flex:none}
      #snow,.sf,.fx{display:none!important;animation:none!important}
      .wob,h1.wob,h2.wob,h3.wob,.logo.wob{animation:none!important;transform:none!important}
    `;
    document.head.appendChild(style);
  }

  function getCartItemId(row) {
    const button = row.querySelector("[data-u],[data-d]");
    return button ? (button.dataset.u || button.dataset.d || "") : "";
  }

  function addManualQuantityInputs() {
    const cart = document.getElementById("cartBox");
    if (!cart) return;
    cart.querySelectorAll(".ci").forEach((row) => {
      const controls = row.querySelector(".qty");
      if (!controls) return;
      const buttons = Array.from(controls.querySelectorAll("button"));
      const minus = buttons.find((button) => button.hasAttribute("data-d"));
      const plus = buttons.find((button) => button.hasAttribute("data-u"));
      if (!minus || !plus) return;
      const itemId = getCartItemId(row);
      if (!itemId) return;
      let input = controls.querySelector(".manual-quantity");
      const oldCountNode = Array.from(controls.childNodes).find((node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim());
      const current = Number(oldCountNode && oldCountNode.textContent.trim()) || (input ? Number(input.value) : 1);
      if (oldCountNode) oldCountNode.remove();
      if (!input) {
        input = document.createElement("input");
        input.type = "number";input.className = "manual-quantity";input.min = "1";input.max = String(MAX_QUANTITY);input.step = "1";input.inputMode = "numeric";
        input.setAttribute("aria-label", "Ketik jumlah pesanan");input.title = "Ketik jumlah yang diinginkan";input.dataset.itemId = itemId;
        input.addEventListener("click", (event) => event.stopPropagation());
        input.addEventListener("keydown", (event) => {if (event.key === "Enter") {event.preventDefault();input.blur();}});
        controls.insertBefore(input, plus);
      }
      input.value = String(current);input.defaultValue = String(current);input.dataset.itemId = itemId;
    });
  }

  document.addEventListener("change", (event) => {
    const input = event.target.closest && event.target.closest("#cartBox .manual-quantity");
    if (!input) return;
    const requested = Number(input.value);
    if (!Number.isSafeInteger(requested) || requested < 1 || requested > MAX_QUANTITY) {
      input.setCustomValidity("Masukkan angka bulat antara 1 dan " + MAX_QUANTITY + ".");input.reportValidity();input.value = input.defaultValue;return;
    }
    input.setCustomValidity("");
    const id = input.dataset.itemId;
    const current = Number(input.defaultValue) || 1;
    if (requested === current) return;
    if (typeof window.add !== "function" || typeof window.showCart !== "function") return;
    window.add(id, requested - current);window.showCart();
  }, true);

  function init() {
    addStyles();addManualQuantityInputs();
    const observer = new MutationObserver(() => {addStyles();addManualQuantityInputs();});
    observer.observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
})();
