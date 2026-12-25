pub const ADMIN_HTML: &str = r#"<!doctype html>
<html lang="tr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Firma Kayıt Sunucu Yönetimi</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; font-family: "Segoe UI", system-ui, sans-serif; background: #f1f5f9; color: #0f172a; }
    .wrap { max-width: 920px; margin: 24px auto; padding: 0 16px; }
    .card { background: #fff; border: 1px solid #cbd5e1; border-radius: 8px; padding: 16px; margin-bottom: 14px; box-shadow: 0 1px 2px rgba(0,0,0,.04); }
    h1 { margin: 0 0 4px; font-size: 18px; color: #1e3a8a; }
    h2 { margin: 0 0 12px; font-size: 14px; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px; color: #1e40af; }
    .sub { color: #64748b; font-size: 12px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 10px; }
    .stat { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 10px; }
    .stat .k { font-size: 11px; color: #64748b; }
    .stat .v { font-size: 16px; font-weight: 700; margin-top: 2px; }
    label { display: block; font-size: 12px; font-weight: 600; margin-bottom: 4px; color: #334155; }
    input { width: 100%; padding: 7px 10px; border: 1px solid #cbd5e1; border-radius: 5px; font-family: Consolas, monospace; font-size: 12px; margin-bottom: 10px; }
    button, .btn { display: inline-block; padding: 7px 14px; border: 1px solid transparent; border-radius: 5px; background: #1d4ed8; color: #fff; font-weight: 600; font-size: 12px; cursor: pointer; text-decoration: none; }
    button:hover, .btn:hover { background: #1e40af; }
    button:disabled { opacity: .6; cursor: not-allowed; }
    .btn-ok { background: #059669; }
    .btn-ok:hover { background: #047857; }
    .btn-sec { background: #fff; color: #0f172a; border-color: #cbd5e1; }
    .btn-sec:hover { background: #f8fafc; }
    .badge { display: inline-block; padding: 2px 8px; border-radius: 99px; font-size: 11px; font-weight: 600; background: #dcfce7; color: #166534; }
    .badge-warn { background: #fef3c7; color: #92400e; }
    pre { background: #0f172a; color: #e2e8f0; padding: 12px; border-radius: 6px; font-size: 11px; max-height: 260px; overflow: auto; white-space: pre-wrap; margin: 0; }
    .msg { padding: 8px 12px; border-radius: 5px; font-size: 12px; margin-top: 10px; display: none; }
    .msg.ok { display: block; background: #dcfce7; color: #166534; border: 1px solid #bbf7d0; }
    .msg.err { display: block; background: #fee2e2; color: #991b1b; border: 1px solid #fecaca; }
    .row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="card" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
      <div>
        <h1>Firma Kayıt Sunucu Paneli</h1>
        <div class="sub">Arka plan servisi • Canlı senkron (SSE) • UDP Discovery (8788)</div>
      </div>
      <div class="row">
        <span class="badge badge-warn" id="liveBadge">Bağlanıyor...</span>
        <span class="badge" id="statusBadge">Çalışıyor</span>
      </div>
    </div>

    <div class="card">
      <h2>Durum</h2>
      <div class="grid">
        <div class="stat"><div class="k">Sürüm</div><div class="v" id="sVer">-</div></div>
        <div class="stat"><div class="k">Toplam Firma</div><div class="v" id="sFirms">-</div></div>
        <div class="stat"><div class="k">Dinlenen Adres</div><div class="v" id="sBind" style="font-size:13px;">-</div></div>
        <div class="stat"><div class="k">Ayar Dosyası</div><div class="v" id="sCfg" style="font-size:11px;font-family:monospace;overflow-wrap:anywhere;font-weight:600;">-</div></div>
      </div>
    </div>

    <div class="card">
      <h2>Sunucu Güncelleme (GitHub Releases)</h2>
      <div class="row" style="justify-content:space-between;">
        <div class="sub" id="updText">Güncelleme durumu kontrol ediliyor...</div>
        <div class="row">
          <button type="button" class="btn-sec" id="btnCheckUpd">Güncelleme Kontrol Et</button>
          <button type="button" class="btn-ok" id="btnApplyUpd" style="display:none;">Güncelle ve Yeniden Başlat</button>
        </div>
      </div>
      <div class="msg" id="updMsg"></div>
    </div>

    <div class="card">
      <h2>Veri Klasörü ve Bağlantı Ayarları</h2>
      <form id="cfgForm">
        <label>Veri Klasörü (Veritabanı burada saklanır)</label>
        <input id="dataDir" placeholder="Örn: D:\FirmaKayitVeri" required />
        <label>Yedek Klasörü</label>
        <input id="backupDir" placeholder="Örn: D:\FirmaKayitVeri\yedekler" required />
        <label>Log Dosyası</label>
        <input id="logFile" placeholder="Örn: D:\FirmaKayitVeri\server.log" required />
        <label>Sunucu Bind Adresi (Port)</label>
        <input id="bind" placeholder="0.0.0.0:8787" required />
        <div class="row">
          <button type="submit">Ayarları Kaydet</button>
          <button type="button" class="btn-sec" id="btnSaveBackup">Sunucuya Yedek Al</button>
          <a class="btn btn-sec" href="/api/backup">Yedeği Bilgisayara İndir</a>
        </div>
        <div class="msg" id="msg"></div>
      </form>
      <p class="sub" style="margin-top:10px;">Not: Güncelleme sırasında <code>firma-kayit.db</code> ve <code>config.json</code> dosyalarına dokunulmaz, eski exe <code>.bak</code> olarak yedeklenir.</p>
    </div>

    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
        <h2 style="border:0;margin:0;padding:0;">Yedekler &amp; Geri Yükleme</h2>
        <button type="button" class="btn-sec" id="btnRefreshBackups">Yenile</button>
      </div>
      <div id="backupList" class="sub">Yükleniyor...</div>
      <div class="msg" id="restoreMsg"></div>
      <p class="sub" style="margin-top:8px;">Geri yükleme öncesi yedek dosyası bütünlük kontrolünden (<code>quick_check</code>) geçirilir ve mevcut veritabanı güvenlik yedeği olarak saklanır.</p>
    </div>

    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
        <h2 style="border:0;margin:0;padding:0;">Son Log Kayıtları</h2>
        <button type="button" class="btn-sec" id="btnRefreshLogs">Yenile</button>
      </div>
      <pre id="logs">Yükleniyor...</pre>
    </div>
  </div>

  <script>
    async function loadStatus() {
      const h = await fetch('/api/health').then(r => r.json());
      document.getElementById('sVer').textContent = 'v' + h.version;
      document.getElementById('sFirms').textContent = h.total_firms;
    }
    async function loadLogs() {
      const l = await fetch('/api/logs').then(r => r.json());
      document.getElementById('logs').textContent = l.lines.join('\n');
    }
    async function loadBackups() {
      const box = document.getElementById('backupList');
      try {
        const res = await fetch('/api/backups').then(r => r.json());
        const list = res.backups || [];
        if (!list.length) {
          box.textContent = 'Henüz yedek dosyası bulunamadı.';
          return;
        }
        box.innerHTML = '';
        list.forEach(b => {
          const row = document.createElement('div');
          row.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:8px;padding:7px 0;border-bottom:1px solid #e2e8f0;';
          const kb = (b.size_bytes / 1024).toFixed(1) + ' KB';
          const dt = new Date(b.modified_at).toLocaleString('tr-TR');
          const info = document.createElement('div');
          info.innerHTML = '<strong style="color:#0f172a;font-family:monospace;font-size:12px;"></strong><br><span style="font-size:11px;color:#64748b;">' + kb + ' · ' + dt + '</span>';
          info.querySelector('strong').textContent = b.filename;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'btn-sec';
          btn.style.cssText = 'padding:5px 10px;font-size:11.5px;white-space:nowrap;';
          btn.textContent = 'Geri Yükle';
          btn.onclick = () => restoreBackup(b.filename);
          row.appendChild(info);
          row.appendChild(btn);
          box.appendChild(row);
        });
      } catch (e) {
        box.textContent = 'Yedek listesi alınamadı.';
      }
    }
    async function restoreBackup(filename) {
      if (!confirm('"' + filename + '" yedeğine geri dönülecek.\n\nMevcut veritabanı otomatik güvenlik yedeği olarak saklanır ve tüm bağlı istemciler yenilenir. Devam edilsin mi?')) return;
      showElMsg('restoreMsg', true, 'Geri yükleniyor, lütfen bekleyin...');
      try {
        const res = await fetch('/api/backup/restore', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({ filename }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Geri yükleme hatası');
        showElMsg('restoreMsg', true, data.message || 'Yedek geri yüklendi.');
        await refreshAll();
      } catch (e) {
        showElMsg('restoreMsg', false, e.message || String(e));
      }
    }
    async function refreshAll() {
      await Promise.all([loadStatus(), loadLogs(), loadBackups()]);
    }
    async function load() {
      await loadStatus();
      const c = await fetch('/api/config').then(r => r.json());
      document.getElementById('sBind').textContent = c.config.bind;
      document.getElementById('sCfg').textContent = c.config_path;
      document.getElementById('dataDir').value = c.config.data_dir;
      document.getElementById('backupDir').value = c.config.backup_dir;
      document.getElementById('logFile').value = c.config.log_file;
      document.getElementById('bind').value = c.config.bind;
      await Promise.all([loadLogs(), loadBackups()]);
      checkUpdate(true);
    }
    function showElMsg(id, ok, text) {
      const el = document.getElementById(id);
      el.className = 'msg ' + (ok ? 'ok' : 'err');
      el.textContent = text;
    }
    async function checkUpdate(silent) {
      const btn = document.getElementById('btnCheckUpd');
      const applyBtn = document.getElementById('btnApplyUpd');
      const txt = document.getElementById('updText');
      btn.disabled = true;
      try {
        const res = await fetch('/api/update/check');
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Kontrol hatası');
        if (data.has_update) {
          txt.innerHTML = 'Yeni sürüm mevcut: <strong>v' + data.latest_version + '</strong> (mevcut: v' + data.current_version + ')';
          applyBtn.textContent = 'v' + data.latest_version + ' Sürümüne Güncelle';
          applyBtn.style.display = 'inline-block';
        } else {
          txt.textContent = 'Sunucu güncel (v' + data.current_version + ').';
          applyBtn.style.display = 'none';
          if (!silent) showElMsg('updMsg', true, 'Sunucu en güncel sürümde.');
        }
      } catch (e) {
        txt.textContent = 'Güncelleme kontrol edilemedi.';
        if (!silent) showElMsg('updMsg', false, e.message);
      } finally {
        btn.disabled = false;
      }
    }
    document.getElementById('btnCheckUpd').addEventListener('click', () => checkUpdate(false));
    document.getElementById('btnApplyUpd').addEventListener('click', async () => {
      const applyBtn = document.getElementById('btnApplyUpd');
      applyBtn.disabled = true;
      applyBtn.textContent = 'İndiriliyor...';
      try {
        const res = await fetch('/api/update/apply', { method: 'POST' });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Güncelleme hatası');
        showElMsg('updMsg', true, data.message || 'Güncelleme başlatıldı, birkaç saniye sonra sayfa yenilenecek.');
        setTimeout(() => location.reload(), 9000);
      } catch (e) {
        showElMsg('updMsg', false, e.message);
        applyBtn.disabled = false;
        applyBtn.textContent = 'Tekrar Dene';
      }
    });
    document.getElementById('cfgForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const body = {
        data_dir: document.getElementById('dataDir').value.trim(),
        backup_dir: document.getElementById('backupDir').value.trim(),
        log_file: document.getElementById('logFile').value.trim(),
        bind: document.getElementById('bind').value.trim(),
      };
      const res = await fetch('/api/config', {
        method: 'PUT',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (res.ok) {
        showElMsg('msg', true, data.message || 'Ayarlar kaydedildi.');
        load();
      } else {
        showElMsg('msg', false, data.error || 'Hata oluştu.');
      }
    });
    document.getElementById('btnSaveBackup').addEventListener('click', async () => {
      const res = await fetch('/api/backup/save', { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        showElMsg('msg', true, 'Yedek alındı: ' + data.path);
        refreshAll();
      } else {
        showElMsg('msg', false, data.error || 'Yedek alınamadı.');
      }
    });
    document.getElementById('btnRefreshBackups').addEventListener('click', loadBackups);
    document.getElementById('btnRefreshLogs').addEventListener('click', refreshAll);

    // Canlı SSE bağlantısı
    function connectSSE() {
      const live = document.getElementById('liveBadge');
      const es = new EventSource('/api/events');
      es.onopen = () => {
        live.textContent = 'Canlı (SSE)';
        live.className = 'badge';
      };
      es.onmessage = () => {
        refreshAll();
      };
      es.onerror = () => {
        live.textContent = 'Yeniden bağlanıyor...';
        live.className = 'badge badge-warn';
      };
    }

    load();
    connectSSE();
    setInterval(refreshAll, 15000);
  </script>
</body>
</html>
"#;
