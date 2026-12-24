# Firma Kayıt Sistemi (Tauri v2 + Axum/SQLite)

Ofis içi çoklu kullanıcı destekli, Zirve tarzı firma bilgileri kayıt sistemi.

## Mimari
- **`server/` (`firma-server`)**: Rust + Axum + SQLite (**WAL modu**). Tek dosya veritabanı, ek kurulum gerektirmez. Eşzamanlı düzenleme çakışmalarını önlemek için `version` tabanlı **optimistic locking** (`409 Conflict`) içerir.
- **`src/` + `src-tauri/`**: Tauri v2 + React + TypeScript + Tailwind masaüstü istemcisi. Ofisteki tüm bilgisayarlar ana PC'deki `firma-server` adresine (`http://<ANA_PC_IP>:8787`) bağlanır.

## Sekmeler
1. Firma Bilgileri (`F10`)
2. Defter / Firma Modül Bilgileri (`F10`)
3. Faaliyet Bilgileri (`F10`)
4. Taşeron / Kurumlar Bilgileri
5. Beyanname Bilgileri (`F10`)
6. SGK ve İşkur Bilgileri (`F10`)
7. Banka Hesap Bilgileri
8. Notlar

## Çalıştırma

### 1) Ana Bilgisayar (Sunucu)
```bash
cd server
cargo run --release
```
Varsayılan adres: `http://0.0.0.0:8787`  
Veritabanı dosyası: `server/data/firma-kayit.db`  
İsteğe bağlı ortam değişkenleri:
- `FIRMA_BIND=0.0.0.0:8787`
- `FIRMA_DB_PATH=data/firma-kayit.db`

### 2) Masaüstü İstemci (Her Ofis Bilgisayarı)
```bash
npm install
npm run tauri dev
```
Üretim derlemesi (exe/kurulum dosyası):
```bash
npm run tauri build
```
İstemci açıldığında sağ üstteki **Sunucu** butonundan ana PC'nin IP adresini girin (ör. `http://192.168.1.100:8787`).

## Önemli Özellikler
- **Hızlı Kayıt**: `F10` veya `Ctrl+S`
- **Çakışma Koruması**: Aynı firmayı iki kişi aynı anda düzenlerse `409 Conflict` uyarısı verir, sessiz üzerine yazma yapmaz.
- **Canlı Arama**: Ad, unvan, VKN veya TCKN ile anlık filtreleme
- **Tek Tık Yedek**: Üst menüdeki **Yedek** butonu SQLite `VACUUM INTO` ile tutarlı `.db` yedeği indirir.
- **Örnek Veri**: Veritabanı boşken ilk açılışta 5 örnek firma otomatik eklenir.
