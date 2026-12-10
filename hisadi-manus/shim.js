/* Phone bridge for the Manus Hisadi page inside the Android app (added at build time; the page itself is unchanged). */
(function () {
  var C = window.Capacitor;
  if (!C || !C.isNativePlatform || !C.isNativePlatform()) return;
  function P() { return C.Plugins && C.Plugins.HasadiPlugin; }
  function toB64(u8) { var s = '', n = 0x8000; for (var i = 0; i < u8.length; i += n) s += String.fromCharCode.apply(null, u8.subarray(i, i + n)); return btoa(s); }
  function mimeOf(f) { return /\.json$/i.test(f) ? 'application/json' : /\.csv$/i.test(f) ? 'text/csv' : /\.html?$/i.test(f) ? 'text/html' : /\.xlsx$/i.test(f) ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : /\.png$/i.test(f) ? 'image/png' : /\.jpe?g$/i.test(f) ? 'image/jpeg' : 'application/octet-stream'; }
  // Files (backup, Excel, CSV, report): the phone's own "save to" screen.
  var downloads = { save: async function (o) {
    var f = o.filename, d = o.data, a = { name: f, mime: (d && d.type) || mimeOf(f) };
    if (typeof d === 'string') a.data = d;
    else a.b64 = toB64(d instanceof Blob ? new Uint8Array(await d.arrayBuffer()) : d instanceof Uint8Array ? d : new Uint8Array(d));
    try { await P().saveFile(a); }
    catch (e) { if (/cancel/i.test(String(e && (e.message || e)))) { var x = new Error('declined'); x.code = 'declined'; throw x; } throw e; }
  } };
  window.claude = { use: async function (n) { return n === 'downloads' ? downloads : null; } };
  // Contacts: the phone's own contacts list (no permission needed).
  try {
    Object.defineProperty(navigator, 'contacts', { configurable: true, value: { select: async function () {
      var r; try { r = await P().pickContact(); } catch (e) { var x = new Error('aborted'); x.name = 'AbortError'; throw x; }
      return [{ name: [r.name || ''], tel: [r.tel || ''] }];
    } } });
  } catch (e) { }
  // WhatsApp and other web links: open outside the app.
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest && e.target.closest('a[href^="https://"]');
    if (!a) return; e.preventDefault(); P().openUrl({ url: a.href }).catch(function () { location.href = a.href; });
  }, true);
  // Back button: close the window/menu, then go to the overview, then leave.
  document.addEventListener('DOMContentLoaded', function () {
    var A = C.Plugins && C.Plugins.App; if (!A) return;
    A.addListener('backButton', function () {
      try {
        var cr = document.getElementById('confirm-root');
        if (cr && cr.innerHTML.trim()) { var no = cr.querySelector('[data-c="0"]') || cr.querySelector('button'); if (no) { no.click(); return; } cr.innerHTML = ''; return; }
        if (S.modal) { App.closeModal(); return; }
        if (S.menu) { S.menu = false; App.refresh(); return; }
        if (S.tab !== 'overview') { S.tab = 'overview'; App.refresh(); window.scrollTo(0, 0); return; }
      } catch (e) { }
      A.exitApp();
    });
  });
})();
