/* call-track.js — «дзвінок із сайту» у CRM.
   1) Запам'ятовує, звідки прийшов відвідувач (gclid / utm_*, сторінка входу) на 30 днів.
   2) Коли відвідувач натискає номер телефону, Telegram, Viber чи WhatsApp, створює в CRM (таблиця leads)
      картку з джерелом, сторінкою й часом. Номер клієнта сайт не знає — менеджер дописує його після дзвінка.
   3) Шле подію в Google Analytics (phone_call_click / messenger_click) і, якщо задано CALL_LABEL, конверсію Google Ads.
   Підключення: <script src="/call-track.js" defer></script> на кожній сторінці. */
(function () {
  "use strict";
  var SUPABASE_URL = "https://rhduokjaawmorcyiuviy.supabase.co";
  var SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJoZHVva2phYXdtb3JjeWl1dml5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODA4NDE1NDgsImV4cCI6MjA5NjQxNzU0OH0.usjLWtdJW0OJt8dgUfCnkVljKN6kpG7vJ907Y_XWieg";
  var CALL_LABEL = "AW-18171698074/QROzCMjg18QdEJq3-NhD"; // напр. "AW-18171698074/XXXXXXXX" — конверсія «Дзвінок із сайту» в Google Ads (коли створимо)
  var CONTACT_LABEL = "AW-18171698074/5GutCNnZ26UdEJq3-NhD"; // існуюча основна конверсія «Контакт»
  var KEY = "bsa_attr", TTL = 30 * 864e5, GAP = 30 * 60e3;

  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  function ss(k, v) { try { if (v === undefined) return sessionStorage.getItem(k); sessionStorage.setItem(k, v); } catch (e) { return null; } }

  // ── 1. атрибуція ───────────────────────────────────────────────────────
  var p = new URLSearchParams(location.search), attr = {};
  ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "gclid", "gbraid", "wbraid"].forEach(function (k) {
    var v = p.get(k); if (v) attr[k] = v.slice(0, 150);
  });
  if (Object.keys(attr).length) {
    attr.landing = location.pathname;
    attr.ts = Date.now();
    ls(KEY, JSON.stringify(attr));
    // сумісність зі старими формами, що читають sessionStorage.bsa_utm
    var q = location.search.slice(1).split("&").filter(function (x) { return /^(utm_|gclid=)/.test(x); }).join("&");
    if (q) ss("bsa_utm", q);
  } else if (!ss("bsa_ref") && document.referrer && document.referrer.indexOf(location.host) < 0) {
    ss("bsa_ref", document.referrer.slice(0, 120));
  }
  function getAttr() {
    try {
      var a = JSON.parse(ls(KEY) || "null");
      if (a && Date.now() - a.ts < TTL) return a;
    } catch (e) { /* */ }
    return null;
  }

  // ── 1б. мітка джерела в КОЖНІЙ заявці з форм (форми шлють у /rest/v1/leads напряму) ─
  function attrJson() {
    var at = getAttr(); if (!at) return null;
    var u = {}; Object.keys(at).forEach(function (k) { if (k !== "ts") u[k] = at[k]; });
    return JSON.stringify(u).slice(0, 500);
  }
  if (window.fetch && !window.__bsaFetchWrapped) {
    window.__bsaFetchWrapped = true;
    var _fetch = window.fetch;
    window.fetch = function (url, opt) {
      try {
        if (typeof url === "string" && url.indexOf("/rest/v1/leads") > 0 && opt && /post/i.test(opt.method || "") && typeof opt.body === "string") {
          var b = JSON.parse(opt.body), aj = attrJson();
          if (b && !Array.isArray(b) && aj && !b.utm) { b.utm = aj; opt = Object.assign({}, opt, { body: JSON.stringify(b) }); }
        }
      } catch (e) { /* */ }
      return _fetch.call(this, url, opt);
    };
  }

  // ── 2. послуга за сторінкою ────────────────────────────────────────────
  function service() {
    var u = location.pathname;
    if (/^\/dogovir/.test(u)) return "Договір купівлі-продажу";
    if (/^\/otsinka/.test(u)) return "Оцінка / експертиза";
    if (/^\/(rozmytnennya|avto-ssha)/.test(u)) return "Розмитнення";
    return null;
  }
  function kyivTime() {
    try { return new Date().toLocaleString("uk-UA", { timeZone: "Europe/Kyiv", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }); }
    catch (e) { return new Date().toISOString(); }
  }

  // ── 2б. орієнтовна цінність конверсії за послугою (типова ціна з сайту, грн).
  // Google Ads бере її, лише якщо в дії-конверсії вибрано «окрема цінність для кожної конверсії».
  var VALUES = { "Договір купівлі-продажу": 2500, "Оцінка / експертиза": 2000, "Розмитнення": 4800 };
  var VALUED = ["AW-18171698074/K4vRCNbZ26UdEJq3-NhD", "AW-18171698074/5GutCNnZ26UdEJq3-NhD"]; // заявка з форми, «Контакт»
  if (typeof window.gtag === "function" && !window.__bsaGtagWrapped) {
    window.__bsaGtagWrapped = true;
    var _gtag = window.gtag;
    window.gtag = function (a, b, c) {
      try {
        if (a === "event" && b === "conversion" && c && VALUED.indexOf(c.send_to) >= 0 && c.value == null) {
          var v = VALUES[service()];
          if (v) arguments[2] = Object.assign({}, c, { value: v, currency: "UAH" });
        }
      } catch (e) { /* */ }
      return _gtag.apply(this, arguments);
    };
  }

  // ── 3. клік по контакту ────────────────────────────────────────────────
  function channel(href) {
    if (/^tel:/i.test(href)) return { ch: "call", name: "Дзвінок із сайту", what: "номер " + href.replace(/^tel:/i, "") };
    if (/t\.me\/|telegram\.me\//i.test(href)) return { ch: "telegram", name: "Telegram із сайту", what: "Telegram" };
    if (/^viber:/i.test(href)) return { ch: "viber", name: "Viber із сайту", what: "Viber" };
    if (/wa\.me\/|whatsapp/i.test(href)) return { ch: "whatsapp", name: "WhatsApp із сайту", what: "WhatsApp" };
    return null;
  }

  function msgText(svc, code) {
    var what = {
      "Договір купівлі-продажу": "Цікавить оформлення договору купівлі-продажу авто.",
      "Оцінка / експертиза": "Цікавить оцінка авто.",
      "Розмитнення": "Цікавить розмитнення авто.",
    }[svc] || "Маю питання щодо авто.";
    return "Добрий день! " + what + " Код заявки: " + code;
  }
  function withText(href, ch, text) {
    var base = href.replace(/[?&](text|draft)=[^&]*/g, "");
    if (ch === "telegram") {
      base = base.replace(/\?$/, "");
      return base + (base.indexOf("?") < 0 ? "?" : "&") + "text=" + encodeURIComponent(text);
    }
    return base + (base.indexOf("?") < 0 ? "?" : "&") + "draft=" + encodeURIComponent(text);
  }

  document.addEventListener("click", function (e) {
    var a = e.target && e.target.closest ? e.target.closest("a[href]") : null;
    if (!a) return;
    var c = channel(a.getAttribute("href") || "");
    if (!c) return;

    var at = getAttr(), svc = service();
    try {
      if (typeof window.gtag === "function") {
        window.gtag("event", c.ch === "call" ? "phone_call_click" : "messenger_click", { channel: c.ch, page: location.pathname, service: svc || "" });
        if (CALL_LABEL && c.ch === "call") window.gtag("event", "conversion", { send_to: CALL_LABEL });
        // основна конверсія «Контакт»: частина сторінок шле її через onclick="gtagCallConversion()",
        // а на сторінках договору її не було — шлемо тут, якщо в посилання немає власного onclick
        if (!/gtag(Call|Telegram)Conversion/.test(a.getAttribute("onclick") || "") && (c.ch === "call" || c.ch === "telegram")) {
          if (typeof window.__loadGtag === "function") window.__loadGtag();
          window.gtag("event", "conversion", { send_to: CONTACT_LABEL, event_category: "contact", event_label: c.ch === "call" ? "phone_call" : "telegram_click" });
        }
      }
    } catch (x) { /* */ }

    // одна картка на канал за 30 хв, щоб повторні натискання не плодили дублікати
    var dk = "bsa_ct_" + c.ch, last = +(ss(dk) || 0), fresh = Date.now() - last >= GAP;

    // Telegram / Viber: чат відкривається з готовим текстом і кодом заявки,
    // той самий код пишемо в картку CRM — менеджер знаходить її пошуком «BSA-1234»
    var code = null;
    if (c.ch === "telegram" || c.ch === "viber") {
      code = (!fresh && ss(dk + "_code")) || ("BSA-" + (1000 + Math.floor(Math.random() * 9000)));
      ss(dk + "_code", code);
      try { a.setAttribute("href", withText(a.getAttribute("href"), c.ch, msgText(svc, code))); } catch (x) { /* */ }
    }
    if (!fresh) return;
    ss(dk, String(Date.now()));

    var from = at && at.gclid ? "Google Ads" : at && at.utm_source ? at.utm_source : (ss("bsa_ref") ? "перехід з " + ss("bsa_ref") : "прямий захід / пошук");
    var utm = null;
    if (at) { var u = {}; Object.keys(at).forEach(function (k) { if (k !== "ts") u[k] = at[k]; }); utm = JSON.stringify(u).slice(0, 500); }
    var row = {
      name: c.name,
      source: at && at.gclid ? "Google" : "Дзвінок",
      service: svc,
      stage: "Новий лід",
      utm: utm,
      details: (code ? "Код заявки: " + code + " — клієнт надішле його в повідомленні.\n" : "") + (c.ch === "call"
        ? "Відвідувач натиснув " + c.what + " о " + kyivTime() + " (Київ). Номер клієнта сайт не знає — коли буде дзвінок приблизно в цей час, допишіть сюди телефон, ім'я й результат."
        : "Відвідувач відкрив " + c.what + " о " + kyivTime() + " (Київ). Знайдіть його повідомлення приблизно в цей час і допишіть контакт.") +
        "\nСторінка: " + location.pathname + "\nДжерело: " + from + "\nПристрій: " + (/Mobi|Android|iPhone/i.test(navigator.userAgent) ? "телефон" : "комп'ютер"),
    };
    try {
      fetch(SUPABASE_URL + "/rest/v1/leads", {
        method: "POST", keepalive: true,
        headers: { apikey: SUPABASE_KEY, Authorization: "Bearer " + SUPABASE_KEY, "Content-Type": "application/json", Prefer: "return=minimal" },
        body: JSON.stringify(row),
      }).catch(function () { /* трекінг не має заважати дзвінку */ });
    } catch (x) { /* */ }
  }, true);
})();
