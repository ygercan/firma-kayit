# Firma Kayıt Sistemi — PLAN.md

## Hedef
Ofis içi çoklu kullanıcı **Mükellef Kartı + Şifre Kasası + Hızlı Portal Asistanı**.
Tauri v2 (React/TS/Tailwind) istemci + Rust Axum/SQLite (WAL) sunucu + mini tepsi sunucu başlatıcı.
Uzun vadeli ticari notlar: `ROADMAP.md`.

## Fazlar
- [x] **v0.1–v0.5:** Çekirdek client/server, split ekran, imzalı auto-updater, SSE canlı senkron, UDP keşif (8788), port teşhisi
- [x] **v0.6–v0.7:** Hızlı Giriş (6 portal), salt okunur / `Düzelt` kilidi, DB şema temizliği
- [x] **v0.8:** Mini sunucu başlatıcı (`server-app/`), bağlı makineler (`/api/clients`), karşılıklı güncelleme (`exit 42`), ortak GİB/SGK şifreleri, tek alan Telefon, yönetilen SGK popup penceresi
- [x] **v0.9:** Liquid Glass çift tema (**Buzlu Açık / Füme Gece**), çerçevesiz başlık çubuğu, favicon+SVG portal logoları
- [x] **v0.10:** Sabit 2 satır ünvanlı sol liste, eşmerkezli yuvarlatılmış sağ panel, **5 sekme** (`Genel`, `Ortak / Yetkililer`, `SGK & Taşeron`, `Hızlı Giriş`, `Finans & Notlar`), `Şahıs/Şirket` ortaklık + yetki süresi sayacı & masaüstü bildirimi, 9 kutulu SGK Sicil No (bitişik kopyala), kopyalama ikonları, istemci `Yedek` Blob indirme, DB `synchronous=FULL` + `quick_check` + günlük otomatik yedek (30 gün rotasyon)
- [ ] **Faz 1 (Ticari Hazırlık):** `portal_credentials` AES-256-GCM şifreleme
- [ ] **Faz 2 (Ticari Hazırlık):** Kullanıcı girişi, rol/yetki ve audit logda kullanıcı adı
- [ ] **Faz 3 (Ticari Hazırlık):** Excel/CSV içe & dışa aktarım + yedekten tek tık geri yükleme
- [ ] **Faz 4:** Açılış sekmesi/ekranı son kararı, VKN/TCKN/IBAN doğrulama, PDF kart çıktısı, Code Signing

## Kararlar
- **Sunucu modeli:** Windows Servisi yerine `Firma-Kayit-Server-windows-x64.exe` mini tepsi uygulaması (`HKCU` otomatik başlatma, admin şifresi gerekmez).
- **Veritabanı:** Ofis içi LAN için SQLite (`WAL`, `synchronous=FULL`, `VACUUM INTO`) yeterli; tek kapı `firma-server`.
- **Güncelleme:** İstemci güncellenirken sunucu eskiyse onay sorup `POST /api/update/apply` çağırır; başlatıcı `exit 42` görüp `.new` → `.exe` değiştirir.
- **SGK Sicil No:** Ekranda hanelere ayrılmış görünür, kopyalarken bitişik rakam kopyalar; düzenlemede 9 kutu auto-advance.
- **Portallar:** GİB (`gib_ortak`) ve SGK (`sgk_ortak`) ortak şifre kullanır; `on_new_window` ile yönetilen popup açılır, ilk pencere küçülür.
- **Release kuralı:** İmzalı `TAURI_SIGNING_PRIVATE_KEY` parolasızdır; CI `v*` tag push'unda 5 işi çalıştırır.

## Durum
- Güncel kod `main` üzerinde **`v0.10.0`** (`1b5a72c`).
- Canlı sunucu: `172.17.70.11` (HTTP `8787`, UDP `8788`), veri klasörü `C:\oguzataERP`.

## Sıradaki Adım
`v0.10.0` sahada test edilecek (5 sekme, Ortak/Yetkililer masaüstü bildirimi, 9 kutulu SGK girişi, istemci yedek indirme, DB otomatik temizlik/yedek). Ardından **Faz 1** (`AES-256-GCM`) için karar verilecek.
