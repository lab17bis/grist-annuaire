/*
 * Thème clair ou sombre des widgets Grist du Lab 17 bis. Le choix est rangé dans le pied de page (voir page-dsfr.js).
 * Fichier partagé : la même copie dans chaque dépôt (commun/theme.js), à modifier ici puis à recopier. À charger en premier.
 *
 * Réglages facultatifs, sur la balise <html> :
 *   data-theme-defaut="light"   : thème sans choix de la personne (« auto » si absent : suit Grist, sinon l'appareil)
 *   data-theme-ancien="xx-theme" : ancienne clé du widget, reprise une fois pour ne pas perdre un choix déjà fait
 * Le choix vaut pour tous les widgets, sur cet appareil seulement. Événement « lab-theme » sur document à chaque changement.
 */
(function (global) {
  "use strict";
  var doc = global.document, racine = doc.documentElement, CLE = "lab-theme", VALEURS = ["auto", "light", "dark"], choix = null;
  function lire(c) { try { var v = c && localStorage.getItem(c); return VALEURS.indexOf(v) >= 0 ? v : null; } catch (e) { return null; } }
  function actuel() { return choix || lire(CLE) || lire(racine.getAttribute("data-theme-ancien")) || racine.getAttribute("data-theme-defaut") || "auto"; }
  function deGrist() {
    var st = getComputedStyle(racine);
    var m = (st.getPropertyValue("--grist-theme-page-bg") || st.getPropertyValue("--grist-theme-bg") || "").trim().match(/^#([0-9a-f]{6})$/i);
    if (!m) { return null; }
    var n = parseInt(m[1], 16);
    return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255 < 0.5 ? "dark" : "light";
  }
  function appliquer() {
    var t = actuel(), avant = racine.getAttribute("data-fr-theme");
    if (t === "auto") { t = deGrist() || (global.matchMedia && global.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"); }
    if (t !== avant) {
      racine.setAttribute("data-fr-theme", t);
      doc.dispatchEvent(new CustomEvent("lab-theme", { detail: t }));
    }
  }
  function choisir(v) {
    choix = VALEURS.indexOf(v) >= 0 ? v : "auto";
    try { localStorage.setItem(CLE, choix); } catch (e) { /* stockage indisponible : le choix vaut pour cette visite */ }
    appliquer();
  }
  // Impression et images : toujours sur fond clair, puis retour au thème choisi.
  function enClair(faire) {
    if (racine.getAttribute("data-fr-theme") !== "dark") { return Promise.resolve(faire()); }
    var avant = choix; choix = "light"; appliquer();
    function fin() { choix = avant; appliquer(); }
    return Promise.resolve().then(faire).then(function (r) { fin(); return r; }, function (e) { fin(); throw e; });
  }
  var avantPapier;
  global.addEventListener("beforeprint", function () { if (avantPapier === undefined) { avantPapier = choix; choix = "light"; appliquer(); } });
  global.addEventListener("afterprint", function () { if (avantPapier !== undefined) { choix = avantPapier; avantPapier = undefined; appliquer(); } });

  // Liste à placer dans le pied de page (l'aperçu des réglages a son propre pied : les listes restent accordées).
  var numero = 0;
  function accorder() { Array.prototype.forEach.call(doc.querySelectorAll(".pd-theme select"), function (s) { s.value = actuel(); }); }
  function selecteur() {
    var d = doc.createElement("div"); d.className = "pd-theme";
    var l = doc.createElement("label"), s = doc.createElement("select");
    l.className = "fr-label"; l.htmlFor = s.id = "lab-theme" + (numero++ ? "-" + numero : ""); l.textContent = "Thème";
    s.className = "fr-select"; s.setAttribute("aria-label", "Thème");
    [["auto", "Automatique"], ["light", "Clair"], ["dark", "Sombre"]].forEach(function (o) { var x = doc.createElement("option"); x.value = o[0]; x.textContent = o[1]; s.appendChild(x); });
    s.value = actuel();
    s.addEventListener("change", function () { choisir(s.value); accorder(); });
    d.appendChild(l); d.appendChild(s);
    return d;
  }
  global.addEventListener("storage", function (e) {
    if (e.key !== CLE) { return; }
    choix = null; appliquer(); accorder();
  });
  if (global.matchMedia) { var q = global.matchMedia("(prefers-color-scheme: dark)"); if (q.addEventListener) { q.addEventListener("change", appliquer); } }
  new MutationObserver(appliquer).observe(racine, { attributes: true, attributeFilter: ["style"] }); // Grist écrit ses couleurs ici
  appliquer();
  global.ThemeLab = { appliquer: appliquer, choisir: choisir, actuel: actuel, selecteur: selecteur, enClair: enClair };
})(window);
