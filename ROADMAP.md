# Firma Kayıt Sistemi — Yol Haritası & Ürün Notları

Bu belge, uygulamanın güncel durumunu ve ileride muhasebe (SMMM) ofislerine sunulabilecek ticari bir ürüne dönüşmesi için alınan notları içerir.

> **Öncelik:** Önce altyapı, veritabanı ve ekran düzeni tam olarak oturtulacak; ticarileştirme ve lisanslama adımları bundan sonra değerlendirilecektir.

---

## Mevcut Durum (`v0.9.0`)

- **İstemci:** Tauri v2 (React + TypeScript + Tailwind), **Liquid Glass** çift tema (**Buzlu Açık / Füme Gece**), çerçevesiz sürüklenebilir başlık çubuğu, `Ctrl+K` / `Esc` ile açılıp kapanan ve sabitlenebilen firma çekmecesi, salt okunur / `Düzelt` modu.
- **Sunucu & Dağıtım:** Rust Axum + SQLite (WAL) + **Mini Sunucu Tepsi Uygulaması** (`Firma-Kayit-Server-windows-x64.exe`), yönetici şifresi/Windows Servisi olmadan arka planda çalışma, `HKCU` otomatik başlatma, canlı **Bağlı Makinalar** takibi, UDP LAN keşfi ve SSE canlı senkron.
- **Güncelleme:** İstemci için imzalı Tauri v2 auto-updater, sunucu için başlatıcı kontrollü güncelleme (`exit 42`) ve istemci güncellenirken sunucuyu da tetikleme.
- **Hızlı Giriş:** GİB (**Dijital Vergi Dairesi**, **e-Arşiv**) ve SGK (**İşveren Sistemi**, **e-Bildirge**, **e-Bildirge V2**, **e-Vizite**) için ortak şifre yapısı ve WebView2 popup desteği.

---

## Aşama 1 — Altyapı, DB ve Görünümün Oturması (Şimdi)

- Tüm 6 portalın sahada son doğrulaması (özellikle **SGK İşveren Sistemi** popup akışı ve **e-Bildirge** giriş sonrası davranışları).
- Liquid Glass arayüzde ince görsel rötuşlar (açık/koyu tema kontrastı, alt sekmeler ve modallar).
- Veritabanı şema tutarlılığı, güvenli migrasyon alışkanlığı ve yedekten geri yükleme testleri.
- Çalışma kuralı: Her değişiklikte önce kök neden tespit edilir, tüm dosyayı baştan yazmak yerine yalnızca ilgili bölüm güncellenir.

---

## Aşama 2 — Ticari Hazırlık ("Olmazsa Olmazlar")

Uygulamayı dışarıdaki muhasebe ofislerine satmadan önce tamamlanması gereken kritik başlıklar:

1. **Güvenlik & Yetkilendirme**
   - Kullanıcı girişi (login) ve rol yapısı (ör. Yönetici / Muhasebe Personeli).
   - `portal_credentials` tablosundaki şifrelerin **AES-256-GCM** ile şifrelenerek saklanması (düz metin tutulmama).
   - Audit log kayıtlarına **kullanıcı adı** eklenmesi (*kim, ne zaman, hangi firma/şifreyi gördü, değiştirdi veya sildi*).
2. **Excel / CSV İçe & Dışa Aktarım**
   - 80–150 mükellefi olan bir ofisin mevcut listesini tek seferde aktarabilmesi (ilk kurulum sürtünmesini azaltır).
3. **Otomatik Günlük Yedekleme & Geri Yükleme**
   - Mini sunucu üzerinden zamanlanmış günlük SQLite `VACUUM INTO` yedeği ve tek tıkla geri yükleme akışı.
4. **Windows Code Signing (İmzalı `.exe`)**
   - Windows SmartScreen *"Bilinmeyen yayıncı"* uyarısını kaldırmak ve kurumsal güven sağlamak.

---

## Aşama 3 — Katma Değer Özellikleri

- Yeni portalların eklenmesi (ofis ihtiyaçlarına göre genişletilebilir yapı).
- VKN / TCKN / IBAN format doğrulamaları.
- Gelişmiş filtreleme ve hızlı arama iyileştirmeleri.
- Firma bilgi kartı için **PDF yazdırma / özet çıktı**.
- Ticari kullanımda gerekirse ofis bazlı basit lisans kontrolü.

---

## Aşama 4 — Konumlandırma, Pilot ve Satış Modeli

- **Konumlandırma:** Zirve / Luca / Datasoft'un rakibi değil; onların yanında çalışan **"Ofis İçi Mükellef Kartı + Şifre Kasası + Hızlı Portal Asistanı"**.
- **Ana Satış Argümanı:** *"Mükellef bilgileriniz ve şifreleriniz buluta gitmez, kendi ofis bilgisayarınızda kalır."* (SMMM'ler için güçlü KVKK güveni).
- **Pilot Test:** Satış öncesi tanıdık **3–5 muhasebe ofisinde** 2–4 haftalık ücretsiz kullanım ile gerçek ihtiyaç ve itirazların toplanması.
- **Gelir Modeli Fikri:** Ofis başına **yıllık lisans** (yerel kurulum + sürüm güncellemeleri + destek dahil).
