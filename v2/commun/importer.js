/*
 * Lecture d'un fichier CSV dans le navigateur, partagée par les widgets qui importent (annuaire, budget).
 * Le fichier n'est envoyé nulle part.
 *
 *   ImportLab.lire(texte)          { entetes, lignes } ; séparateur deviné (point-virgule, virgule, tabulation)
 *   ImportLab.fichier(f, suite)    lit un fichier ; UTF-8, ou Windows-1252 si le fichier vient d'un tableur ancien
 *   ImportLab.montant(t)           nombre, null si vide, NaN si illisible (« 1 200,50 € », « 1.200,50 », « 1200.5 »)
 *   ImportLab.date(t)              secondes UTC, null si vide, NaN si illisible (« 31/12/2026 », « 2026-12-31 »)
 */
(function (global) {
  'use strict';
  function lire(texte) {
    texte = String(texte || '').replace(/^\ufeff/, '');
    var premiere = texte.split(/\r?\n/)[0] || '';
    var sep = [';', ',', '\t'].map(function (s) { return [s, premiere.split(s).length]; }).sort(function (a, b) { return b[1] - a[1]; })[0][0];
    var lignes = [], ligne = [], cell = '', guill = false;
    for (var i = 0; i < texte.length; i++) {
      var c = texte[i];
      if (guill) {
        if (c === '"' && texte[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') guill = false; else cell += c;
      } else if (c === '"') guill = true;
      else if (c === sep) { ligne.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && texte[i + 1] === '\n') i++; ligne.push(cell); cell = ''; if (ligne.some(function (x) { return x.trim(); })) lignes.push(ligne); ligne = []; }
      else cell += c;
    }
    ligne.push(cell); if (ligne.some(function (x) { return x.trim(); })) lignes.push(ligne);
    return { entetes: (lignes.shift() || []).map(function (x) { return x.trim(); }), lignes: lignes };
  }
  function fichier(f, suite) {
    var l = new FileReader();
    l.onload = function () {
      var o = new Uint8Array(l.result), t = new TextDecoder('utf-8').decode(o);
      suite(t.indexOf('\ufffd') >= 0 ? new TextDecoder('windows-1252').decode(o) : t, f.name);
    };
    l.readAsArrayBuffer(f);
  }
  function montant(t) {
    var s = String(t === null || t === undefined ? '' : t).replace(/€|eur(os?)?$/gi, '').trim().replace(/[\u00a0\u202f]/g, ' ');
    if (!s) return null;
    if (/^[-+]?\d{1,3}[.,]\d{3}$/.test(s)) return NaN;   // « 1.500 » : mille cinq cents ou un et demi ? On ne devine pas.
    if (/^[-+]?\d+([.,]\d+)?$/.test(s) || /^[-+]?\d{1,3}([ .]\d{3})+(,\d+)?$/.test(s) || /^[-+]?\d{1,3}( \d{3})+(\.\d+)?$/.test(s)) {
      var points = /^[-+]?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s) && (s.indexOf(',') >= 0 || (s.match(/\./g) || []).length > 1);
      return Math.round(parseFloat((points ? s.replace(/\./g, '') : s).replace(/ /g, '').replace(',', '.')) * 100) / 100;
    }
    if (/^[-+]?\d{1,3}(,\d{3})+\.\d+$/.test(s)) return Math.round(parseFloat(s.replace(/,/g, '')) * 100) / 100;
    return NaN;
  }
  function date(t) {
    var s = String(t === null || t === undefined ? '' : t).trim(), m, a, mo, j;
    if (!s) return null;
    if ((m = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4}|\d{2})(?:\s.*)?$/.exec(s))) { a = +m[3]; j = +m[1]; mo = +m[2]; if (a < 100) a += 2000; }
    else if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/.exec(s))) { a = +m[1]; mo = +m[2]; j = +m[3]; }
    else return NaN;
    var d = new Date(Date.UTC(a, mo - 1, j));
    return d.getUTCMonth() === mo - 1 && d.getUTCDate() === j ? d.getTime() / 1000 : NaN;
  }
  var api = { lire: lire, fichier: fichier, montant: montant, date: date };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.ImportLab = api;
})(typeof window !== 'undefined' ? window : globalThis);
