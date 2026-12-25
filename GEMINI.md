# Firma Kayıt Sistemi — Proje Kuralları

## Dil & Üslup
- Kullanıcıyla **Türkçe** konuş. Kısa, net ve samimi ol; laf kalabalığı yapma.
- Önce sonucu söyle, sonra gerekçeyi ver. Dürüst ol; gereksiz bir araç/yaklaşım varsa açıkça söyle.

## PLAN.md (proje hafızası)
- Yeni sohbette işe başlamadan önce repo kökündeki `PLAN.md`'yi oku; geçmişi kullanıcıya tekrar sordurma.
- Bir faz veya anlamlı bir iş bitince `PLAN.md`'yi güncelle. Kısa tut (~80 satır altı), eski detayları sil.

## TASK.md (büyük işler için)
- Yalnızca çok dosyalı/büyük işlerde (ör. AES-256 şifreleme, Excel aktarımı, kullanıcı girişi) geçici `TASK.md` aç.
- Küçük 1–2 satırlık düzeltmelerde `TASK.md` gereksizdir.
- İş bitince `TASK.md`'yi sil ve `PLAN.md`'yi güncelle.

## Değişiklik & Ortam Kuralları
- **Önce kök nedeni bul**, ardından sadece ilgili satırları değiştir; tüm dosyayı baştan yazma.
- **Onay almadan GitHub Release etiketi açma.** Değişiklikleri `main`'e biriktir, kullanıcı isteyince release çık.
- Remote VM'de doğrudan `git push` HTTP 403 döner; GitHub'a push için **`gh api` Git Data API** kullan.
- Remote VM'de dış DNS (`crates.io` / `npm`) kapalı olabilir; derlemeler **GitHub Actions** ile yapılır.
- `tauri.conf.json` içindeki `productName` alanını ASCII tut (`Firma Kayit Sistemi` / `Firma Kayit Server`).
- Mevcut `C:\oguzataERP\firma-kayit.db` verilerini ve `config.json` ayarlarını güncellemelerde koru.
- `tauri.key` dosyasını asla commit etme veya yazdırma.
- CAPTCHA çözme/atlatma yapma; Hızlı Giriş sadece kullanıcı adı/şifre alanlarını doldurur.
