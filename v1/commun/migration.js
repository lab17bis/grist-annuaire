/*
 * Passage à une nouvelle version d'un widget, proposé dans l'éditeur. Fichier partagé : la même copie dans chaque dépôt.
 *
 * Rien ne s'affiche tant que le dépôt n'annonce pas de nouvelle version. L'annonce est un petit fichier public,
 * versions.json, placé à la racine du dépôt (hors des dossiers v1, v2…) : il se modifie sans republier le widget.
 *   { "proposer": false,          true : la nouvelle version est annoncée
 *     "version": 1,               numéro de la version proposée (dossier vN du dépôt)
 *     "nouveautes": ["…"],        quelques lignes, affichées telles quelles
 *     "details": "https://…",     facultatif : page qui détaille les changements
 *     "fin": "2027-06-30" }       facultatif : fin de la maintenance de l'ancienne version
 *
 * Qui le voit : les propriétaires du document (seuls à lire les règles d'accès), dans l'éditeur ouvert dans Grist.
 * Jamais sur une page publique, une page d'usage ou en démonstration.
 * Ce que fait le bouton : il remplace /vN/ par /vM/ dans l'adresse des widgets, dans les vues du document. Il ne touche
 * ni aux données, ni aux tables, ni aux réglages. Aucune donnée ne sort du document : versions.json est seulement lu.
 */
(function (global) {
  "use strict";
  var doc = global.document, ADRESSE = /^(https?:\/\/.*\/)([^\/]+)\/v(\d+)(?=\/|$)/, JOURS_REPORT = 14, JOURS_RETOUR = 30;
  var ici = ADRESSE.exec(global.location.href.split(/[?#]/)[0]);
  // Adresse d'essai (sans numéro) : rien à proposer.
  if (!ici) { return; }
  var base = ici[1], depot = ici[2], version = +ici[3], idDoc = "";

  function esc(s) { return String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); }
  function memoire(v) {
    var cle = "lab-migration:" + idDoc;
    try {
      if (v === undefined) { return JSON.parse(global.localStorage.getItem(cle) || "{}") || {}; }
      global.localStorage.setItem(cle, JSON.stringify(v));
    } catch (e) { /* stockage refusé : le message reviendra à la prochaine ouverture */ }
    return v || {};
  }
  function recent(date, jours) { return !!date && Date.now() - date < jours * 864e5; }
  function lignes(c) { return (c.id || []).map(function (id, i) { var o = {}; Object.keys(c).forEach(function (k) { o[k] = c[k][i]; }); return o; }); }
  function annonce(d) {
    return global.fetch(base + d + "/versions.json", { cache: "no-cache", credentials: "omit" })
      .then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
  }
  function proposee(a) { return a && a.proposer === true && +a.version > 0 ? +a.version : 0; }

  /* ---------- Vues du document qui affichent un widget de la même adresse ---------- */

  function vuesDuDocument() {
    return Promise.all(["_grist_Views_section", "_grist_Views"].map(function (t) { return global.grist.docApi.fetchTable(t); })).then(function (m) {
      var pages = {};
      lignes(m[1]).forEach(function (v) { pages[v.id] = v.name; });
      return lignes(m[0]).map(function (s) {
        var o, cv;
        try { o = JSON.parse(s.options || "{}"); cv = typeof o.customView === "string" ? JSON.parse(o.customView) : o.customView; } catch (e) { return null; }
        var x = cv && cv.url && ADRESSE.exec(cv.url);
        return x && x[1] === base && s.parentId ? { id: s.id, options: o, custom: cv, depot: x[2], version: +x[3], page: s.title || pages[s.parentId] || "" } : null;
      }).filter(Boolean);
    });
  }
  function changer(vues, cible) {
    return global.grist.docApi.applyUserActions(vues.map(function (v) {
      var cv = Object.assign({}, v.custom, { url: v.custom.url.replace(ADRESSE, "$1$2/v" + cible) });
      return ["UpdateRecord", "_grist_Views_section", v.id, { options: JSON.stringify(Object.assign({}, v.options, { customView: JSON.stringify(cv) })) }];
    }));
  }

  /* ---------- Messages ---------- */

  function placer(el) {
    var barre = doc.querySelector(".cl-barre");
    if (!barre) { return; }
    barre.parentNode.insertBefore(el, barre);
  }
  function bandeau(a, vues) {
    var el = doc.createElement("div");
    el.className = "fr-notice fr-notice--info lab-migration";
    el.innerHTML = "<div class=\"fr-container\"><div class=\"fr-notice__body\"><p><span class=\"fr-notice__title\">La version " + (+a.version) + " de ce widget est disponible.</span> " +
      "<span class=\"fr-notice__desc\">Vos données et vos réglages sont conservés.</span> " +
      "<button type=\"button\" class=\"fr-notice__link lab-migration__lien\" data-voir>Voir les nouveautés et mettre à jour</button></p>" +
      "<button type=\"button\" class=\"fr-btn--close fr-btn\" title=\"Me le rappeler dans " + JOURS_REPORT + " jours\" data-tard>Plus tard</button></div></div>";
    el.querySelector("[data-tard]").addEventListener("click", function () { memoire(Object.assign(memoire(), { report: Date.now(), reportVersion: +a.version })); el.remove(); });
    el.querySelector("[data-voir]").addEventListener("click", function () { fenetre(a, vues, el); });
    placer(el);
  }
  function nonEnregistre() { var b = doc.querySelector(".cl-titre .fr-badge"); return !!b && !/^enregistré$/i.test(b.textContent.trim()); }
  function dateLisible(d) { var x = /^\d{4}-\d{2}-\d{2}$/.test(d || "") ? new Date(d + "T12:00:00") : null; return x && !isNaN(x) ? x.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : ""; }
  function alerte(type, html) { return "<div class=\"fr-alert fr-alert--" + type + " fr-alert--sm fr-mb-2w\"><p>" + html + "</p></div>"; }

  function fenetre(a, toutes, el) {
    var cible = +a.version, vues = toutes.filter(function (v) { return v.prete; }), restent = toutes.filter(function (v) { return !v.prete && v.version < cible; });
    var autres = vues.some(function (v) { return v.depot !== depot; }), fin = dateLisible(a.fin);
    var nouveautes = (Array.isArray(a.nouveautes) ? a.nouveautes : []).slice(0, 8);
    function liste(l) { return "<ul class=\"fr-text--sm\">" + l.map(function (v) { return "<li>" + (v.page ? esc(v.page) + " (" + esc(v.depot) + ")" : esc(v.depot)) + "</li>"; }).join("") + "</ul>"; }
    function radio(val, titre, aide, coche) {
      return "<div class=\"fr-fieldset__element\"><div class=\"fr-radio-group\"><input type=\"radio\" name=\"mig\" id=\"mig-" + val + "\" value=\"" + val + "\"" + (coche ? " checked" : "") + "><label class=\"fr-label\" for=\"mig-" + val + "\">" + titre + "<span class=\"fr-hint-text\">" + aide + "</span></label></div></div>";
    }
    var corps = "<div data-mig-etat role=\"alert\">" + (nonEnregistre() ? alerte("warning", "Des réglages ne sont pas enregistrés. Fermez cette fenêtre, enregistrez-les, puis recommencez.") : "") + "</div>" +
      (nouveautes.length ? "<h2 class=\"fr-h6 fr-mb-1w\">Ce qui change</h2><ul>" + nouveautes.map(function (n) { return "<li>" + esc(n) + "</li>"; }).join("") + "</ul>" : "") +
      (/^https:\/\//.test(a.details || "") ? "<p><a class=\"fr-link\" href=\"" + esc(a.details) + "\" target=\"_blank\" rel=\"noopener noreferrer\" title=\"Tous les changements - nouvelle fenêtre\">Tous les changements</a></p>" : "") +
      "<p><strong>Rien n'est perdu</strong> : vos données, tables, réglages et règles d'accès ne changent pas, et vous pouvez revenir à la version " + version + ". Par précaution, dupliquez d'abord le document (dans Grist : Partager, puis « Dupliquer le document »).</p>" +
      (autres ? "<fieldset class=\"fr-fieldset\" aria-labelledby=\"mig-l\"><legend class=\"fr-fieldset__legend\" id=\"mig-l\">Widgets à mettre à jour</legend>" +
        radio("tous", "Tous les widgets de ce document", "Recommandé : " + vues.length + " vues, pour que les widgets reliés restent dans la même version.", true) +
        radio("seul", "Seulement celui-ci", "Les autres widgets gardent leur version.", false) + "</fieldset>" : "") +
      (restent.length ? "<p class=\"fr-text--sm fr-mb-1v\">Sans nouvelle version pour l'instant, ces widgets ne changent pas :</p>" + liste(restent) : "") +
      "<p class=\"fr-text--sm\">Une page publique déjà partagée garde son ancienne version : recopiez son lien depuis l'onglet Publication.</p>" +
      (fin ? "<p class=\"fr-text--sm\">La version " + version + " sera maintenue jusqu'au " + esc(fin) + ".</p>" : "");
    var occupe = false;
    var d = global.ErgoLab.modale({ titre: "Passer à la version " + cible, corps: corps, valider: "Passer à la version " + cible, annuler: "Pas maintenant", surValider: function (f) {
      var zone = f.querySelector("[data-mig-etat]"), r = f.querySelector("input[name=mig]:checked");
      if (nonEnregistre()) { zone.innerHTML = alerte("warning", "Des réglages ne sont pas enregistrés. Fermez cette fenêtre, enregistrez-les, puis recommencez."); zone.scrollIntoView({ block: "nearest" }); return false; }
      if (occupe) { return false; }
      occupe = true;
      var choisies = vues.filter(function (v) { return !r || r.value === "tous" || v.depot === depot; });
      // Noté avant l'écriture : Grist recharge la vue dès que son adresse change.
      var avant = memoire();
      memoire(Object.assign({}, avant, { fait: Date.now(), de: version, vers: cible, vues: choisies.map(function (v) { return v.id; }) }));
      changer(choisies, cible).then(function () { d.close(); el.remove(); }, function () {
        occupe = false; memoire(avant);
        zone.innerHTML = alerte("error", "Grist a refusé la mise à jour. Vous pouvez la faire à la main : dans le panneau de droite de Grist, remplacez l'adresse du widget par <code>" + esc(base + depot + "/v" + cible + "/") + "</code>");
        zone.scrollIntoView({ block: "nearest" });
      });
      return false;
    } });
    // Le focus va au titre plutôt qu'au premier champ : la fenêtre se lit depuis le début.
    var t = d.querySelector(".fr-modal__title"); t.tabIndex = -1; t.focus(); d.scrollTop = 0;
  }

  function confirmation(m, vues) {
    var el = doc.createElement("div");
    el.className = "fr-alert fr-alert--success fr-alert--sm lab-migration lab-migration--faite";
    el.setAttribute("role", "status");
    el.innerHTML = "<p>Version " + version + " installée. Vos données et vos réglages sont conservés. <button type=\"button\" class=\"fr-link lab-migration__lien\" data-retour>Revenir à la version " + (+m.de) + "</button></p>" +
      "<button type=\"button\" class=\"fr-btn--close fr-btn\" title=\"Masquer le message\" data-ok>Masquer le message</button>";
    function oublier() { var x = memoire(); delete x.fait; memoire(x); }
    el.querySelector("[data-ok]").addEventListener("click", function () { oublier(); el.remove(); });
    el.querySelector("[data-retour]").addEventListener("click", function () {
      var l = vues.filter(function (v) { return v.version === version && (m.vues || []).indexOf(v.id) >= 0; });
      memoire({ report: Date.now(), reportVersion: version });
      changer(l, +m.de).then(function () { el.remove(); }, function () { memoire(m); el.querySelector("p").textContent = "Grist a refusé le retour à la version " + m.de + ". Vous pouvez le faire à la main : dans le panneau de droite de Grist, remplacez v" + version + " par v" + m.de + " dans l'adresse du widget."; });
    });
    placer(el);
  }

  /* ---------- Démarrage ---------- */

  function dansEditeur() {
    try { if (global.self === global.top || !global.grist || !global.grist.docApi || !global.ErgoLab) { return false; } } catch (e) { return false; }
    if (/[?&](demo|public|integre)\b/.test(global.location.search) || (global.GristPublic && global.GristPublic.actif)) { return false; }
    return !!doc.querySelector(".cl-barre") && !doc.documentElement.classList.contains("cl-mode-page");
  }
  function demarrer() {
    if (!dansEditeur()) { return; }
    var api = global.grist.docApi;
    // Un document a toujours au moins une règle ; Grist renvoie une liste vide aux personnes qui ne sont pas propriétaires.
    Promise.all([annonce(depot), api.fetchTable("_grist_ACLRules"), typeof api.getDocName === "function" ? api.getDocName() : ""]).then(function (x) {
      if (!(x[1].id || []).length) { return null; }
      idDoc = String(x[2] || "");
      var a = x[0], cible = proposee(a), m = memoire(), faite = recent(m.fait, JOURS_RETOUR) && m.vers === version && m.de < version;
      var aProposer = cible > version && !(m.reportVersion === cible && recent(m.report, JOURS_REPORT));
      if (!faite && !aProposer) { return null; }
      return vuesDuDocument().then(function (vues) {
        if (faite && vues.some(function (v) { return v.depot === depot && v.version === version && (m.vues || []).indexOf(v.id) >= 0; })) { confirmation(m, vues); }
        if (!aProposer) { return null; }
        var depots = vues.map(function (v) { return v.depot; }).filter(function (d, i, l) { return l.indexOf(d) === i; });
        return Promise.all(depots.map(function (d) { return d === depot ? a : annonce(d); })).then(function (l) {
          vues.forEach(function (v) { v.prete = v.version < cible && proposee(l[depots.indexOf(v.depot)]) >= cible; });
          if (vues.some(function (v) { return v.prete && v.depot === depot; }) && dansEditeur()) { bandeau(a, vues); }
        });
      });
    }).catch(function () { /* sans accès complet au document, rien n'est proposé */ });
  }
  function bientot() { setTimeout(demarrer, 2000); }
  if (doc.readyState === "complete") { bientot(); } else { global.addEventListener("load", bientot); }
})(window);
