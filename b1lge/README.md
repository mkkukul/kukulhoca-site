# b1lge

b1lge, öğretmen ve en fazla on öğrenci için Türkçe canlı ders sınıfıdır. Kaynak klasör `b1lge/` dizinindedir. Ekran paylaşımı, tahta çizimi, canlı test ve sınıf yönetimi tek odada toplanır.

Grok Build yayını Next.js Node çalışma zamanını kullanır: `npm run build` ve `npm start`. Cloudflare Workers yayını aynı uygulamayı `@opennextjs/cloudflare` ile paketler. `npm run build` Grok Build için değişmez.

## Çalıştırma

```bash
npm install
npm run dev
```

Üretim, Grok Build ve yerel Node:

```bash
npm run build
npm start
```

Cloudflare Realtime kimlik bilgileri yoksa uygulama önizleme kipinde açılır. Kamera, ekran paylaşımı, çizim, canlı test ve güvenlik menüsü bu kipte denenebilir.

## kukulhoca.com girişi

- `kukulhoca.com` düğmesi kullanıcıyı `https://61lge.kukulhoca.com/auth/sso?ticket=<64 hex>` adresine gönderir.
- Bilet `/^[0-9a-f]{64}$/i` biçiminde değilse üst sistem çağrılmaz. Geçerli bilet tek seferliktir ve 60 saniye yaşar; doğrulama yinelenmez.
- Doğrudan giriş: ana sayfa yalnızca kukulhoca.com girişini gösterir. Koç ve Öğrenci sekmeleri yan yanadır.
- Doğrulanan Koç kendi canlı ders paneline iner. Oda, koç kimliğine bağlıdır ve ders sürerken aynı kalır.
- Doğrulanan Öğrenci, hesabındaki koç kimliğiyle öğretmeninin odasına (gerekirse bekleme odasına) kod yazmadan girer.
- Misafir yalnızca öğretmenin `/k/` davet bağlantısıyla, şifresiz ad girişi ve bekleme odasıyla katılır. Davet, o odaya bağlı imzalı oturuma yazılır. Misafir oda açamaz ve başka odaya geçemez. Davet ekranında **kukulhoca hesabıyla gir** seçeneği de vardır.
- Öğretmen **Herkes için sonlandır** dediğinde oda kapanır ve eski bağlantı çalışmaz.
- Öğretmen yetkisi yalnızca sunucunun doğruladığı Koç oturumuna veya odayı açan imzalı oturuma verilir. `?role=teacher` yetki vermez.

Üst sistem jetonu tarayıcıya gönderilmez. Kimlik, `HttpOnly` ve `SameSite=Lax` oturum çerezinde tutulur.

## Ortam değişkenleri

Canlı görüntü ve ses:

- `CLOUDFLARE_REALTIME_APP_ID`
- `CLOUDFLARE_REALTIME_APP_SECRET`

kukulhoca.com:

- `KUKULHOCA_API_URL` — varsayılan: `https://ewhpvilramiopqsaletd.supabase.co/functions/v1/api`
- `KUKULHOCA_SSO_SECRET` — bilet doğrulamasında `x-sso-secret` başlığı için
- `SESSION_SIGNING_SECRET` — oturum çerezini imzalar. Cloudflare Workers üzerinde zorunludur; birden fazla izolat aynı imzayı kullanmalıdır.

İsteğe bağlı TURN anahtarları. İkisi de yoksa uygulama önceki gibi yalnızca STUN kullanır ve `/api/config` ile `/api/realtime/ice` `turn: false` döner. İkisi de varsa sunucu kısa ömürlü ICE kimlik bilgisi üretir; anahtarlar tarayıcıya gitmez.

- `CLOUDFLARE_TURN_KEY_ID`
- `CLOUDFLARE_TURN_KEY_API_TOKEN`

Davet bağlantısı `/k/AB12CD` biçimindedir. Misafirler yine bekleme odası onayından geçer.

Bu değerler tarayıcıya gönderilmez ve depoya yazılmaz. Grok Build oda durumunu süreç belleğinde tutar. Cloudflare Workers üzerinde oda durumu `ClassroomHub` Durable Object içinde tutulur.

## Cloudflare Workers

Worker adı Wrangler yapılandırmasında `61lge`dir. Workers Builds sırasında paneldeki Worker adı da `61lge` olmalıdır. `compatibility_date` değeri `2026-11-17`dir; bu, projedeki Wrangler 4.160.1 çalışma zamanının desteklediği tarihtir.

Yerel paketleme:

```bash
npm run cf:build
```

Yerel Workers önizlemesi:

```bash
npm run preview
```

Dağıtım:

```bash
npm run deploy
```

Cloudflare Workers Git bütünleşmesi için:

- Depo: `mkkukul/61lge`
- Üretim dalı: `main`
- Kök dizin: `b1lge/`
- Derleme komutu: `npx opennextjs-cloudflare build`
- Dağıtım komutu: `npx wrangler deploy`
- Node sürümü: 20 veya üzeri

`npx opennextjs-cloudflare build`, içeride `npm run build` çağırır ve `.open-next/worker.js` üretir. Wrangler girişi `worker/index.ts` dosyasıdır; bu giriş OpenNext işleyicisini ve `ClassroomHub` Durable Object sınıfını dışa aktarır.

Çalışma zamanı değişkenlerini Worker üzerinde **Settings > Variables and Secrets** altına ekleyin. Derleme sırasındaki Build variables bu değerlerin yerine geçmez:

- `CLOUDFLARE_REALTIME_APP_ID`
- `CLOUDFLARE_REALTIME_APP_SECRET`
- `KUKULHOCA_API_URL`
- `KUKULHOCA_SSO_SECRET`
- `SESSION_SIGNING_SECRET`

Gizli değerleri secret olarak kaydedin. `KUKULHOCA_API_URL` için varsayılan adres kodda vardır.

### workers.dev ve özel alan adı

İlk dağıtımdan sonra Worker `https://61lge.<hesap>.workers.dev` adresinde açılır.

Workers özel alan adı, alan adının Cloudflare üzerinde etkin bir zone olmasını ister. DNS TürkTicaret.net üzerinde kaldığı sürece `61lge.kukulhoca.com` için `workers.dev` adresine CNAME vermek Worker özel alan adını bağlamaz. Cloudflare Pages bu CNAME yolunu destekler; Workers desteklemez.

`61lge.kukulhoca.com` için yapılacaklar:

1. `kukulhoca.com` nameserver kayıtlarını Cloudflare’in verdiği nameserver’lara alın ve zone etkin olsun.
2. Worker `61lge` için **Settings > Domains & Routes > Add > Custom Domain** ile `61lge.kukulhoca.com` ekleyin.
3. Cloudflare bu hostname için DNS kaydını ve sertifikayı kendisi oluşturur. TürkTicaret.net üzerinde ayrıca bir CNAME hedefi yazılmaz.

Nameserver değişmeden yalnızca alt alan adı Cloudflare’e alınacaksa Business veya Enterprise plandaki CNAME partial setup gerekir. O kurulumda TürkTicaret.net hedefi Cloudflare’in gösterdiği `61lge.kukulhoca.com.cdn.cloudflare.net` olur. Free planda bu yol yoktur.
