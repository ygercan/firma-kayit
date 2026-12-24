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
        selectors: ["input[name='kullaniciAdi']", "input#kullaniciAdi", "input[name='username']"],
      },
      isyeri_kodu: {
        label: "İşyeri Kodu",
        selectors: ["input[name='isyeriKodu']", "input#isyeriKodu", "input[name='kod']"],
      },
      sistem_sifresi: {
        label: "Sistem Şifresi",
        selectors: ["input[name='sistemSifresi']", "input#sistemSifresi"],
      },
      isyeri_sifresi: {
        label: "İşyeri Şifresi",
        selectors: ["input[name='isyeriSifresi']", "input#isyeriSifresi"],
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
        selectors: ["input[name='j_username']", "input#kullaniciAdi", "input[name='username']"],
      },
      isyeri_kodu: {
        label: "İşyeri Kodu",
        selectors: ["input[name='j_password_isyeri']", "input[name='isyeriKodu']", "input#isyeriKodu"],
      },
      sistem_sifresi: {
        label: "Sistem Şifresi",
        selectors: ["input[name='j_password']", "input[name='sistemSifresi']"],
      },
      isyeri_sifresi: {
        label: "İşyeri Şifresi",
        selectors: ["input[name='isyeriSifresi']", "input#isyeriSifresi"],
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
        selectors: ["input[name='kullaniciAdi']", "input#kullaniciAdi", "input[type='text']"],
      },
      isyeri_kodu: {
        label: "İşyeri Kodu",
        selectors: ["input[name='isyeriKodu']", "input#isyeriKodu", "input[name='kod']"],
      },
      sistem_sifresi: {
        label: "Sistem Şifresi",
        selectors: ["input[name='sistemSifresi']", "input#sistemSifresi", "input[name='password']"],
      },
      isyeri_sifresi: {
        label: "İşyeri Şifresi",
        selectors: ["input[name='isyeriSifresi']", "input#isyeriSifresi"],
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
        selectors: ["input[name='kullaniciAdi']", "input#kullaniciAdi", "input[type='text']"],
      },
      isyeri_kodu: {
        label: "İşyeri Kodu",
        selectors: ["input[name='isyeriKodu']", "input#isyeriKodu", "input[name='kod']"],
      },
      sistem_sifresi: {
        label: "Sistem Şifresi",
        selectors: ["input[name='sistemSifresi']", "input#sistemSifresi"],
      },
      isyeri_sifresi: {
        label: "İşyeri Şifresi",
        selectors: ["input[name='isyeriSifresi']", "input#isyeriSifresi"],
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

export function buildAutofillScript(
  portal: PortalDefinition,
  cred: PortalCredentialData
): string {
  const entries: { selectors: string[]; value: string }[] = [];
  if (portal.fields.kullanici_adi && cred.kullanici_adi) {
    entries.push({ selectors: portal.fields.kullanici_adi.selectors, value: cred.kullanici_adi });
  }
  if (portal.fields.isyeri_kodu && cred.isyeri_kodu) {
    entries.push({ selectors: portal.fields.isyeri_kodu.selectors, value: cred.isyeri_kodu });
  }
  if (portal.fields.sistem_sifresi && cred.sistem_sifresi) {
    entries.push({ selectors: portal.fields.sistem_sifresi.selectors, value: cred.sistem_sifresi });
  }
  if (portal.fields.isyeri_sifresi && cred.isyeri_sifresi) {
    entries.push({ selectors: portal.fields.isyeri_sifresi.selectors, value: cred.isyeri_sifresi });
  }

  const serialized = JSON.stringify(entries);

  // Only fills login credential inputs; CAPTCHA is intentionally left to the user.
  return `(function(){
    try {
      var fields = ${serialized};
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
      function tryFill() {
        try {
          if (!document || !document.body) return 0;
          var filled = 0;
          fields.forEach(function(item) {
            for (var i = 0; i < item.selectors.length; i++) {
              var el = document.querySelector(item.selectors[i]);
              if (el && !el.disabled && el.offsetParent !== null) {
                if (!el.value) { setNativeValue(el, item.value); }
                filled++;
                break;
              }
            }
          });
          return filled;
        } catch (err) {
          return 0;
        }
      }
      var attempts = 0;
      var timer = setInterval(function() {
        attempts++;
        var count = tryFill();
        if (count >= fields.length || attempts >= 20) {
          clearInterval(timer);
        }
      }, 500);
      window.addEventListener('DOMContentLoaded', tryFill);
      window.addEventListener('load', tryFill);
    } catch (e) {}
  })();`;
}
