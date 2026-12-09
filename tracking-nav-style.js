(function () {
  "use strict";
  const STYLE_ID = "tracking-nav-button-style";
  const LINK_SELECTOR = 'nav a[data-order-tracking-link]';

  function applyStyle() {
    if (!document.getElementById(STYLE_ID)) {
      const style = document.createElement("style");
      style.id = STYLE_ID;
      style.textContent = `
        nav a[data-order-tracking-link]{
          display:inline-flex;
          align-items:center;
          justify-content:center;
          flex:none;
          min-height:44px;
          padding:9px 20px;
          border-radius:99px;
          font:inherit;
          font-weight:700;
          font-size:14px;
          line-height:1.2;
          text-decoration:none;
          white-space:nowrap;
          cursor:pointer;
        }
        @media(max-width:700px){
          nav a[data-order-tracking-link]{padding:8px 14px;font-size:13px}
        }
        /* Desktop only: make the menu section full bleed, remove the broken
           four-track placement, and bring the sidebar next to the products. */
        @media(min-width:900px){
          body:has(#menuwrap.cl:not(.off)){background:var(--ab,var(--sec))!important}
          #menuwrap.cl:not(.off){
            display:grid!important;
            box-sizing:border-box!important;
            position:relative!important;
            left:auto!important;
            width:calc(100% + 60px)!important;
            max-width:none!important;
            margin:0 0 0 -60px!important;
            padding:24px clamp(48px,calc((100vw - 1420px)/2),180px) 48px!important;
            grid-template-columns:minmax(260px,290px) minmax(0,1fr)!important;
            column-gap:clamp(24px,3vw,42px)!important;
            align-items:start!important;
            background:var(--ab,var(--sec))!important;
          }
          #menuwrap.cl:not(.off) #side.side{
            grid-column:1!important;
            grid-row:1!important;
            justify-self:stretch!important;
            align-self:start!important;
            position:sticky!important;
            top:88px!important;
            box-sizing:border-box!important;
            width:100%!important;
            min-width:0!important;
            max-width:290px!important;
            height:auto!important;
            margin:0!important;
            padding:18px 16px!important;
            overflow:visible!important;
            display:flex!important;
            flex-direction:column!important;
            align-items:stretch!important;
            gap:5px!important;
            border:1.5px solid color-mix(in srgb,var(--ink,#235a5a) 78%,transparent)!important;
            border-radius:24px!important;
            background:var(--bg,#fffaf4)!important;
            box-shadow:0 16px 34px -18px rgba(43,33,64,.42)!important;
          }
          #menuwrap.cl:not(.off) #side.side .sh{
            display:block!important;
            margin:0 0 8px!important;
            padding:0 8px!important;
            font-size:16px!important;
          }
          #menuwrap.cl:not(.off) #side.side a{
            display:flex!important;
            align-items:center!important;
            width:100%!important;
            min-width:0!important;
            min-height:36px!important;
            padding:7px 9px!important;
            border:0!important;
            border-radius:12px!important;
            white-space:normal!important;
            overflow-wrap:anywhere!important;
            line-height:1.35!important;
            font-size:13px!important;
          }
          #menuwrap.cl:not(.off) #side.side a.ss{margin-left:8px!important;width:calc(100% - 8px)!important}
          #menuwrap.cl:not(.off) .cm{
            grid-column:2!important;
            grid-row:1!important;
            min-width:0!important;
            width:100%!important;
            margin:0!important;
          }
          #menuwrap.cl:not(.off) .cm>section{width:100%!important;min-width:0!important;margin:0!important}
          #menuwrap.cl:not(.off) #sub{
            background-color:var(--ab,var(--sec1))!important;
            background-image:var(--pat,radial-gradient(rgba(106,63,176,.08) 1.5px,transparent 2px))!important;
            background-size:36px 36px!important;
          }
        }
      `;
      document.head.appendChild(style);
    }

    const link = document.querySelector(LINK_SELECTOR);
    const cart = document.getElementById("cartBtn");
    if (!link || !cart) return;

    // Reuse Cart's theme/button classes, so the tracking link follows the active palette.
    link.className = cart.className;
    link.classList.add("tracking-nav-button");
    link.setAttribute("role", "button");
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
