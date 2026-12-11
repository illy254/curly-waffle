(function () {
  "use strict";
  const STYLE_ID = "tracking-nav-button-style";
  const LINK_SELECTOR = 'nav a[data-order-tracking-link]';

  function applyStyle() {
    if (!document.getElementById(STYLE_ID)) {
      const style = document.createElement("style");
      style.id = STYLE_ID;
      style.textContent = `
        /* The base .cl rule overrides the generic .off utility. Ensure the
           menu wrapper (and its sidebar) is hidden on Home at every viewport. */
        #menuwrap.cl.off{display:none!important}
        nav a[data-order-tracking-link]{
          display:inline-flex;align-items:center;justify-content:center;flex:none;
          min-height:44px;padding:9px 20px;border-radius:99px;font:inherit;
          font-weight:700;font-size:14px;line-height:1.2;text-decoration:none;
          white-space:nowrap;cursor:pointer;
        }
        @media(max-width:700px){nav a[data-order-tracking-link]{padding:8px 14px;font-size:13px}}
      `;
      document.head.appendChild(style);
    }

    const link = document.querySelector(LINK_SELECTOR);
    const cart = document.getElementById("cartBtn");
    if (link && cart) {
      link.className = cart.className;
      link.classList.add("tracking-nav-button");
      link.setAttribute("role", "button");
    }
  }

  function init() {
    applyStyle();
    const observer = new MutationObserver(applyStyle);
    observer.observe(document.body, { childList: true, subtree: true });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-pal", "data-theme"] });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
})();
