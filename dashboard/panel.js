// Custom panel element that embeds the React dashboard in an iframe.
// Uses Vite's build manifest to resolve the current asset hashes,
// then constructs the page via srcdoc so we never serve a stale
// index.html from the browser cache.
//
// IMPORTANT: Uses iframe.srcdoc (not blob: URLs) because blob: iframes
// get a null/opaque origin on iOS Safari/WKWebView, which blocks
// window.top access and prevents inheriting HA's WebSocket connection.
class CustomDashboardPanel extends HTMLElement {
  connectedCallback() {
    const base = "/local/custom-dashboard";

    // Style the host element. height:100% alone can collapse to a fraction
    // of the screen if an ancestor in HA's own layout mis-measures its
    // height (a known class of panel_custom bug — HA's own fix for
    // ha-panel-custom was the same 100vh/100dvh fallback chain, anchoring
    // to the true viewport instead of a possibly-broken ancestor chain).
    // flex-shrink:0 + min-height are required too: if HA places this element
    // inside a flex container that's itself short, a flex item gets shrunk
    // below its specified height by default regardless of that height value
    // (confirmed via DevTools: computed height matched the shrunk container,
    // not the 100dvh we declared, on desktop Brave after HA 2026.11).
    this.style.cssText =
      "display:block;width:100%;height:100%;height:100vh;height:100dvh;" +
      "min-height:100vh;min-height:100dvh;flex-shrink:0;flex-grow:1;";

    fetch(`${base}/.vite/manifest.json?_=${Date.now()}`)
      .then((r) => r.json())
      .then((manifest) => {
        const entry = manifest["index.html"];
        if (!entry?.file) throw new Error("no entry in manifest");

        const js = `${base}/${entry.file}`;
        const cssLinks = (entry.css || [])
          .map((c) => `<link rel="stylesheet" href="${base}/${c}">`)
          .join("\n    ");

        const html = `<!doctype html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
    <meta name="apple-mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
    <meta name="theme-color" content="#0f0f14">
    ${cssLinks}
</head>
<body>
    <div id="root"></div>
    <script type="module" src="${js}"><\/script>
</body>
</html>`;

        this._appendIframe(html);
      })
      .catch(() => {
        // Fallback: load index.html directly (cache-busted with timestamp)
        const iframe = document.createElement("iframe");
        iframe.src = `${base}/index.html?v=${Date.now()}`;
        iframe.style.cssText =
          "border:0;width:100%;height:100%;height:100vh;height:100dvh;" +
          "min-height:100vh;min-height:100dvh;flex-shrink:0;display:block;";
        this.appendChild(iframe);
        this._forwardVisibility(iframe);
      });
  }

  _appendIframe(srcdocHtml) {
    const iframe = document.createElement("iframe");
    iframe.srcdoc = srcdocHtml;
    iframe.style.cssText =
      "border:0;width:100%;height:100%;height:100vh;height:100dvh;" +
      "min-height:100vh;min-height:100dvh;flex-shrink:0;display:block;";
    this.appendChild(iframe);
    this._forwardVisibility(iframe);
  }

  // Forward visibilitychange from the parent document into the iframe.
  // iOS WKWebView fires visibilitychange on the top-level document but
  // NOT inside iframes — @hakit/core's suspend/resume depends on it.
  _forwardVisibility(iframe) {
    document.addEventListener("visibilitychange", () => {
      try {
        const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
        if (iframeDoc) {
          iframeDoc.dispatchEvent(new Event("visibilitychange"));
        }
      } catch { /* cross-origin — ignore */ }
    });
  }
}
customElements.define("custom-dashboard-panel", CustomDashboardPanel);
