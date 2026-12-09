(function () {
  "use strict";
  const STYLE_ID = "storefront-usability-overrides";
  const MAX_QUANTITY = 9999;

  function addStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = `
      /* Cart: keep only the manual quantity input and the +/- controls. */
      #cartBox .ci{align-items:center;gap:12px}
      #cartBox .ci>span:first-child{min-width:0;flex:1;overflow-wrap:anywhere}
      #cartBox .ci .qty{display:inline-flex;align-items:center;gap:7px;flex:none}
      #cartBox .manual-quantity{width:64px;min-width:64px;height:36px;padding:4px 6px;border:1px solid var(--teal,#235a5a);border-radius:8px;background:var(--card,#fff6ef);color:var(--ink,#235a5a);font:700 14px Nunito,system-ui,sans-serif;text-align:center;-moz-appearance:textfield}
      #cartBox .manual-quantity::-webkit-inner-spin-button,#cartBox .manual-quantity::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}
      #cartBox .qty button{width:36px;height:36px;flex:none}
      /* Hide seasonal falling decorations and tap effects across all screen sizes. */
      #snow,.sf,.fx{display:none!important;animation:none!important}
      /* Sidebar card styling, kept centered in its grid column. */
      #side.side{box-sizing:border-box;width:clamp(230px,26vw,310px);min-width:230px;max-width:310px;padding:16px 14px;overflow:visible;background:var(--bg,#fff6ef);border:2px solid var(--ink,#235a5a);border-radius:24px;box-shadow:0 12px 28px -12px rgba(43,33,64,.4)}
      #side.side .sh{display:block;margin:0 0 8px;font-size:16px}
      #side.side a{display:flex;align-items:flex-start;gap:7px;width:100%;padding:8px 9px;white-space:normal;overflow-wrap:anywhere;word-break:normal;line-height:1.4;font-size:14px}
      #side.side a .badge{flex:none;white-space:nowrap}
      #menuwrap.cl{grid-template-columns:minmax(230px,310px) minmax(0,1fr)}
      /* Suppress heading wobble. */
      .wob,h1.wob,h2.wob,h3.wob,.logo.wob{animation:none!important;transform:none!important}
      @media(min-width:900px){
        /* Keep the sidebar visually centered and close to the menu content. */
        #menuwrap.cl{width:min(100%,1480px)!important;margin-inline:auto!important;grid-template-columns:minmax(260px,300px) minmax(0,1fr)!important;column-gap:clamp(20px,2.2vw,32px)!important;align-items:start!important}
        #menuwrap.cl #side.side{width:min(100%,290px)!important;min-width:0!important;max-width:290px!important;justify-self:end!important;align-self:start!important;margin:24px 0!important;position:sticky;top:88px}
        #menuwrap.cl .cm{min-width:0!important}
      }
      @media(max-width:899px){
        #menuwrap.cl{grid-template-columns:minmax(0,1fr)!important;row-gap:0!important}
        #side.side{width:100%;min-width:0;max-width:none;padding:12px;display:grid;grid-template-columns:minmax(0,1fr);gap:4px}
        #side.side .sh{grid-column:1/-1}
        #side.side a{font-size:13px;padding:8px 7px}
        #menuwrap.cl #side.side{margin:12px 12px 0!important;width:calc(100% - 24px)!important}
        #menuwrap.cl #side.side+.cm section{padding-top:8px!important}
        #menuwrap.cl #side.side+.cm .back{margin-top:0!important;margin-bottom:8px!important}
        #sub .back{margin-top:0!important;margin-bottom:8px!important}
      }
      @media(max-width:390px){#side.side{grid-template-columns:minmax(0,1fr)}#cartBox .manual-quantity{width:56px;min-width:56px}}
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
      const oldCountNode = Array.from(controls.childNodes).find((node) =>
        node.nodeType === Node.TEXT_NODE && node.textContent.trim()
      );
      const current = Number(oldCountNode && oldCountNode.textContent.trim()) ||
        (input ? Number(input.value) : 1);

      if (oldCountNode) oldCountNode.remove();

      if (!input) {
        input = document.createElement("input");
        input.type = "number";
        input.className = "manual-quantity";
        input.min = "1";
        input.max = String(MAX_QUANTITY);
        input.step = "1";
        input.inputMode = "numeric";
        input.setAttribute("aria-label", "Ketik jumlah pesanan");
        input.title = "Ketik jumlah yang diinginkan";
        input.dataset.itemId = itemId;
        input.addEventListener("click", (event) => event.stopPropagation());
        input.addEventListener("keydown", (event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            input.blur();
          }
        });
        controls.insertBefore(input, plus);
      }

      input.value = String(current);
      input.defaultValue = String(current);
      input.dataset.itemId = itemId;
    });
  }

  document.addEventListener("change", (event) => {
    const input = event.target.closest && event.target.closest("#cartBox .manual-quantity");
    if (!input) return;

    const requested = Number(input.value);
    if (!Number.isSafeInteger(requested) || requested < 1 || requested > MAX_QUANTITY) {
      input.setCustomValidity("Masukkan angka bulat antara 1 dan " + MAX_QUANTITY + ".");
      input.reportValidity();
      input.value = input.defaultValue;
      return;
    }

    input.setCustomValidity("");
    const row = input.closest(".ci");
    const id = input.dataset.itemId;
    if (!row) return;

    const current = Number(input.defaultValue) || 1;
    if (requested === current) return;
    if (typeof window.add !== "function" || typeof window.showCart !== "function") return;

    window.add(id, requested - current);
    window.showCart();
  }, true);

  function init() {
    addStyles();
    addManualQuantityInputs();
    const observer = new MutationObserver(() => {
      addStyles();
      addManualQuantityInputs();
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
