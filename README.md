# Kukul Hoca Koçluk (`kukulhoca.com`)

LGS ve YKS öğrencileri, velileri ve koçlar için haftalık plan, deneme/net analizi, konu/kaynak takibi ve veli raporu platformu.

## Yayın ve Altyapı Notları
- Ön yüz GitHub Pages (`kukulhoca.com`) üzerinde statik olarak yayınlanır (`index.html`, `sw.js`, `manifest.webmanifest`, `img/`, `kilavuz/`).
- Arka uç Google Apps Script (`apps-script/`, `.gitignore` ile repo dışında tutulur) ve Google E-Tablolar üzerinden çalışır.
- `_headers` ve `functions/api.js` dosyaları GitHub Pages üzerinde çalışmaz; **Cloudflare Pages'e taşınırsa geçerli olur** (bu nedenle repoda korunmaktadır).
- Canlı ders uygulamasının kaynak klasörü `b1lge/` dizinindedir. GitHub Pages bu klasörü `_config.yml` ile dışarıda bırakır.
