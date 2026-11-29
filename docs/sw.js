// Offline cache for the Science Bowl practice site. Generated from tools/sw.template.js.
const VERSION = 'sb-dcf509bf57';
const FILES = ["./",".nojekyll","assets/app.js","assets/fonts/ibm-plex-mono-latin-400-normal.woff2","assets/fonts/ibm-plex-mono-latin-500-normal.woff2","assets/fonts/ibm-plex-sans-latin-400-normal.woff2","assets/fonts/ibm-plex-sans-latin-500-normal.woff2","assets/fonts/ibm-plex-sans-latin-600-normal.woff2","assets/fonts/source-serif-4-latin-wght-italic.woff2","assets/fonts/source-serif-4-latin-wght-normal.woff2","assets/icon-180.png","assets/icon-192.png","assets/icon-512.png","assets/icon.svg","assets/style.css","assets/widgets.js","data/content.js","fig/estat-1.webp","fig/estat-2.webp","fig/estat-3.webp","fig/estat-4.webp","fig/estat-5.webp","fig/gravity-1.webp","fig/gravity-2.webp","fig/gravity-3.webp","fig/gravity-4.webp","fig/optics-1.webp","fig/optics-2.webp","fig/optics-3.webp","fig/optics-4.webp","fig/optics-5.webp","fig/photons-1.webp","fig/photons-2.webp","fig/photons-3.webp","fig/photons-4.webp","fig/photons-5.webp","fig/photons-6.webp","fig/photons-7.webp","fig/photons-8.webp","fig/stars-1.webp","fig/stars-2.webp","fig/stars-3.webp","fig/stars-4.webp","manifest.webmanifest","vendor/katex/fonts/KaTeX_AMS-Regular.woff2","vendor/katex/fonts/KaTeX_Caligraphic-Bold.woff2","vendor/katex/fonts/KaTeX_Caligraphic-Regular.woff2","vendor/katex/fonts/KaTeX_Fraktur-Bold.woff2","vendor/katex/fonts/KaTeX_Fraktur-Regular.woff2","vendor/katex/fonts/KaTeX_Main-Bold.woff2","vendor/katex/fonts/KaTeX_Main-BoldItalic.woff2","vendor/katex/fonts/KaTeX_Main-Italic.woff2","vendor/katex/fonts/KaTeX_Main-Regular.woff2","vendor/katex/fonts/KaTeX_Math-BoldItalic.woff2","vendor/katex/fonts/KaTeX_Math-Italic.woff2","vendor/katex/fonts/KaTeX_SansSerif-Bold.woff2","vendor/katex/fonts/KaTeX_SansSerif-Italic.woff2","vendor/katex/fonts/KaTeX_SansSerif-Regular.woff2","vendor/katex/fonts/KaTeX_Script-Regular.woff2","vendor/katex/fonts/KaTeX_Size1-Regular.woff2","vendor/katex/fonts/KaTeX_Size2-Regular.woff2","vendor/katex/fonts/KaTeX_Size3-Regular.woff2","vendor/katex/fonts/KaTeX_Size4-Regular.woff2","vendor/katex/fonts/KaTeX_Typewriter-Regular.woff2","vendor/katex/katex.min.css","vendor/katex/katex.min.js"];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok && /\.(pdf|webp|png|svg|woff2)$/.test(new URL(req.url).pathname)) {
        const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy));
      }
      return res;
    }).catch(() => caches.match('./')))
  );
});
