// Plaza Market  actualizacion automatica
// Cada pagina trae <meta name="pm-version">. Si en /version.json hay una version mas nueva
// de esta pagina, se recarga sola (nadie tiene que tocar F5 ni Ctrl+F5).
// Si la persona esta escribiendo algo, no la interrumpe: espera, o le ofrece un boton.
(function () {
  if (window.__pmUpdate) return; window.__pmUpdate = true;

  // ---- Vendedor trae vendedor: si entró con un link de invitación (?inv=xxxxxxxx), lo guardamos para el registro ----
  try { var mInv = /[?&]inv=([0-9a-f]{8})(?:&|$)/i.exec(location.search); if (mInv) localStorage.setItem('pm_inv', mInv[1].toLowerCase()); } catch (e) {}

  try { if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js'); } catch (e) {}

  // ---- Desde donde usa Plaza Market esta persona: la app de Play Store o la pagina web ----
  // La app de Play Store abre la pagina con referrer "android-app://..." y en modo pantalla completa.
  var SB = 'https://djpjgublkjtmprkcypma.supabase.co';
  var ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRqcGpndWJsa2p0bXBya2N5cG1hIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODMzMDYwNTQsImV4cCI6MjA5ODg4MjA1NH0.pp3dWXoa-5iUtciNYce6L6DSOWuw3vbd-Do_YlhxusM';
  function canal() {
    try {
      var r = document.referrer || '';
      if (r.indexOf('android-app://') === 0) { sessionStorage.setItem('pm_twa', '1'); localStorage.setItem('pm_tiene_app', '1'); }
      if (sessionStorage.getItem('pm_twa') === '1') return 'app';
      var sa = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
      if (sa && /android/i.test(navigator.userAgent)) { localStorage.setItem('pm_tiene_app', '1'); return 'app'; }
      if (sa) return 'web-instalada';
    } catch (e) {}
    return 'web';
  }
  window.pmCanal = canal;
  function marcarUsoApp() {          // una vez por dia: anota en el perfil que esta persona usa la app
    try {
      var hoy = new Date().toISOString().slice(0, 10);
      if (localStorage.getItem('pm_app_uso') === hoy) return;
      var k = Object.keys(localStorage).filter(function (x) { return /^sb-.*-auth-token$/.test(x); })[0];
      if (!k) return;
      var s = JSON.parse(localStorage.getItem(k) || '{}');
      var tok = s.access_token, uid = s.user && s.user.id;
      if (!tok || !uid || (s.expires_at && s.expires_at * 1000 < Date.now())) return;
      var base = SB + '/rest/v1/pm_perfiles?id=eq.' + uid;
      var h = { apikey: ANON, Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json', Prefer: 'return=minimal' };
      var ahora = new Date().toISOString();
      fetch(base, { method: 'PATCH', headers: h, body: JSON.stringify({ ultimo_uso_app: ahora }) })
        .then(function (r) { if (r.ok) localStorage.setItem('pm_app_uso', hoy); }).catch(function () {});
      fetch(base + '&usa_app_desde=is.null', { method: 'PATCH', headers: h, body: JSON.stringify({ usa_app_desde: ahora }) }).catch(function () {});
    } catch (e) {}
  }
  if (canal() === 'app') setTimeout(marcarUsoApp, 4000);

  var meta = document.querySelector('meta[name="pm-version"]');
  var mia = meta ? meta.content : '';
  if (!mia) return;
  var pagina = location.pathname.split('/').pop() || 'index.html';
  if (!/\.html$/.test(pagina)) pagina += '.html';

  function escribiendo() {
    var a = document.activeElement;
    return !!(a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.isContentEditable));
  }
  function formularioConDatos() {
    var campos = document.querySelectorAll('input[type=text],input[type=email],input[type=tel],input[type=password],input[type=number],input:not([type]),textarea');
    for (var i = 0; i < campos.length; i++) {
      var c = campos[i];
      if (c.readOnly || c.disabled || c.offsetParent === null) continue;
      if (/buscador|busq|search/i.test(c.id + ' ' + c.name)) continue;
      if ((c.value || '').trim() && c.value !== c.defaultValue) return true;
    }
    return false;
  }

  function recargar(nueva) {
    var clave = 'pm_upd_' + pagina + '_' + nueva, intentos = 0;
    try { intentos = +(sessionStorage.getItem(clave) || 0); sessionStorage.setItem(clave, intentos + 1); } catch (e) {}
    if (intentos >= 2) return;                 // nunca entra en un bucle de recargas
    if (intentos === 0) { location.reload(); return; }
    var u = new URL(location.href); u.searchParams.set('v', nueva); location.replace(u.toString());
  }

  var barra = null;
  function ofrecer(nueva) {
    if (barra) return;
    barra = document.createElement('div');
    barra.style.cssText = 'position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:2147483000;background:#0f172a;color:#e2e8f0;' +
      'border:1px solid rgba(96,165,250,.5);border-radius:14px;padding:10px 12px 10px 16px;font:600 14px/1.3 Inter,system-ui,sans-serif;' +
      'box-shadow:0 10px 30px rgba(0,0,0,.5);display:flex;gap:12px;align-items:center;max-width:92vw;';
    barra.innerHTML = '<span>\u2728 Hay una versi\u00f3n nueva de Plaza Market</span>';
    var b = document.createElement('button');
    b.textContent = 'Actualizar';
    b.style.cssText = 'background:#2563eb;color:#fff;border:none;border-radius:10px;padding:8px 14px;font:700 14px Inter,system-ui,sans-serif;cursor:pointer;';
    b.onclick = function () { recargar(nueva); };
    barra.appendChild(b);
    document.body.appendChild(barra);
  }

  var pendiente = null;
  function revisar() {
    fetch('/version.json?t=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (v) {
        if (!v) return;
        var nueva = v[pagina];
        if (!nueva || nueva <= mia) return;   // misma version (o mas vieja): no hace nada
        if (escribiendo() || formularioConDatos()) { pendiente = nueva; ofrecer(nueva); return; }
        recargar(nueva);
      })
      .catch(function () {});
  }

  setTimeout(revisar, 2500);                                   // al entrar
  setInterval(revisar, 3 * 60 * 1000);                         // cada 3 minutos
  document.addEventListener('visibilitychange', function () {  // al volver a la app o a la pestana
    if (document.visibilityState === 'visible') revisar();
  });
  window.addEventListener('focus', revisar);
})();

// ---- Logo de temporada (automatico, Tincho 28/12/2026): gorro de Papa Noel del 1/12 al 1/1 inclusive y corona de Reyes del 2/1 al 7/1 inclusive (hora Argentina). Fuera de esas fechas no hace nada. ----
(function () {
  try {
    var ar = new Date(Date.now() - 3 * 3600 * 1000);
    var m = ar.getUTCMonth() + 1, d = ar.getUTCDate();
    var tipo = (m === 12 || (m === 1 && d === 1)) ? 'gorro' : ((m === 1 && d >= 2 && d <= 7) ? 'corona' : '');
    if (!tipo) return;
    var CORONA = '<defs><linearGradient id="pmTgC" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE58A"/><stop offset=".55" stop-color="#F5B800"/><stop offset="1" stop-color="#C98A00"/></linearGradient></defs>'
      + '<g transform="rotate(-10 50 6)"><polygon points="20,12 20,-10 30,1 37,-17 45,0 50,-24 55,0 63,-17 70,1 80,-10 80,12" fill="url(#pmTgC)" stroke="#8a5a00" stroke-width="1.6" stroke-linejoin="round"/>'
      + '<circle cx="20" cy="-11" r="3.4" fill="#FFE58A" stroke="#8a5a00" stroke-width="1"/><circle cx="37" cy="-18" r="3.4" fill="#FFE58A" stroke="#8a5a00" stroke-width="1"/><circle cx="50" cy="-25" r="3.6" fill="#FFE58A" stroke="#8a5a00" stroke-width="1"/><circle cx="63" cy="-18" r="3.4" fill="#FFE58A" stroke="#8a5a00" stroke-width="1"/><circle cx="80" cy="-11" r="3.4" fill="#FFE58A" stroke="#8a5a00" stroke-width="1"/>'
      + '<rect x="18" y="3" width="64" height="11" rx="3" fill="url(#pmTgC)" stroke="#8a5a00" stroke-width="1.6"/><circle cx="32" cy="8.5" r="3" fill="#E11D48"/><ellipse cx="50" cy="8.5" rx="4.5" ry="3.4" fill="#10B981"/><circle cx="68" cy="8.5" r="3" fill="#3B82F6"/></g>';
    var GORRO = '<g transform="rotate(-8 50 6)"><path d="M22 6 C26 -18 46 -32 68 -28 C84 -25 94 -12 96 6 L88 8 C86 -6 80 -14 70 -14 C58 -14 64 0 78 6 Z" fill="#DC2626" stroke="#7f1d1d" stroke-width="1.4" stroke-linejoin="round"/>'
      + '<rect x="16" y="0" width="68" height="13" rx="6.5" fill="#fff" stroke="#cbd5e1" stroke-width="1"/><circle cx="93" cy="9" r="7" fill="#fff" stroke="#cbd5e1" stroke-width="1"/></g>';
    var NS = 'http://www.w3.org/2000/svg';
    function decorar() {
      var lista = document.querySelectorAll('svg[viewBox="0 0 100 116"]');
      for (var i = 0; i < lista.length; i++) {
        var s = lista[i];
        if (s.getAttribute('data-temporada')) continue;
        s.setAttribute('data-temporada', tipo);
        s.style.overflow = 'visible';
        var g = document.createElementNS(NS, 'g');
        g.innerHTML = tipo === 'corona' ? CORONA : GORRO;
        s.appendChild(g);
      }
      var FONDO = '<svg xmlns="' + NS + '" viewBox="-50 -41.6 200 200"><rect x="-50" y="-41.6" width="200" height="200" fill="#0057E7"/><path d="M50 8 C31 8 16 23 16 42 C16 66 50 108 50 108 C50 108 84 66 84 42 C84 23 69 8 50 8 Z" fill="#fff"/><circle cx="50" cy="40" r="13" fill="#0057E7"/>' + (tipo === 'corona' ? CORONA : GORRO) + '</svg>';
      var imgs = document.querySelectorAll('img[src*="icon-192"], img[src*="icon-512"]');
      for (var j = 0; j < imgs.length; j++) {
        if (imgs[j].getAttribute('data-temporada')) continue;
        imgs[j].setAttribute('data-temporada', tipo);
        imgs[j].src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(FONDO);
      }
      var pins = document.querySelectorAll('div.pin');
      for (var k = 0; k < pins.length; k++) {
        if (pins[k].getAttribute('data-temporada')) continue;
        pins[k].setAttribute('data-temporada', tipo);
        var sp = document.createElement('span');
        sp.style.display = 'inline-flex';
        sp.innerHTML = '<svg viewBox="0 -30 100 146" width="34" height="50" style="flex-shrink:0;overflow:visible"><defs><linearGradient id="pmTgP" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#60a5fa"/><stop offset="1" stop-color="#6366f1"/></linearGradient></defs><path d="M50 8 C31 8 16 23 16 42 C16 66 50 108 50 108 C50 108 84 66 84 42 C84 23 69 8 50 8 Z" fill="url(#pmTgP)"/><circle cx="50" cy="40" r="13" fill="#0B1120"/>' + (tipo === 'corona' ? CORONA : GORRO) + '</svg>';
        pins[k].parentNode.insertBefore(sp, pins[k]);
        pins[k].style.display = 'none';
      }
      try {
        var fav = '<svg xmlns="' + NS + '" viewBox="-6 -34 112 150"><rect x="-6" y="-34" width="112" height="150" rx="26" fill="#0057E7"/><path d="M50 8 C31 8 16 23 16 42 C16 66 50 108 50 108 C50 108 84 66 84 42 C84 23 69 8 50 8 Z" fill="#fff"/><circle cx="50" cy="40" r="13" fill="#0057E7"/>' + (tipo === 'corona' ? CORONA : GORRO) + '</svg>';
        var l = document.querySelector('link[rel="icon"]');
        if (!l) { l = document.createElement('link'); l.rel = 'icon'; document.head.appendChild(l); }
        l.type = 'image/svg+xml';
        l.href = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(fav);
      } catch (e) {}
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', decorar); else decorar();
    setTimeout(decorar, 1500);
  } catch (e) {}
})();
