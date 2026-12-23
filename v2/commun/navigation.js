/*
 * Navigation et onglets communs des widgets Grist du Lab 17 bis.
 * Fichier partagé : la même copie dans chaque dépôt (commun/navigation.js), à modifier ici puis à recopier.
 *
 * Deux niveaux, toujours les mêmes : la navigation (fr-nav) change d'écran, les onglets (fr-tabs) changent
 * de rubrique dans un écran.
 *
 * NavLab.nav(liens, { libelle, classe })          -> HTML de la navigation
 * NavLab.onglets(liens, { libelle, id, classe })  -> HTML de la liste d'onglets
 *   liens : [{ libelle, href, attributs, actif, classe }] ; avec href, un lien ; sans href, un bouton.
 *           « attributs » est du HTML déjà échappé (par exemple 'data-vue="liste"').
 * NavLab.panneau(id, liens, html) -> HTML du contenu de l'onglet ouvert, relié à la liste de même id
 *
 * Clavier : dans une liste d'onglets, les flèches, Début et Fin passent d'un onglet à l'autre.
 */
(function (global) {
  "use strict";

  function esc(s) {
    return String(s === null || s === undefined ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function element(l, classe, plus) {
    var a = " class=\"" + classe + "\"" + plus + (l.attributs ? " " + l.attributs : "");
    return l.href ? "<a href=\"" + esc(l.href) + "\"" + a + ">" + esc(l.libelle) + "</a>" : "<button type=\"button\"" + a + ">" + esc(l.libelle) + "</button>";
  }

  function nav(liens, o) {
    o = o || {};
    return "<nav class=\"fr-nav lab-nav" + (o.classe ? " " + o.classe : "") + "\" aria-label=\"" + esc(o.libelle || "Navigation") + "\"><ul class=\"fr-nav__list\">" +
      liens.map(function (l) {
        return "<li class=\"fr-nav__item" + (l.classe ? " " + l.classe : "") + "\">" + element(l, "fr-nav__link", l.actif ? " aria-current=\"page\"" : "") + "</li>";
      }).join("") + "</ul></nav>";
  }

  function onglets(liens, o) {
    o = o || {};
    var id = o.id || "lab-o", aucun = !liens.some(function (l) { return l.actif; });
    return "<div class=\"fr-tabs lab-onglets" + (o.classe ? " " + o.classe : "") + "\"><ul class=\"fr-tabs__list\" role=\"tablist\" aria-label=\"" + esc(o.libelle || "Rubriques") + "\">" +
      liens.map(function (l, i) {
        return "<li role=\"presentation\">" + element(l, "fr-tabs__tab", " role=\"tab\" id=\"" + id + "-" + i + "\" aria-selected=\"" + !!l.actif + "\" tabindex=\"" + (l.actif || (aucun && !i) ? 0 : -1) + "\"" +
          (l.panneau ? " aria-controls=\"" + esc(l.panneau) + "\"" : (o.panneau === false ? "" : (l.actif ? " aria-controls=\"" + id + "-panneau\"" : "")))) + "</li>";
      }).join("") + "</ul></div>";
  }
  function panneau(id, liens, html) {
    var i = -1;
    liens.forEach(function (l, k) { if (l.actif) { i = k; } });
    return "<div class=\"lab-panneau\" id=\"" + id + "-panneau\" role=\"tabpanel\"" + (i < 0 ? "" : " aria-labelledby=\"" + id + "-" + i + "\"") + ">" + html + "</div>";
  }

  // L'écran est redessiné après un changement d'onglet : le focus revient sur l'onglet choisi.
  function garderFocus(id) {
    [0, 60, 250].forEach(function (d) {
      setTimeout(function () {
        var a = document.activeElement, e = id && document.getElementById(id);
        if (e && (!a || a === document.body)) { e.focus({ preventScroll: true }); }
      }, d);
    });
  }
  // Sur un écran étroit, la ligne défile : l'élément ouvert est amené dans la partie visible.
  var vus = typeof WeakSet === "function" ? new WeakSet() : null, prevu = false;
  function montrer() {
    prevu = false;
    Array.prototype.forEach.call(document.querySelectorAll(".lab-nav [aria-current=page], .lab-onglets [aria-selected=true]"), function (e) {
      if (vus && vus.has(e)) { return; }
      var l = e.closest("ul");
      if (!l || !l.clientWidth) { return; }
      if (vus) { vus.add(e); }
      if (l.scrollWidth <= l.clientWidth + 1) { return; }
      var r = e.getBoundingClientRect(), z = l.getBoundingClientRect();
      if (r.left < z.left) { l.scrollLeft += r.left - z.left - 24; } else if (r.right > z.right) { l.scrollLeft += r.right - z.right + 24; }
    });
  }
  function prevoir() { if (!prevu) { prevu = true; (global.requestAnimationFrame || setTimeout)(montrer); } }

  if (global.document) {
    document.addEventListener("keydown", function (ev) {
      var t = ev.target.closest && ev.target.closest(".lab-onglets [role=tab]");
      if (!t || ev.altKey || ev.ctrlKey || ev.metaKey) { return; }
      var l = Array.prototype.slice.call(t.closest("[role=tablist]").querySelectorAll("[role=tab]")), i = l.indexOf(t), n;
      if (ev.key === "ArrowRight") { n = l[(i + 1) % l.length]; }
      else if (ev.key === "ArrowLeft") { n = l[(i - 1 + l.length) % l.length]; }
      else if (ev.key === "Home") { n = l[0]; }
      else if (ev.key === "End") { n = l[l.length - 1]; }
      else if (ev.key === " " && t.tagName === "A") { n = t; }
      else { return; }
      ev.preventDefault();
      n.focus();
      if (n.getAttribute("aria-selected") !== "true") { n.click(); }
      garderFocus(n.id);
    });
    document.addEventListener("click", function (ev) {
      var t = ev.target.closest && ev.target.closest(".lab-onglets [role=tab]");
      if (t && t.id) { garderFocus(t.id); }
    });
    var suivre = function () {
      prevoir();
      if (global.MutationObserver) { new MutationObserver(prevoir).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["aria-current", "aria-selected", "hidden"] }); }
    };
    if (document.body) { suivre(); } else { document.addEventListener("DOMContentLoaded", suivre); }
  }

  // Pagination du DSFR. page : à partir de 0 ; chaque bouton porte data-page (la page à ouvrir).
  function pagination(page, pages) {
    if (pages < 2) { return ""; }
    function b(n, texte, classe, titre, eteint) {
      return "<li><button type=\"button\" class=\"fr-pagination__link" + (classe ? " fr-pagination__link--" + classe : "") + "\"" + (n === page && !classe ? " aria-current=\"page\"" : "") + (eteint ? " disabled" : " data-page=\"" + n + "\"") + (titre ? " title=\"" + titre + "\"" : "") + ">" + texte + "</button></li>";
    }
    var l = [];
    for (var i = 0; i < pages; i++) { if (i === 0 || i === pages - 1 || Math.abs(i - page) < 2 || pages < 6) { l.push(i); } }
    var h = "<nav role=\"navigation\" class=\"fr-pagination lab-pagination\" aria-label=\"Pagination\"><ul class=\"fr-pagination__list\">" +
      b(0, "Première page", "first", "", page === 0) + b(page - 1, "Page précédente", "prev fr-pagination__link--lg-label", "", page === 0);
    l.forEach(function (n, k) {
      if (k && n - l[k - 1] > 1) { h += "<li><span class=\"fr-pagination__link\">…</span></li>"; }
      h += b(n, String(n + 1), "", "Page " + (n + 1) + " sur " + pages);
    });
    return h + b(page + 1, "Page suivante", "next fr-pagination__link--lg-label", "", page === pages - 1) + b(pages - 1, "Dernière page", "last", "", page === pages - 1) + "</ul></nav>";
  }

  // Chiffres clés : le même bandeau dans tous les widgets. liste : [{ n: valeur, html: valeur déjà en HTML, lib: libellé, detail, etat }]
  // etat : "vert", "orange" ou "rouge" ; le libellé doit suffire à comprendre, la couleur ne fait que l'appuyer.
  function chiffres(liste, o) {
    o = o || {};
    return "<ul class=\"lab-chiffres" + (o.classe ? " " + o.classe : "") + "\"" + (o.libelle ? " aria-label=\"" + esc(o.libelle) + "\"" : "") + ">" + liste.map(function (c) {
      return "<li class=\"lab-chiffre" + (c.etat ? " lab-chiffre--" + c.etat : "") + "\"><span class=\"lab-chiffre__n\">" + (c.html !== undefined ? c.html : esc(c.n)) + "</span> <span class=\"lab-chiffre__lib\">" + esc(c.lib) + "</span>" +
        (c.detail ? " <span class=\"lab-chiffre__detail\">" + esc(c.detail) + "</span>" : "") + "</li>";
    }).join("") + "</ul>";
  }

  global.NavLab = { nav: nav, onglets: onglets, panneau: panneau, pagination: pagination, chiffres: chiffres };
})(typeof window !== "undefined" ? window : globalThis);
