/*
 * Gestes communs des widgets Grist du Lab 17 bis : erreurs sous les champs, focus, titre de la page, adresse de chaque écran.
 * Fichier partagé : la même copie dans chaque dépôt (commun/ergonomie.js), à modifier ici puis à recopier.
 *
 * Tout est automatique :
 *   - un champ mal rempli affiche son message en dessous (composant du DSFR), au lieu de la bulle du navigateur ;
 *     attribut facultatif data-erreur="…" sur le champ pour un message plus précis ;
 *   - quand l'écran est redessiné, le focus revient sur l'élément utilisé ; quand on change d'écran, il va au titre ;
 *   - le titre de l'onglet du navigateur suit le titre de l'écran.
 * ErgoLab.erreur(champ, message)   : affiche (ou retire, sans message) une erreur sous un champ
 * ErgoLab.modale({ titre, corps, valider, annuler, surValider }) : fenêtre modale du DSFR avec un formulaire.
 *     surValider(formulaire) est appelée quand la saisie est bonne ; la fenêtre se ferme, sauf si elle renvoie false
 * ErgoLab.redessiner(rendre)       : redessine l'écran sans perdre le champ en cours de saisie ni son curseur
 * ErgoLab.normal(texte)            : texte sans accents ni majuscules, pour les recherches
 * ErgoLab.erreurs([[champ, message], …]) : plusieurs erreurs à la fois ; le premier champ reçoit le focus
 * ErgoLab.titreService()           : titre du service seul, sans le nom de l'écran (utilisé par le compteur de visites)
 * ErgoLab.adresses({ lire, ouvrir }) : { noter(), initiale } : une adresse par écran
 *     lire()        : adresse de l'écran affiché (« /budget/3 », vide pour l'accueil)
 *     ouvrir(a)     : affiche l'écran de cette adresse (arrivée par un lien, bouton Retour)
 *     noter()       : à appeler après chaque affichage ; initiale : écran demandé par l'adresse d'arrivée
 */
(function (global) {
  "use strict";
  var doc = global.document;

  /* ---------- Erreurs ---------- */

  var GROUPES = ["fr-input-group", "fr-select-group", "fr-upload-group", "fr-checkbox-group", "fr-radio-group", "fr-fieldset"], compteur = 0;
  function groupe(c) {
    for (var n = c.parentElement; n && n !== doc.body; n = n.parentElement) {
      for (var i = 0; i < GROUPES.length; i++) { if (n.classList.contains(GROUPES[i])) { return { zone: n, classe: GROUPES[i] }; } }
    }
    return null;
  }
  function libelle(c) {
    var l = c.labels && c.labels[0];
    if (!l) { return c.getAttribute("aria-label") || ""; }
    l = l.cloneNode(true);
    Array.prototype.forEach.call(l.querySelectorAll(".fr-hint-text, .fr-sr-only, [class*=requis]"), function (n) { n.remove(); });
    return l.textContent.replace(/[*\s]+$/, "").replace(/\s+/g, " ").trim();
  }
  function message(c) {
    var v = c.validity, propre = c.getAttribute("data-erreur"), nom = libelle(c);
    if (v.customError) { return c.validationMessage; }
    if (propre) { return propre; }
    if (v.valueMissing) { return c.type === "checkbox" ? "Cochez cette case pour continuer." : c.tagName === "SELECT" || c.type === "radio" ? "Faites un choix" + (nom ? " pour « " + nom + " »." : ".") : "Renseignez" + (nom ? " « " + nom + " »." : " ce champ."); }
    if (v.typeMismatch && c.type === "email") { return "Saisissez une adresse électronique complète, par exemple nom@exemple.fr."; }
    if (v.typeMismatch && c.type === "url") { return "Saisissez une adresse web complète, qui commence par https://."; }
    if (v.badInput) { return c.type === "date" ? "Saisissez une date complète, par exemple 31/12/2026." : "Saisissez un nombre."; }
    if (v.rangeUnderflow) { return "Saisissez une valeur d'au moins " + c.min + "."; }
    if (v.rangeOverflow) { return "Saisissez une valeur de " + c.max + " au plus."; }
    if (v.patternMismatch && c.title) { return c.title; }
    return c.validationMessage || "Vérifiez cette réponse.";
  }
  function erreur(c, texte) {
    var g = groupe(c), id = c.getAttribute("data-lab-erreur"), m = id && doc.getElementById(id);
    if (!texte) {
      if (m) { m.remove(); }
      if (!id) { return; }
      c.removeAttribute("data-lab-erreur"); c.removeAttribute("aria-invalid");
      var d = (c.getAttribute("aria-describedby") || "").split(/\s+/).filter(function (x) { return x && x !== id; }).join(" ");
      if (d) { c.setAttribute("aria-describedby", d); } else { c.removeAttribute("aria-describedby"); }
      c.classList.remove("fr-input--error", "fr-select--error");
      if (g) { g.zone.classList.remove(g.classe + "--error"); }
      return;
    }
    if (!m) {
      id = "lab-erreur-" + (++compteur);
      m = doc.createElement("p"); m.id = id; m.className = "fr-error-text lab-erreur";
      if (g) { g.zone.appendChild(m); } else { c.insertAdjacentElement("afterend", m); }
      c.setAttribute("data-lab-erreur", id); c.setAttribute("aria-invalid", "true");
      c.setAttribute("aria-describedby", ((c.getAttribute("aria-describedby") || "") + " " + id).trim());
      if (c.tagName === "SELECT") { c.classList.add("fr-select--error"); } else if (c.classList.contains("fr-input")) { c.classList.add("fr-input--error"); }
      if (g) { g.zone.classList.add(g.classe + "--error"); }
    }
    m.textContent = texte;
  }

  function erreurs(l) {
    l = l.filter(function (x) { return x[0]; });
    l.forEach(function (x) { erreur(x[0], x[1]); });
    if (l.length) { l[0][0].focus({ preventScroll: true }); if (l[0][0].scrollIntoView) { l[0][0].scrollIntoView({ block: "center" }); } }
    return l.length;
  }

  var premier = null;
  doc.addEventListener("invalid", function (ev) {
    var c = ev.target;
    if (!c.form || c.closest(".qd-questionnaire")) { return; }
    ev.preventDefault(); // pas de bulle du navigateur : le message est écrit sous le champ
    erreur(c, message(c));
    if (!premier) {
      premier = c;
      setTimeout(function () { var p = premier; premier = null; if (p && p.isConnected) { p.focus(); if (p.scrollIntoView) { p.scrollIntoView({ block: "center" }); } } }, 0);
    }
  }, true);
  ["input", "change"].forEach(function (t) {
    doc.addEventListener(t, function (ev) {
      var c = ev.target;
      if (c && c.getAttribute && c.getAttribute("data-lab-erreur") && c.validity) { if (c.validity.valid) { erreur(c, ""); } else if (t === "change") { erreur(c, message(c)); } }
    }, true);
  });

  /* ---------- Focus et titre ---------- */

  var dernier = null, geste = 0, titreEcran = null, titreMis = null, base = null;
  function selecteur(e) {
    var s = e.tagName.toLowerCase();
    Array.prototype.forEach.call(e.attributes, function (a) {
      if (/^(data-(?!lab-)|name$|href$|type$)/.test(a.name) && a.value.length < 200) { s += "[" + a.name + "=" + JSON.stringify(a.value) + "]"; }
    });
    return s;
  }
  function retenir(e) {
    if (!e || e === doc.body || !e.tagName) { return; }
    var s = selecteur(e), rang = 0;
    try { rang = Array.prototype.indexOf.call(doc.querySelectorAll(s), e); } catch (x) { s = ""; }
    dernier = { el: e, id: e.id, sel: s, rang: Math.max(0, rang), debut: null, fin: null };
    curseur();
  }
  function curseur() { try { if (dernier && dernier.el && "selectionStart" in dernier.el) { dernier.debut = dernier.el.selectionStart; dernier.fin = dernier.el.selectionEnd; } } catch (x) { /* champ sans curseur */ } }
  function visible(e) { return !!(e && e.isConnected && e.getClientRects().length && !e.disabled); }
  function h1() {
    return Array.prototype.filter.call(doc.querySelectorAll("main h1, [role=main] h1"), function (e) { return visible(e) && !e.closest("dialog"); })[0] || null;
  }
  function versTitre(t) {
    if (!t) { return; }
    if (!t.hasAttribute("tabindex")) { t.setAttribute("tabindex", "-1"); }
    t.classList.add("lab-titre");
    t.focus({ preventScroll: true });
    var r = t.getBoundingClientRect();
    if (r.top < 0 || r.bottom > global.innerHeight) { t.scrollIntoView({ block: "center" }); }
  }

  // Seuls les messages courts sont annoncés aux lecteurs d'écran, pas l'écran entier.
  var region = null, annonces = null;
  function annoncer() {
    var l = Array.prototype.filter.call(doc.querySelectorAll("main .fr-alert--success, main .fr-alert--error, main .fr-alert--warning, main [data-annonce]"), function (e) { return visible(e) && !e.closest("[role=alert], [role=status]"); })
      .map(function (e) { return e.textContent.replace(/\s+/g, " ").trim().slice(0, 300); });
    var neufs = annonces ? l.filter(function (t) { return t && annonces.indexOf(t) < 0; }) : [];
    annonces = l;
    if (!region) { region = doc.createElement("p"); region.className = "fr-sr-only"; region.id = "lab-annonce"; region.setAttribute("role", "status"); doc.body.appendChild(region); }
    if (neufs.length && region.textContent !== neufs.join(" ")) { region.textContent = neufs.join(" "); }
    else if (region.textContent && !l.some(function (t) { return region.textContent.indexOf(t) >= 0; })) { region.textContent = ""; } // message disparu de l'écran
  }

  // Tableau plus large que l'écran, sans lien ni bouton dedans : il doit pouvoir défiler au clavier (Safari ne le permet pas seul).
  function defilables() {
    Array.prototype.forEach.call(doc.querySelectorAll(".fr-table__container, .sp-defile"), function (e) {
      if (e.scrollWidth > e.clientWidth + 1 && !e.querySelector("a[href], button, input, select, textarea")) {
        if (!e.hasAttribute("tabindex")) {
          e.setAttribute("tabindex", "0"); e.setAttribute("role", "region");
          var c = e.querySelector("caption"); e.setAttribute("aria-label", (c && c.textContent.trim()) || "Tableau, à faire défiler");
        }
      }
    });
  }

  var prevu = false;
  function apres() {
    prevu = false;
    annoncer();
    defilables();
    var t = h1(), texte = t ? t.textContent.replace(/\s+/g, " ").trim() : null, change = texte !== null && titreEcran !== null && texte !== titreEcran;
    if (texte !== null) { titreEcran = texte; }
    titrer(texte);
    // Ne jamais prendre le focus à Grist ou à la page hôte : seulement si la personne travaille déjà dans le widget.
    if (!doc.hasFocus() || !dernier || Date.now() - geste > 15000) { return; }
    var a = doc.activeElement, perdu = !a || a === doc.body, el = dernier.el;
    if (!perdu && !(change && a.closest(".lab-nav"))) { return; }
    if (perdu && el.isConnected && visible(el)) { return; } // la personne a quitté le champ elle-même
    var champ = el.matches && el.matches("input, select, textarea"), onglet = el.getAttribute && el.getAttribute("role") === "tab";
    if (change && !champ && !onglet) { versTitre(t); return; }
    var n = dernier.id ? doc.getElementById(dernier.id) : null;
    if (!visible(n) && dernier.sel) { try { n = doc.querySelectorAll(dernier.sel)[dernier.rang] || null; } catch (x) { n = null; } }
    if (visible(n)) {
      var d = dernier.debut, f = dernier.fin;
      n.focus({ preventScroll: true });
      if (d !== null && n.setSelectionRange) { try { n.setSelectionRange(d, f); } catch (x) { /* type sans curseur */ } }
    } else { versTitre(t); }
  }
  function prevoir() { if (!prevu) { prevu = true; setTimeout(apres, 0); } }

  function titreService() { if (base === null || (doc.title !== titreMis && titreMis !== null)) { base = doc.title; } return base; }
  function titrer(texte) {
    if (doc.documentElement.hasAttribute("data-titre-propre")) { return; }
    var b = titreService(), t = texte && texte !== b ? texte + " - " + b : b;
    if (doc.title !== t) { doc.title = t; }
    titreMis = t;
  }

  doc.addEventListener("focusin", function (ev) { retenir(ev.target); });
  ["keyup", "input", "click"].forEach(function (t) { doc.addEventListener(t, curseur, true); });
  ["pointerdown", "keydown", "click"].forEach(function (t) { doc.addEventListener(t, function () { geste = Date.now(); }, true); });
  function suivre() { new MutationObserver(prevoir).observe(doc.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] }); prevoir(); }
  if (doc.body) { suivre(); } else { doc.addEventListener("DOMContentLoaded", suivre); }

  function redessiner(rendre) {
    var a = doc.activeElement, id = a && a.id, d = null, f = null;
    try { d = a.selectionStart; f = a.selectionEnd; } catch (e) { /* champ sans curseur */ }
    rendre();
    var n = id && doc.getElementById(id);
    if (n && n !== doc.activeElement) { n.focus({ preventScroll: true }); if (d !== null && n.setSelectionRange) { try { n.setSelectionRange(d, f); } catch (e) { /* champ sans curseur */ } } }
  }
  function normal(t) { return String(t === null || t === undefined ? "" : t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); }

  /* ---------- Fenêtre modale ---------- */

  function echapper(s) { return String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); }
  // Portée par l'élément <dialog> du navigateur : focus gardé dans la fenêtre, touche Échap, retour au bouton d'origine.
  function modale(o) {
    var origine = doc.activeElement, d = doc.createElement("dialog");
    d.className = "fr-modal fr-modal--opened"; d.setAttribute("aria-labelledby", "lab-modale-titre");
    d.innerHTML = "<div class=\"fr-container fr-container--fluid fr-container-md\"><div class=\"fr-grid-row fr-grid-row--center\"><div class=\"fr-col-12 fr-col-md-8 fr-col-lg-6\"><form class=\"fr-modal__body\">" +
      "<div class=\"fr-modal__header\"><button type=\"button\" class=\"fr-btn--close fr-btn\" data-non>Fermer</button></div>" +
      "<div class=\"fr-modal__content\"><h1 class=\"fr-modal__title\" id=\"lab-modale-titre\">" + echapper(o.titre) + "</h1>" + o.corps + "</div>" +
      "<div class=\"fr-modal__footer\"><ul class=\"fr-btns-group fr-btns-group--right fr-btns-group--inline-reverse fr-btns-group--inline-lg\"><li><button type=\"submit\" class=\"fr-btn\">" + echapper(o.valider) + "</button></li>" +
      "<li><button type=\"button\" class=\"fr-btn fr-btn--secondary\" data-non>" + echapper(o.annuler || "Annuler") + "</button></li></ul></div></form></div></div></div>";
    d.addEventListener("click", function (e) { if (e.target === d || e.target.closest("[data-non]")) { d.close(); } });
    d.querySelector("form").addEventListener("submit", function (e) { e.preventDefault(); if (o.surValider(e.target) !== false) { d.close(); } });
    d.addEventListener("close", function () { d.remove(); if (origine && doc.contains(origine)) { origine.focus(); } });
    doc.body.appendChild(d); d.showModal();
    var c = d.querySelector(".fr-modal__content input, .fr-modal__content select, .fr-modal__content textarea"); if (c) { c.focus(); }
    return d;
  }

  /* ---------- Adresse de chaque écran ---------- */

  function adresses(o) {
    var pret = false;
    function lue() { var h = global.location.hash.replace(/^#/, ""); return /^\//.test(h) ? decodeURI(h) : ""; }
    function noter() {
      var a = o.lire() || "";
      if (a === lue()) { pret = true; return; }
      // L'adresse d'arrivée est remplacée ; ensuite chaque écran s'ajoute à l'historique, pour le bouton Retour.
      try { global.history[pret ? "pushState" : "replaceState"](null, "", global.location.pathname + global.location.search + (a ? "#" + encodeURI(a) : "")); } catch (e) { /* adresse non modifiable ici */ }
      pret = true;
    }
    global.addEventListener("popstate", function () { if (!/^#reglages/.test(global.location.hash) && lue() !== (o.lire() || "")) { o.ouvrir(lue()); } });
    return { noter: noter, initiale: lue() };
  }

  global.ErgoLab = { erreur: erreur, erreurs: erreurs, titreService: titreService, adresses: adresses, modale: modale, redessiner: redessiner, normal: normal };
})(window);
