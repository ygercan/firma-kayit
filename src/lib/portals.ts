export interface PortalDefinition {
  key: string;
  name: string;
  category: "GİB" | "SGK";
  logoText: string;
  accentClass: string;
  url: string;
  description: string;
  fields: {
    kullanici_adi?: { label: string; selectors: string[] };
    isyeri_kodu?: { label: string; selectors: string[] };
    sistem_sifresi?: { label: string; selectors: string[] };
    isyeri_sifresi?: { label: string; selectors: string[] };
  };
}

export interface CredentialGroupDefinition {
  key: string;
  category: "GİB" | "SGK";
  name: string;
  logoText: string;
  accentClass: string;
  subtitle: string;
  fields: {
    kullanici_adi: { label: string; placeholder?: string };
    isyeri_kodu?: { label: string; placeholder?: string };
    sistem_sifresi: { label: string; placeholder?: string };
    isyeri_sifresi?: { label: string; placeholder?: string };
  };
}

export const SHARED_CREDENTIAL_KEYS: Record<"GİB" | "SGK", string> = {
  GİB: "gib_ortak",
  SGK: "sgk_ortak",
};

export const CREDENTIAL_GROUPS: CredentialGroupDefinition[] = [
  {
    key: SHARED_CREDENTIAL_KEYS.GİB,
    category: "GİB",
    name: "Vergi Dairesi (GİB) Ortak Şifre",
    logoText: "GİB",
    accentClass: "from-indigo-600 to-blue-700",
    subtitle: "Dijital Vergi Dairesi ve e-Arşiv Portalı ortak kullanır",
    fields: {
      kullanici_adi: { label: "Kullanıcı Kodu / VKN / TCKN", placeholder: "Örn: 46422009" },
      sistem_sifresi: { label: "Şifre", placeholder: "GİB şifresi" },
    },
  },
  {
    key: SHARED_CREDENTIAL_KEYS.SGK,
    category: "SGK",
    name: "SGK Ortak Şifre",
    logoText: "SGK",
    accentClass: "from-teal-600 to-emerald-700",
    subtitle: "İşveren Sistemi, e-Bildirge, V2 ve e-Vizite ortak kullanır",
    fields: {
      kullanici_adi: { label: "Kullanıcı Adı", placeholder: "Örn: 49651030592" },
      isyeri_kodu: { label: "İşyeri Kodu", placeholder: "Örn: 123" },
      sistem_sifresi: { label: "Sistem Şifresi", placeholder: "SGK sistem şifresi" },
      isyeri_sifresi: { label: "İşyeri Şifresi", placeholder: "SGK işyeri şifresi" },
    },
  },
];

export const PORTALS: PortalDefinition[] = [
  {
    key: "dijital_vd",
    name: "Dijital Vergi Dairesi",
    category: "GİB",
    logoText: "DVD",
    accentClass: "from-indigo-600 to-blue-700",
    url: "https://dijital.gib.gov.tr/portal/login",
    description: "e-Beyanname, dilekçe, borç sorgulama",
    fields: {
      kullanici_adi: {
        label: "Kullanıcı Kodu / VKN / TCKN",
        selectors: ["input#userid", "input[name='userid']", "input[name='username']", "input[type='text']"],
      },
      sistem_sifresi: {
        label: "Şifre",
        selectors: ["input#sifre", "input[name='sifre']", "input[name='password']", "input[type='password']"],
      },
    },
  },
  {
    key: "earsiv",
    name: "e-Arşiv Portalı",
    category: "GİB",
    logoText: "e-A",
    accentClass: "from-blue-600 to-sky-700",
    url: "https://earsivportal.efatura.gov.tr/intragiris.html",
    description: "GİB e-Arşiv Fatura Portalı",
    fields: {
      kullanici_adi: {
        label: "Kullanıcı Kodu",
        selectors: ["input#userid", "input[name='userid']", "input[type='text']"],
      },
      sistem_sifresi: {
        label: "Şifre",
        selectors: ["input#password", "input[name='password']", "input[type='password']"],
      },
    },
  },
  {
    key: "sgk_isveren",
    name: "SGK İşveren Sistemi",
    category: "SGK",
    logoText: "SGK",
    accentClass: "from-teal-600 to-emerald-700",
    url: "https://uyg.sgk.gov.tr/IsverenSistemi",
    description: "Teşvik, borç, işe giriş/çıkış",
    fields: {
      kullanici_adi: {
        label: "Kullanıcı Adı",
        selectors: [
          "input[name='kullaniciIlkKontrollerGiris.kullaniciAdi']",
          "input[name='kullaniciAdi']",
          "input#kullaniciAdi",
          "input[name='username']",
          "input[id*='kullanici' i]",
          "input[name*='kullanici' i]",
        ],
      },
      isyeri_kodu: {
        label: "İşyeri Kodu",
        selectors: [
          "input[name='kullaniciIlkKontrollerGiris.isyeriKodu']",
          "input[name='isyeriKodu']",
          "input#isyeriKodu",
          "input[name='isyeri_kod']",
          "input[name='isyerikod']",
          "input[name='kod']",
          "input[id*='isyeriKod' i]",
          "input[name*='isyeriKod' i]",
          "input[id*='isyerikod' i]",
          "input[name*='isyerikod' i]",
          "input[name*='kod' i]",
        ],
      },
      sistem_sifresi: {
        label: "Sistem Şifresi",
        selectors: [
          "input[name='kullaniciIlkKontrollerGiris.sistemSifresi']",
          "input[name='sistemSifresi']",
          "input#sistemSifresi",
          "input[name='sistem_sifre']",
          "input[name='password']",
          "input[id*='sistemSifre' i]",
          "input[name*='sistem' i][type='password']",
        ],
      },
      isyeri_sifresi: {
        label: "İşyeri Şifresi",
        selectors: [
          "input[name='kullaniciIlkKontrollerGiris.isyeriSifresi']",
          "input[name='isyeriSifresi']",
          "input#isyeriSifresi",
          "input[name='isyeri_sifre']",
          "input[id*='isyeriSifre' i]",
          "input[name*='isyeri' i][type='password']",
        ],
      },
    },
  },
  {
    key: "sgk_ebildirge",
    name: "SGK e-Bildirge",
    category: "SGK",
    logoText: "e-B",
    accentClass: "from-emerald-600 to-green-700",
    url: "https://ebildirge.sgk.gov.tr/WPEB/amp/loginldap",
    description: "Klasik SGK e-Bildirge girişi",
    fields: {
      kullanici_adi: {
        label: "Kullanıcı Adı",
        selectors: ["input[name='j_username']", "input#kullaniciAdi", "input[name='kullaniciAdi']", "input[name='username']"],
      },
      isyeri_kodu: {
        label: "İşyeri Kodu",
        selectors: ["input[name='j_password_isyeri']", "input[name='isyeriKodu']", "input#isyeriKodu", "input[name*='kod' i]"],
      },
      sistem_sifresi: {
        label: "Sistem Şifresi",
        selectors: ["input[name='j_password']", "input[name='sistemSifresi']", "input[name*='sistem' i][type='password']"],
      },
      isyeri_sifresi: {
        label: "İşyeri Şifresi",
        selectors: ["input[name='isyeriSifresi']", "input#isyeriSifresi", "input[name*='isyeri' i][type='password']"],
      },
    },
  },
  {
    key: "sgk_ebildirge_v2",
    name: "SGK e-Bildirge V2",
    category: "SGK",
    logoText: "V2",
    accentClass: "from-cyan-600 to-teal-700",
    url: "https://ebildirge.sgk.gov.tr/EBildirgeV2",
    description: "Yeni nesil e-Bildirge V2",
    fields: {
      kullanici_adi: {
        label: "Kullanıcı Adı",
        selectors: ["input[name='kullaniciAdi']", "input#kullaniciAdi", "input[name*='kullanici' i]"],
      },
      isyeri_kodu: {
        label: "İşyeri Kodu",
        selectors: ["input[name='isyeriKodu']", "input#isyeriKodu", "input[name='isyeri_kod']", "input[name*='kod' i]"],
      },
      sistem_sifresi: {
        label: "Sistem Şifresi",
        selectors: ["input[name='sistemSifresi']", "input#sistemSifresi", "input[name='password']", "input[name*='sistem' i][type='password']"],
      },
      isyeri_sifresi: {
        label: "İşyeri Şifresi",
        selectors: ["input[name='isyeriSifresi']", "input#isyeriSifresi", "input[name*='isyeri' i][type='password']"],
      },
    },
  },
  {
    key: "sgk_evizite",
    name: "SGK e-Vizite",
    category: "SGK",
    logoText: "e-V",
    accentClass: "from-sky-600 to-cyan-700",
    url: "https://uyg.sgk.gov.tr/vizite/welcome.do",
    description: "Çalışılmadığına dair bildirim",
    fields: {
      kullanici_adi: {
        label: "Kullanıcı Adı",
        selectors: ["input[name='kullaniciAdi']", "input#kullaniciAdi", "input[name*='kullanici' i]"],
      },
      isyeri_kodu: {
        label: "İşyeri Kodu",
        selectors: ["input[name='isyeriKodu']", "input#isyeriKodu", "input[name='isyeri_kod']", "input[name*='kod' i]"],
      },
      isyeri_sifresi: {
        label: "İşyeri Şifresi",
        selectors: [
          "input[name='isyeriSifresi']",
          "input#isyeriSifresi",
          "input[name='isyeri_sifre']",
          "input[name*='isyeri' i][type='password']",
          "input[name='password']",
          "input[type='password']",
        ],
      },
    },
  },
];

export interface PortalCredentialData {
  kullanici_adi: string;
  isyeri_kodu: string;
  sistem_sifresi: string;
  isyeri_sifresi: string;
  ek_not: string;
}

export function hasCredentialValues(data?: PortalCredentialData): boolean {
  if (!data) return false;
  return !!(
    data.kullanici_adi.trim() ||
    data.isyeri_kodu.trim() ||
    data.sistem_sifresi ||
    data.isyeri_sifresi
  );
}

/** Resolves a portal's effective credentials: shared group key first, then legacy per-portal fallback. */
export function resolvePortalCredential(
  portal: PortalDefinition,
  credsMap: Record<string, PortalCredentialData>
): { data: PortalCredentialData | undefined; source: "shared" | "legacy" | "none" } {
  const sharedKey = SHARED_CREDENTIAL_KEYS[portal.category];
  const shared = credsMap[sharedKey];
  if (hasCredentialValues(shared)) {
    return { data: shared, source: "shared" };
  }
  const legacy = credsMap[portal.key];
  if (hasCredentialValues(legacy)) {
    return { data: legacy, source: "legacy" };
  }
  return { data: undefined, source: "none" };
}

export function buildAutofillScript(
  portal: PortalDefinition,
  cred: PortalCredentialData
): string {
  const entries: { key: string; selectors: string[]; value: string }[] = [];
  if (portal.fields.kullanici_adi && cred.kullanici_adi) {
    entries.push({ key: "kullanici_adi", selectors: portal.fields.kullanici_adi.selectors, value: cred.kullanici_adi });
  }
  if (portal.fields.isyeri_kodu && cred.isyeri_kodu) {
    entries.push({ key: "isyeri_kodu", selectors: portal.fields.isyeri_kodu.selectors, value: cred.isyeri_kodu });
  }
  if (portal.fields.sistem_sifresi && cred.sistem_sifresi) {
    entries.push({ key: "sistem_sifresi", selectors: portal.fields.sistem_sifresi.selectors, value: cred.sistem_sifresi });
  }
  if (portal.fields.isyeri_sifresi && cred.isyeri_sifresi) {
    entries.push({ key: "isyeri_sifresi", selectors: portal.fields.isyeri_sifresi.selectors, value: cred.isyeri_sifresi });
  }

  const serialized = JSON.stringify(entries);
  const isSgk = portal.category === "SGK";
  const hasSistemSifresi = Boolean(portal.fields.sistem_sifresi);

  // Only fills login credential inputs; CAPTCHA is intentionally left to the user.
  return `(function(){
    try {
      // Prevent SGK "Popup Blocker aktif" errors by routing window.open() into the same window.
      if (!window.__firmaOpenPatched) {
        window.__firmaOpenPatched = true;
        window.open = function(url, name) {
          try {
            if (name && typeof name === 'string') {
              window.name = name;
            }
            if (url && typeof url === 'string' && url !== 'about:blank' && !/^javascript:/i.test(url)) {
              window.location.href = url;
            }
          } catch (e) {}
          return {
            closed: false,
            name: name || window.name || '',
            focus: function(){},
            blur: function(){},
            close: function(){},
            moveTo: function(){},
            resizeTo: function(){},
            location: window.location,
            document: window.document
          };
        };
      }

      var fields = ${serialized};
      var isSgk = ${isSgk ? "true" : "false"};
      var hasSistemSifresi = ${hasSistemSifresi ? "true" : "false"};
      var captchaRe = /guvenlik|captcha|anahtar|dogrulama|security|resim|kodu?gir/i;

      function isVisible(el) {
        return el && !el.disabled && !el.readOnly && el.offsetParent !== null;
      }

      function isCaptchaInput(el) {
        var meta = ((el.name || '') + ' ' + (el.id || '') + ' ' + (el.placeholder || '')).toLowerCase();
        return captchaRe.test(meta);
      }

      function setNativeValue(el, val) {
        try {
          var proto = Object.getPrototypeOf(el);
          var desc = Object.getOwnPropertyDescriptor(proto, 'value') ||
                     Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
          if (desc && desc.set) desc.set.call(el, val); else el.value = val;
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
        } catch (err) {}
      }

      function findFallback(key) {
        var allText = Array.prototype.slice.call(
          document.querySelectorAll("input[type='text'], input:not([type])")
        ).filter(function(el) { return isVisible(el) && !isCaptchaInput(el); });

        var allPwd = Array.prototype.slice.call(
          document.querySelectorAll("input[type='password']")
        ).filter(isVisible);

        if (key === 'kullanici_adi') return allText[0] || null;
        if (key === 'isyeri_kodu' && isSgk) {
          var cand = allText[1];
          if (!cand) return null;
          if (allText.length >= 3 || (cand.maxLength > 0 && cand.maxLength <= 6) || (cand.size > 0 && cand.size <= 6)) {
            return cand;
          }
          return null;
        }
        if (key === 'sistem_sifresi') return allPwd[0] || null;
        if (key === 'isyeri_sifresi' && isSgk) {
          return hasSistemSifresi ? (allPwd[1] || null) : (allPwd[0] || null);
        }
        return null;
      }

      function tryFill() {
        try {
          if (!document || !document.body) return 0;
          var filled = 0;
          fields.forEach(function(item) {
            var target = null;
            for (var i = 0; i < item.selectors.length; i++) {
              var el = document.querySelector(item.selectors[i]);
              if (isVisible(el) && !isCaptchaInput(el)) {
                target = el;
                break;
              }
            }
            if (!target) {
              target = findFallback(item.key);
            }
            if (target) {
              if (!target.value) { setNativeValue(target, item.value); }
              filled++;
            }
          });
          return filled;
        } catch (err) {
          return 0;
        }
      }

      tryFill();
      var attempts = 0;
      var timer = setInterval(function() {
        attempts++;
        var count = tryFill();
        if (count >= fields.length || attempts >= 45) {
          clearInterval(timer);
        }
      }, 400);
      window.addEventListener('DOMContentLoaded', tryFill);
      window.addEventListener('load', tryFill);
    } catch (e) {}
  })();`;
}
