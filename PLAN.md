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
- [x] **v0.10:** Sabit 2 satır ünvanlı sol liste, eşmerkezli yuvarlatılmış sağ panel, **5 sekme**, `Şahıs/Şirket` ortaklık + yetki süresi sayacı & masaüstü bildirimi, 9 kutulu SGK Sicil No, istemci `Yedek` Blob indirme, DB `synchronous=FULL` + `quick_check` + günlük otomatik yedek (30 gün rotasyon)
- [x] **v0.10.1:** Sunucu hata loglama/migration güvenliği, güncellemede yetim `firma-server` temizliği, bildirim popover `z-index` düzeltmesi (`dbcddc3`)
- [x] **Faz 1 (Ticari Hazırlık):** `portal_credentials` **AES-256-GCM** şifreleme (`server/src/crypto.rs`, `0873fdb`), `.bat` release artefaktları kaldırıldı
- [x] **v0.11.0:** Liquid Glass rehberli kurulum sihirbazı (`setup-app/`, `70fdd0f`), Türkçe Windows `Users` SID (`*S-1-5-32-545`) izin düzeltmesi
- [x] **Faz 3a (Yedekten Geri Yükleme):** `GET /api/backups`, `POST /api/backup/restore` (`quick_check` doğrulaması, path traversal koruması, geri yükleme öncesi snapshot, SSE yenileme) + yönetim paneli kartı (`c504e87`)
- [x] **Faz 3b (Excel/CSV İçe Aktarım):** `POST /api/firms/import` (güvenlik yedeği, tek transaction, mükerrer VKN/TCKN atla+uyar, SSE) + `ImportFirmsModal` (`.xlsx`/`.csv` şablon indir, önizleme)
- [x] **Faz 4a (Firma Tanıtıcı A4 Çıktısı):** `FirmPrintModal` + `@media print` kurumsal beyaz A4 döküm (yalnızca firma ünvanı/bilgileri, notlar ve portal şifreleri varsayılan kapalı)
- [ ] **Faz 2 (Ticari Hazırlık):** Kullanıcı girişi, rol/yetki ve audit logda kullanıcı adı
- [ ] **Faz 4b:** Açılış sekmesi/ekranı son kararı, VKN/TCKN/IBAN doğrulama, Excel dışa aktarım, Code Signing

## Kararlar
- **Sunucu modeli:** Windows Servisi yerine `Firma-Kayit-Server-windows-x64.exe` mini tepsi uygulaması (`HKCU` otomatik başlatma, admin şifresi gerekmez).
- **Veritabanı:** Ofis içi LAN için SQLite (`WAL`, `synchronous=FULL`, `VACUUM INTO`) yeterli; tek kapı `firma-server`.
- **Güncelleme:** İstemci güncellenirken sunucu eskiyse onay sorup `POST /api/update/apply` çağırır; başlatıcı `exit 42` görüp `.new` → `.exe` değiştirir.
- **SGK Sicil No:** Ekranda hanelere ayrılmış görünür, kopyalarken bitişik rakam kopyalar; düzenlemede 9 kutu auto-advance.
- **Portallar:** GİB (`gib_ortak`) ve SGK (`sgk_ortak`) ortak şifre kullanır; `on_new_window` ile yönetilen popup açılır, ilk pencere küçülür.
- **Excel İçe Aktarım:** Yalnızca firma ana kartı (`firms`) alınır; mükerrer VKN/TCKN atlanır ve uyarı verilir; işlem öncesi otomatik DB yedeği alınır.
- **Firma A4 Çıktısı:** Ofis logosu/başlığı yok; her döküm firma ünvanı ve firma bilgileriyle başlar; şifre ve notlar varsayılan kapalıdır.
- **Release kuralı:** İmzalı `TAURI_SIGNING_PRIVATE_KEY` parolasızdır; CI `v*` tag push'unda çalışır (`ubuntu-latest` server build çıkarıldı, `5b5c001`).

## Durum
- Son release etiketi: **`v0.11.0`** (`70fdd0f`).
- Güncel `main`: `v0.11.0` üzerine yedekten geri yükleme, Excel/CSV içe aktarım ve firma tanıtıcı A4 çıktısı eklendi (yeni release henüz çıkılmadı).
- Canlı sunucu: `172.17.70.11` (HTTP `8787`, UDP `8788`), veri klasörü `C:\oguzataERP`.

## Sıradaki Adım
1. `SGK Ortak Şifre` modal ortalama düzeltmesi (`HizliGirisTab.tsx:391`, `createPortal`).
2. `Firma-Kayit-Kurulum-windows-x64.exe` saha testi + yeni release çıkışı (kullanıcı onayladığında).
3. **Faz 4b** (`VKN/TCKN/IBAN` doğrulama, Excel dışa aktarım) veya **Faz 2** (kullanıcı girişi/roller).

