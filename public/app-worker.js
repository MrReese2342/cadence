// Only handle dashboard navigations. Never intercept API calls or store user data.
self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (
    request.mode !== "navigate" ||
    request.method !== "GET" ||
    url.origin !== self.location.origin ||
    url.pathname !== "/app"
  )
    return;
  event.respondWith(
    fetch(request).catch(() => {
      const fr = self.navigator.language.startsWith("fr");
      return new Response(
        `<!doctype html><html lang="${fr ? "fr" : "en"}">
      <meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
      <title>Cadence</title>
      <style>
        body{margin:0;display:grid;place-items:center;min-height:100dvh;background:radial-gradient(ellipse at top,#16342f,#101114 68%);color:white;font:16px system-ui;text-align:center}
        main{padding:24px;max-width:22rem}b{color:#73edc4;font-size:21px}
        h1{letter-spacing:-.04em}p{color:#c8d2cf;line-height:1.55}
        a{display:inline-block;background:#73edc4;color:#101114;text-decoration:none;padding:14px 28px;border-radius:28px;font-weight:700;margin-top:12px}
      </style><main><b>Cadence</b>
      <h1>${fr ? "Connexion indisponible" : "Can’t connect"}</h1>
      <p>${fr ? "Vérifiez votre connexion pour retrouver vos suivis et enregistrer vos progrès." : "Check your internet connection to see your trackers and log progress."}</p>
      <a href="/app">${fr ? "Réessayer" : "Try again"}</a></main></html>`,
        {
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": "no-store",
            "Content-Security-Policy":
              "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",
          },
        },
      );
    }),
  );
});
