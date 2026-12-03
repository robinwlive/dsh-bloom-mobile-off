/* dsh-bloom-mobile-off v0.1.0 —— 浏览器半侧。
 *
 * 只做一件事：在手机上把 dsh-bloom-theme 的效果整体摘掉，桌面端一行不动。
 *
 * 为什么要在 DOM 上摘而不用 CSS 覆盖：
 * Bloom 的玻璃/材质规则是按 `html body[data-bloom-variant] ...` 这种
 * 属性作用域生成的，特异性比宿主高，而且会在切换主题时重写 body 属性、
 * 重注 <style>。所以这里不跟它比特异性，而是让它「不成立」：
 *   1. 摘掉 body/html 上的 data-bloom-*（那批规则全部失配）；
 *   2. 移掉 <style data-plugin-css="dsh-bloom-theme/*"> 那几张样式表；
 *   3. 藏掉 Bloom 自己渲染的切换器 / 装饰层（它们在 shell overlay 里，
 *      手机上是「列表点不动」的另一个嫌疑源）；
 *   4. 用 MutationObserver 盯着，Bloom 若重新写回就再摘一次。
 *
 * 桌面端：isMobile() 为 false，apply 直接 return，不产生任何副作用。
 * 想在某台手机上暂时放行：localStorage['dsh-bloom-mobile-off'] = '0' 后刷新。
 */

(() => {
  const PLUGIN_ID = "dsh-bloom-mobile-off";
  const FORCE_KEY = "dsh-bloom-mobile-off";
  const STYLE_SELECTOR = 'style[data-plugin-css^="dsh-bloom-theme/"]';
  const HIDE_ID = "dsh-bloom-mobile-off-css";
  const HIDE_CSS =
    '[id^="dsh-bloom"],[data-bloom-slot],[class*="dsh-bloom"]{display:none!important}';
  const BLOOM_ATTRS = [
    "data-bloom-variant",
    "data-bloom-glass",
    "data-bloom-motion",
    "data-bloom-material",
    "data-bloom-density",
    "data-bloom-ambience-light",
    "data-bloom-ambience-dark",
    "data-bloom-meteor-speed",
    "data-bloom-meteor-density",
    "data-bloom-typing",
    "data-bloom-live-turn",
    "data-bloom-update"
  ];

  function readForce() {
    try {
      return localStorage.getItem(FORCE_KEY);
    } catch {
      return null;
    }
  }

  function isMobile() {
    const forced = readForce();
    if (forced === "0") return false;
    if (forced === "1") return true;
    const nav = window.navigator || {};
    const ua = String(nav.userAgent || "");
    const touch = (nav.maxTouchPoints || 0) > 0;
    // 手持设备 UA：Android / iPhone / iPad / HarmonyOS
    if (/android|iphone|ipod|ipad|harmonyos/i.test(ua)) return true;
    // iPadOS 13+ 的「请求桌面网站」UA 是 Macintosh，只能靠触点判断
    if (/macintosh/i.test(ua) && (nav.maxTouchPoints || 0) > 1) return true;
    // UA 认不出来但确实是触屏窄屏（部分国产浏览器会改 UA）
    try {
      return (
        touch &&
        window.matchMedia("(pointer: coarse)").matches &&
        window.matchMedia("(max-width: 767px)").matches
      );
    } catch {
      return false;
    }
  }

  function stripBloom(doc) {
    const el = doc.documentElement;
    const body = doc.body;
    for (const node of [el, body]) {
      if (!node || typeof node.removeAttribute !== "function") continue;
      for (const name of BLOOM_ATTRS) node.removeAttribute(name);
    }
    const styled = doc.querySelectorAll(STYLE_SELECTOR);
    for (let i = styled.length - 1; i >= 0; i -= 1) styled[i].remove();
  }

  function install() {
    const doc = document;
    let queued = false;
    let disposed = false;
    let attrObserver = null;
    let styleObserver = null;
    let observedBody = null;

    const ensureHideCss = () => {
      if (doc.getElementById(HIDE_ID)) return;
      const style = doc.createElement("style");
      style.id = HIDE_ID;
      style.textContent = HIDE_CSS;
      (doc.head || doc.documentElement).appendChild(style);
    };

    const sweep = () => {
      if (disposed) return;
      stripBloom(doc);
      ensureHideCss();
      observe();
    };

    const observe = () => {
      if (!styleObserver && doc.head) {
        styleObserver = new MutationObserver(schedule);
        styleObserver.observe(doc.head, { childList: true });
      }
      const body = doc.body;
      if (body && observedBody !== body && attrObserver) {
        attrObserver.observe(body, { attributes: true, attributeFilter: BLOOM_ATTRS });
        observedBody = body;
      }
    };

    function schedule() {
      if (queued || disposed) return;
      queued = true;
      queueMicrotask(() => {
        queued = false;
        sweep();
      });
    }

    attrObserver = new MutationObserver(schedule);
    if (doc.documentElement) {
      attrObserver.observe(doc.documentElement, {
        attributes: true,
        attributeFilter: BLOOM_ATTRS
      });
    }
    sweep();
    if (doc.readyState === "loading") {
      doc.addEventListener("DOMContentLoaded", schedule, { once: true });
    }
    window.addEventListener("pageshow", onPageShow);

    function onPageShow(event) {
      if (event && event.persisted) schedule();
    }

    return () => {
      disposed = true;
      attrObserver.disconnect();
      styleObserver?.disconnect();
      window.removeEventListener("pageshow", onPageShow);
    };
  }

  window.__dshBloomMobileOff = { isMobile, stripBloom, install, FORCE_KEY };

  window.__ModuleLoader__.load({
    id: PLUGIN_ID,
    factory: () => {
      const exports = {};
      Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
      exports.inject = [];
      exports.apply = function apply(ctx) {
        if (typeof document === "undefined") return;
        try {
          if (!isMobile()) return;
          const dispose = install();
          if (typeof ctx?.effect === "function") {
            ctx.effect(() => dispose, "dsh-bloom-mobile-off: mobile guard");
          }
        } catch (error) {
          // 守卫自己出错也绝不拖累宿主：Bloom 保持原样，用户最多回到「不好用」
          console.warn("[dsh-bloom-mobile-off] guard failed:", error);
        }
      };
      return exports;
    }
  });
})();
