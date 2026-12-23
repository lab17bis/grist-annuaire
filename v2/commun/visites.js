/*
 * Compteur de visites commun aux widgets Grist du Lab 17 bis.
 * Fichier partagé : la même copie dans chaque dépôt (commun/visites.js), à modifier ici puis à recopier.
 *
 * Principe : chaque affichage d'une page (page publique ou vue Grist) ajoute une ligne à la table « Visites »
 * du document : moment (posé par Grist), outil, page, contexte (« Public » ou « Grist »). Rien qui identifie
 * une personne : ni adresse IP, ni cookie, ni identifiant, rien n'est gardé dans le navigateur.
 * La ligne passe par le formulaire Grist publié de la table Visites (droit d'ajout seul, comme un questionnaire) :
 * une personne connectée n'a donc rien dans son historique d'annulation, et une personne en lecture seule est comptée.
 * Les réglages (lien du formulaire publié, comptage dans Grist) sont dans la description de la colonne
 * Visites.Config_visites, lisible par tous les widgets du document.
 *
 * Ce qui n'est pas compté : les robots déclarés (agent du navigateur), les navigateurs pilotés par un programme
 * (navigator.webdriver), les pages jamais affichées à l'écran (onglet en arrière-plan, préchargement), et les pages
 * restées moins de 3 secondes à l'écran sans aucune action. Une page compte une seule fois par chargement.
 *
 * VisitesLab.demarrer(options)   compte l'affichage courant, une seule fois. Appelé automatiquement au chargement ;
 *                                un outil peut l'appeler lui-même pour préciser la page ou le lien.
 *   options.outil   : nom de l'outil (par défaut, déduit de l'adresse : « grist-reunion »…)
 *   options.page    : nom de la page (par défaut, le titre du document et la table affichée)
 *   options.lien    : lien du formulaire publié des visites (pages sans accès au document, comme un questionnaire public)
 *   options.base    : adresse de l'API REST du document (pages publiques qui lisent le document)
 * Comptage automatique coupé par l'attribut data-auto="false" de la balise script, ou par VisitesLab.automatique(false).
 * VisitesLab.evenement(options) compte une action précise sur un élément (détail par élément, facultatif) : consultation
 *                                d'une fiche, téléchargement, clic sur un lien. Ligne de la table Visites avec les colonnes Action et Element.
 *   options.action  : « Consultation », « Téléchargement », « Lien », « Utile », « Donne une idée » ou « Pas utile »
 *   options.element : nom de l'élément (titre de la ressource, de la proposition…), 200 signes au plus
 *   options.outil, options.page, options.lien, options.base : comme pour demarrer()
 *   Rien n'est compté tant que le détail n'est pas prêt dans le document (colonnes ajoutées par l'onglet Statistiques) et activé
 *   pour l'outil : l'appel est alors sans effet, jamais une erreur. Une consultation compte une seule fois par chargement.
 * VisitesLab.suiviActif(options)  -> Promise<booléen> : le détail par élément est-il compté ici ? (pour ne pas poser une question sans réponse gardée)
 * VisitesLab.monterStatistiques(zone, { outil, page, detail }) : onglet « Statistiques » de l'éditeur (dans Grist).
 *   detail: true quand l'outil compte des éléments (evenement) : l'onglet propose alors le suivi détaillé et le classement par élément.
 * VisitesLab.lireReglages()      -> Promise<{ lien, base, section, grist } | null>
 */
(function (global) {
  "use strict";

  var TABLE = "Visites";
  var COL_CONFIG = "Config_visites";
  // Les trois dernières sont les réponses à « Cette fiche vous a-t-elle été utile ? » (catalogue).
  var ACTIONS = ["Consultation", "Téléchargement", "Lien", "Utile", "Donne une idée", "Pas utile"];
  // Outils pour lesquels le détail par élément est actif par défaut ; réglable pour chaque outil dans l'onglet Statistiques.
  var DETAIL_DEFAUT = ["grist-catalogue", "grist-consultation", "grist-portail"];
  var ROBOTS = /bot|crawl|spider|slurp|scrap|headless|lighthouse|pagespeed|pingdom|uptime|monitor|preview|facebookexternalhit|embedly|whatsapp|telegram|discord|skype|curl|wget|python|java\/|httpclient|okhttp|go-http|phantom|selenium|puppeteer|playwright/i;
  var compte = false, demande = null;
  // <script src="commun/visites.js" data-auto="false"> : pas de comptage automatique (éditeurs séparés, pages qui comptent elles-mêmes).
  var autoCoupe = !!(global.document.currentScript && global.document.currentScript.getAttribute("data-auto") === "false");

  function esc(s) {
    return String(s === null || s === undefined ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function json(t, defaut) { try { var v = JSON.parse(t); return v && typeof v === "object" ? v : defaut; } catch (e) { return defaut; } }
  function dansGrist() {
    try { return global.parent !== global && global.grist && global.grist.docApi && typeof global.grist.docApi.fetchTable === "function" && !(global.GristPublic && global.GristPublic.actif); } catch (e) { return false; }
  }
  function publicActif() { return !!(global.GristPublic && global.GristPublic.actif); }

  // Lien de formulaire Grist publié : https://hote/o/organisation/forms/CLE/IDSECTION
  function analyserLien(lien) {
    try {
      var u = new URL(String(lien).trim());
      if (u.protocol !== "https:" && !(u.protocol === "http:" && /^(localhost|127\.0\.0\.1)$/.test(u.hostname))) { return null; }
      var m = u.pathname.match(/^(?:\/o\/([^/]+))?\/forms\/([^/]+)\/(\d+)/);
      if (!m) { return null; }
      return { lien: u.href, cle: m[2], section: Number(m[3]), base: u.origin + (m[1] ? "/o/" + m[1] : "") + "/api/s/" + m[2] };
    } catch (e) { return null; }
  }
  // Adresse de l'API REST d'un document à partir de son lien (pages publiques qui ne chargent pas grist-public.js).
  function baseDoc(lien) {
    try {
      var u = new URL(String(lien).trim());
      var seg = u.pathname.split("/").filter(Boolean), org = "";
      if (seg[0] === "o") { org = seg[1]; seg = seg.slice(2); }
      var doc = seg[0] === "doc" ? seg[1] : (seg[0] === "api" && seg[1] === "docs" ? seg[2] : seg[0]);
      if (!doc || doc === "api" || doc === "forms") { return null; }
      return u.origin + (org ? "/o/" + org : "") + "/api/docs/" + doc;
    } catch (e) { return null; }
  }

  function outilParDefaut() {
    var seg = global.location.pathname.split("/").filter(Boolean);
    var r = seg.filter(function (s) { return /^grist-|^questionnaires?$/.test(s); })[0] || seg[0] || "widget";
    return r === "questionnaires" ? "grist-questionnaire" : r;
  }

  // Réglages du compteur : dans Grist par les métadonnées, en page publique par l'API REST du document.
  function lireReglages(opts) {
    opts = opts || {};
    if (opts.lien) { var a = analyserLien(opts.lien); return Promise.resolve(a ? Object.assign(a, { grist: true }) : null); }
    if (dansGrist()) {
      var G = global.grist.docApi;
      return Promise.all([G.fetchTable("_grist_Tables"), G.fetchTable("_grist_Tables_column")]).then(function (r) {
        var i = r[0].tableId.indexOf(TABLE);
        if (i < 0) { return null; }
        var ref = r[0].id[i];
        for (var k = 0; k < r[1].id.length; k++) {
          if (r[1].parentId[k] === ref && r[1].colId[k] === COL_CONFIG) { return reglagesDe(r[1].description[k]); }
        }
        return null;
      }).catch(function () { return null; });
    }
    var P = new URLSearchParams(global.location.search);
    var base = opts.base || (publicActif() && global.GristPublic.base) || baseDoc(P.get("doc") || P.get("grist") || "");
    if (!base) { return Promise.resolve(null); }
    return fetch(base + "/tables/" + TABLE + "/columns").then(function (r) { return r.ok ? r.json() : null; }).then(function (r) {
      var c = r && r.columns.filter(function (x) { return x.id === COL_CONFIG; })[0];
      return c ? reglagesDe(c.fields.description) : null;
    }).catch(function () { return null; });
  }
  function reglagesDe(description) {
    var c = json(description, {});
    var a = c.lien && analyserLien(c.lien);
    return a ? Object.assign(a, { grist: c.grist !== false, detailPret: c.detailPret === true, detail: c.detail && typeof c.detail === "object" ? c.detail : {} }) : null;
  }
  function detailActif(r, outil) {
    if (!r || !r.detailPret) { return false; }
    return r.detail && r.detail[outil] !== undefined ? !!r.detail[outil] : DETAIL_DEFAUT.indexOf(outil) >= 0;
  }

  function estRobot() {
    var n = global.navigator || {};
    if (n.webdriver) { return true; }
    if (ROBOTS.test(n.userAgent || "")) { return true; }
    if (!n.languages || !n.languages.length) { return true; }
    return false;
  }

  // Attend que la page soit réellement vue : 3 secondes à l'écran, ou une action de la personne.
  function quandVue(fn) {
    var doc = global.document, fait = false, cumul = 0, debut = null, minuteur = null;
    var evts = ["pointerdown", "keydown", "wheel", "touchstart"]; // pas « scroll » : le navigateur le déclenche seul en rétablissant la position au rechargement
    function finir() {
      if (fait) { return; }
      fait = true;
      if (minuteur) { clearTimeout(minuteur); }
      evts.forEach(function (e) { global.removeEventListener(e, action, true); });
      doc.removeEventListener("visibilitychange", vis);
      fn();
    }
    function action() { if (doc.visibilityState === "visible") { finir(); } }
    function armer() {
      debut = Date.now();
      minuteur = setTimeout(finir, Math.max(0, 3000 - cumul));
    }
    function vis() {
      if (doc.visibilityState === "visible") { if (debut === null) { armer(); } }
      else if (debut !== null) { cumul += Date.now() - debut; debut = null; clearTimeout(minuteur); minuteur = null; }
    }
    evts.forEach(function (e) { global.addEventListener(e, action, true); });
    doc.addEventListener("visibilitychange", vis);
    vis();
  }

  function nomPage(opts) {
    if (opts.page) { return String(opts.page).slice(0, 200); }
    var t = (global.ErgoLab ? global.ErgoLab.titreService() : global.document.title || "").trim();
    var table = publicActif() ? global.GristPublic.table : "";
    return Promise.resolve(table ? table : (dansGrist() && global.grist.selectedTable && global.grist.selectedTable.getTableId ? global.grist.selectedTable.getTableId().catch(function () { return ""; }) : ""))
      .then(function (tb) { return (t + (tb && t.indexOf(tb) < 0 ? " · " + tb : "")).slice(0, 200) || "Page"; });
  }

  function demarrer(opts) {
    opts = opts || {};
    if (compte || demande) { return demande || Promise.resolve(false); }
    if (estRobot()) { return Promise.resolve(false); }
    var contexte = dansGrist() ? "Grist" : "Public";
    demande = new Promise(function (ok) {
      quandVue(function () {
        lireReglages(opts).then(function (r) {
          if (!r || (contexte === "Grist" && !r.grist)) { ok(false); return; }
          return Promise.resolve(nomPage(opts)).then(function (page) {
            compte = true;
            return fetch(r.base + "/tables/" + TABLE + "/records", {
              method: "POST", keepalive: true,
              headers: { "Content-Type": "application/json", "X-Requested-With": "XMLHttpRequest" },
              body: JSON.stringify({ records: [{ fields: { Outil: opts.outil || outilParDefaut(), Page: page, Contexte: contexte } }] })
            }).then(function (rep) { ok(rep.ok); });
          });
        }).catch(function () { ok(false); });
      });
    });
    return demande;
  }


  // Détail par élément : une ligne de plus dans la table Visites, avec Action et Element.
  var memoReglages = null, dejaVus = {};
  function evenement(opts) {
    opts = opts || {};
    var action = ACTIONS.indexOf(opts.action) >= 0 ? opts.action : "";
    var element = String(opts.element === null || opts.element === undefined ? "" : opts.element).trim().slice(0, 200);
    if (!action || !element || estRobot()) { return Promise.resolve(false); }
    var outil = opts.outil || outilParDefaut();
    if (action === "Consultation") {
      if (global.document.visibilityState !== "visible") { return Promise.resolve(false); }
      var cle = outil + "|" + element;
      if (dejaVus[cle]) { return Promise.resolve(false); }
      dejaVus[cle] = true;
    }
    var contexte = dansGrist() ? "Grist" : "Public";
    if (!memoReglages) { memoReglages = lireReglages(opts); }
    return memoReglages.then(function (r) {
      if (!r || !detailActif(r, outil) || (contexte === "Grist" && !r.grist)) { return false; }
      return Promise.resolve(nomPage(opts)).then(function (page) {
        return fetch(r.base + "/tables/" + TABLE + "/records", {
          method: "POST", keepalive: true,
          headers: { "Content-Type": "application/json", "X-Requested-With": "XMLHttpRequest" },
          body: JSON.stringify({ records: [{ fields: { Outil: outil, Page: page, Contexte: contexte, Action: action, Element: element } }] })
        }).then(function (rep) { return rep.ok; });
      });
    }).catch(function () { return false; });
  }

  function suiviActif(opts) {
    opts = opts || {};
    if (!memoReglages) { memoReglages = lireReglages(opts); }
    return memoReglages.then(function (r) { return !!r && detailActif(r, opts.outil || outilParDefaut()) && (!dansGrist() || !!r.grist); }).catch(function () { return false; });
  }

  // Démarrage automatique : une fois la page chargée, sauf si l'outil s'en charge (VisitesLab.automatique(false)).
  function auto() {
    setTimeout(function () { if (!autoCoupe && !demande) { demarrer({}); } }, 50);
  }
  if (global.document.readyState === "loading") { global.document.addEventListener("DOMContentLoaded", auto); } else { auto(); }

  /* ---------------- Onglet « Statistiques » (éditeur, dans Grist) ---------------- */

  var JOUR = 86400000;
  var compteurUi = 0;
  var STYLE = ".vl-stats{max-width:62rem}.vl-chiffres{display:grid;grid-template-columns:repeat(auto-fit,minmax(9.5rem,1fr));gap:1rem;margin:0 0 1.5rem}.vl-chiffre{border-left:4px solid var(--border-action-high-blue-france,#000091);padding:.25rem 0 .25rem 1rem;font-size:.875rem;line-height:1.25rem}" +
    ".vl-chiffre b{display:block;font-size:1.5rem;line-height:2rem}.vl-barres{display:flex;align-items:flex-end;gap:2px;height:10rem;border-bottom:1px solid var(--border-default-grey,#ccc);margin:.5rem 0 .25rem}" +
    ".vl-barre{flex:1 1 0;min-width:2px;background:var(--background-action-high-blue-france,#000091);position:relative}.vl-barre[data-v='0']{background:transparent}" +
    ".vl-axe{display:flex;justify-content:space-between;font-size:.75rem;color:var(--text-mention-grey,#666);margin-bottom:1.5rem}.vl-filtres{display:flex;flex-wrap:wrap;gap:1rem;align-items:flex-end}" +
    ".vl-filtres .fr-select-group{flex:1 1 12rem;margin-bottom:1rem}";

  function lignes(t) {
    return (t.id || []).map(function (_, i) { var o = { id: t.id[i] }; Object.keys(t).forEach(function (k) { if (k !== "id") { o[k] = t[k][i]; } }); return o; });
  }
  function jourCle(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  function moisCle(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"); }
  var MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
  function fmtJour(d) { return d.getDate() + " " + MOIS[d.getMonth()]; }
  function moyenne(v) { return v > 0 && v < 0.1 ? "< 0,1" : (Math.round(v * 10) / 10).toString().replace(".", ","); }
  function nb(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " "); }

  // Série par jour (ou par mois sur 12 mois) : [{ cle, libelle, v }]
  function serie(visites, periode) {
    var auj = new Date(); auj.setHours(0, 0, 0, 0);
    var out = [], idx = {};
    if (periode === "12m") {
      for (var m = 11; m >= 0; m--) { var dm = new Date(auj.getFullYear(), auj.getMonth() - m, 1); var cm = moisCle(dm); idx[cm] = out.length; out.push({ cle: cm, libelle: MOIS[dm.getMonth()] + " " + dm.getFullYear(), v: 0 }); }
      visites.forEach(function (v) { var c = moisCle(v.d); if (idx[c] !== undefined) { out[idx[c]].v++; } });
    } else {
      var n = periode === "7j" ? 7 : 30;
      for (var j = n - 1; j >= 0; j--) { var d = new Date(auj.getTime() - j * JOUR); var c = jourCle(d); idx[c] = out.length; out.push({ cle: c, libelle: fmtJour(d), v: 0 }); }
      visites.forEach(function (v) { var c = jourCle(v.d); if (idx[c] !== undefined) { out[idx[c]].v++; } });
    }
    return out;
  }
  function debutPeriode(periode) {
    var auj = new Date(); auj.setHours(0, 0, 0, 0);
    if (periode === "12m") { return new Date(auj.getFullYear(), auj.getMonth() - 11, 1); }
    return new Date(auj.getTime() - ((periode === "7j" ? 7 : 30) - 1) * JOUR);
  }

  function barres(points, titre, id) {
    var max = Math.max.apply(null, points.map(function (p) { return p.v; }).concat([1]));
    return "<h3 class=\"fr-h6 fr-mb-1v\" id=\"" + id + "\">" + esc(titre) + "</h3>" +
      "<div class=\"vl-barres\" role=\"img\" aria-labelledby=\"" + id + "\" aria-describedby=\"" + id + "-t\">" +
      points.map(function (p) { return "<span class=\"vl-barre\" data-v=\"" + p.v + "\" style=\"height:" + (p.v ? Math.max(2, Math.round(p.v / max * 100)) : 0) + "%\" title=\"" + esc(p.libelle + " : " + p.v + " visite" + (p.v > 1 ? "s" : "")) + "\"></span>"; }).join("") +
      "</div><div class=\"vl-axe\" aria-hidden=\"true\"><span>" + esc(points[0].libelle) + "</span><span>" + esc(points[points.length - 1].libelle) + "</span></div>" +
      "<details class=\"fr-mb-3w\" id=\"" + id + "-t\"><summary class=\"fr-text--sm\">Voir les chiffres</summary><div class=\"fr-table fr-table--sm fr-mb-0\"><table><thead><tr><th scope=\"col\">" + (points.length === 24 ? "Heure" : "Période") + "</th><th scope=\"col\">Visites</th></tr></thead><tbody>" +
      points.map(function (p) { return "<tr><td>" + esc(p.libelle) + "</td><td>" + p.v + "</td></tr>"; }).join("") + "</tbody></table></div></details>";
  }

  function monterStatistiques(zone, opts) {
    opts = opts || {};
    var id = "vl" + (++compteurUi);
    var outil = opts.outil || outilParDefaut();
    var compteDesElements = opts.detail === true;
    if (!document.getElementById("vl-style")) { var st = document.createElement("style"); st.id = "vl-style"; st.textContent = STYLE; document.head.appendChild(st); }
    var etat = { periode: "30j", page: "outil", contexte: "" };
    zone.innerHTML = "<div class=\"cl-panneau vl-stats\" id=\"" + id + "\"><p class=\"fr-text--sm\">Chargement des statistiques…</p></div>";
    var racine = document.getElementById(id);
    if (!dansGrist()) { racine.innerHTML = "<p class=\"fr-text--sm\">Les statistiques se consultent dans Grist.</p>"; return; }
    var G = global.grist.docApi;

    function message(type, texte) {
      return "<div class=\"fr-alert fr-alert--" + type + " fr-alert--sm fr-mb-2w\"><p>" + texte + "</p></div>";
    }

    function meta() {
      return Promise.all([G.fetchTable("_grist_Tables"), G.fetchTable("_grist_Tables_column"), G.fetchTable("_grist_Views"), G.fetchTable("_grist_Views_section")]).then(function (r) {
        var tables = lignes(r[0]), cols = lignes(r[1]), vues = lignes(r[2]), sections = lignes(r[3]);
        var t = tables.filter(function (x) { return x.tableId === TABLE; })[0];
        var c = t && cols.filter(function (x) { return x.parentId === t.id && x.colId === COL_CONFIG; })[0];
        var form = t && sections.filter(function (s) { return s.tableRef === t.id && s.parentKey === "form"; })[0];
        var vue = form && vues.filter(function (v) { return v.id === form.parentId; })[0];
        return { table: t, colonne: c, config: c ? json(c.description, {}) : {}, form: form, vue: vue };
      });
    }

    function dessiner() {
      meta().then(function (m) {
        if (!m.table) { return etapeCreer(); }
        if (!m.config.lien || !analyserLien(m.config.lien)) { return etapeLien(m); }
        return etapeStats(m);
      }).catch(function (e) { racine.innerHTML = message("error", "Lecture impossible : " + esc(e.message || e)); });
    }

    // 1. Création de la table et de son formulaire publié.
    function etapeCreer() {
      racine.innerHTML =
        "<h2 class=\"fr-h5\">Statistiques de visite</h2>" +
        "<p>Le compteur enregistre chaque affichage des pages de ce document, en page publique comme dans Grist : le jour, l'heure, l'outil et la page. " +
        "Il n'enregistre rien qui identifie une personne : ni adresse, ni cookie, ni identifiant.</p>" +
        "<p class=\"fr-text--sm\">Il crée une table <code>Visites</code> et une page « Formulaire des visites », publiée pour que chaque page puisse ajouter sa ligne " +
        "(un droit d'ajout seul : personne ne peut lire les visites par ce lien). Tous les widgets du document partagent ce compteur.</p>" +
        "<button type=\"button\" class=\"fr-btn\" id=\"" + id + "-creer\">Créer le compteur de visites</button><div id=\"" + id + "-res\" class=\"fr-mt-2w\" role=\"status\"></div>";
      document.getElementById(id + "-creer").addEventListener("click", function (ev) {
        ev.currentTarget.disabled = true;
        creer().then(dessiner, function (e) {
          document.getElementById(id + "-res").innerHTML = message("error", "Création impossible : " + esc(e.message || e) + ". Il faut être propriétaire du document.");
        });
      });
    }

    async function creer() {
      var r = await G.applyUserActions([["AddRawTable", TABLE]]);
      var tableRef = r.retValues[0].id;
      // Colonnes créées par AddRawTable (A, B, C) : renommées et typées.
      var cols = lignes(await G.fetchTable("_grist_Tables_column")).filter(function (c) { return c.parentId === tableRef && c.colId !== "manualSort"; });
      var actions = cols.map(function (c) { return ["RemoveColumn", TABLE, c.colId]; });
      actions.push(["AddColumn", TABLE, "Moment", { type: "DateTime:" + (Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Paris"), isFormula: false, formula: "NOW()", recalcWhen: 0, label: "Moment",
        widgetOptions: JSON.stringify({ dateFormat: "YYYY-MM-DD", timeFormat: "HH:mm" }), description: "Posé par Grist à l'arrivée de la ligne." }]);
      actions.push(["AddColumn", TABLE, "Outil", { type: "Text", label: "Outil" }]);
      actions.push(["AddColumn", TABLE, "Page", { type: "Text", label: "Page" }]);
      actions.push(["AddColumn", TABLE, "Contexte", { type: "Choice", label: "Contexte", widgetOptions: JSON.stringify({ choices: ["Public", "Grist"] }) }]);
      actions.push(["AddColumn", TABLE, "Action", { type: "Choice", label: "Action", widgetOptions: JSON.stringify({ choices: ACTIONS }), description: "Vide pour l'affichage d'une page ; sinon l'action comptée sur un élément (détail facultatif)." }]);
      actions.push(["AddColumn", TABLE, "Element", { type: "Text", label: "Element", description: "Élément concerné par l'action (titre de la ressource, de la proposition…)." }]);
      await G.applyUserActions(actions);
      // Formulaire publié sur sa propre page : seules les colonnes Outil, Page et Contexte en font partie.
      var v = (await G.applyUserActions([["CreateViewSection", tableRef, 0, "form", null, null]])).retValues[0];
      await G.applyUserActions([
        ["UpdateRecord", "_grist_Views", v.viewRef, { name: "Formulaire des visites" }],
        ["UpdateRecord", "_grist_Views_section", v.sectionRef, { title: "Compteur de visites" }]
      ]);
      var champs = lignes(await G.fetchTable("_grist_Views_section_field")).filter(function (f) { return f.parentId === v.sectionRef; });
      var colsT = lignes(await G.fetchTable("_grist_Tables_column")).filter(function (c) { return c.parentId === tableRef; });
      var moment = colsT.filter(function (c) { return c.colId === "Moment"; })[0];
      var retirer = champs.filter(function (f) { return moment && f.colRef === moment.id; }).map(function (f) { return ["RemoveRecord", "_grist_Views_section_field", f.id]; });
      if (retirer.length) { await G.applyUserActions(retirer); }
      // Titre et texte du formulaire (sinon « Titre du formulaire ») : un formulaire technique, à ne pas remplir.
      var restants = champs.filter(function (f) { return !(moment && f.colRef === moment.id); });
      await G.applyUserActions([["UpdateRecord", "_grist_Views_section", v.sectionRef, { layoutSpec: JSON.stringify(misePageFormulaire(restants.map(function (f) { return f.id; }))) }]]);
      // Publication du formulaire (comme le bouton « Publier » de Grist).
      var pages = lignes(await G.fetchTable("_grist_Pages")).filter(function (p) { return p.viewRef === v.viewRef; });
      try {
        var lienId = (global.crypto && global.crypto.randomUUID) ? global.crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2);
        var s = (await G.applyUserActions([["AddRecord", "_grist_Shares", null, { linkId: lienId, options: JSON.stringify({ publish: true }) }]])).retValues[0];
        await G.applyUserActions([
          ["UpdateRecord", "_grist_Pages", pages[0].id, { shareRef: s }],
          ["UpdateRecord", "_grist_Views_section", v.sectionRef, { shareOptions: JSON.stringify({ form: true, publish: true }) }]
        ]);
      } catch (e) { /* publication à faire dans Grist (bouton « Publier » de la page) */ }
      // Colonne des réglages, ajoutée après le formulaire : elle n'en fait pas partie.
      await G.applyUserActions([["AddColumn", TABLE, COL_CONFIG, { type: "Text", label: COL_CONFIG, description: JSON.stringify({ grist: true, detailPret: true }) }]]);
    }

    // Documents créés avant le détail : ajoute les colonnes Action et Element à la table et au formulaire publié, sans rien changer d'autre.
    async function ajouterDetail(m) {
      var G2 = G;
      var colsT = lignes(await G2.fetchTable("_grist_Tables_column")).filter(function (c) { return c.parentId === m.table.id; });
      var ajout = [];
      if (!colsT.some(function (c) { return c.colId === "Action"; })) { ajout.push(["AddColumn", TABLE, "Action", { type: "Choice", label: "Action", widgetOptions: JSON.stringify({ choices: ACTIONS }), description: "Vide pour l'affichage d'une page ; sinon l'action comptée sur un élément (détail facultatif)." }]); }
      if (!colsT.some(function (c) { return c.colId === "Element"; })) { ajout.push(["AddColumn", TABLE, "Element", { type: "Text", label: "Element", description: "Élément concerné par l'action (titre de la ressource, de la proposition…)." }]); }
      if (ajout.length) { await G2.applyUserActions(ajout); }
      if (m.form) {
        colsT = lignes(await G2.fetchTable("_grist_Tables_column")).filter(function (c) { return c.parentId === m.table.id; });
        var champs = lignes(await G2.fetchTable("_grist_Views_section_field")).filter(function (f) { return f.parentId === m.form.id; });
        var cree = [];
        ["Action", "Element"].forEach(function (nom) {
          var c = colsT.filter(function (x) { return x.colId === nom; })[0];
          if (c && !champs.some(function (f) { return f.colRef === c.id; })) { cree.push(["AddRecord", "_grist_Views_section_field", null, { parentId: m.form.id, colRef: c.id, parentPos: 100 + cree.length }]); }
        });
        if (cree.length) { await G2.applyUserActions(cree); }
        champs = lignes(await G2.fetchTable("_grist_Views_section_field")).filter(function (f) { return f.parentId === m.form.id; });
        var voulus = ["Outil", "Page", "Contexte", "Action", "Element"];
        var ids = [];
        voulus.forEach(function (nom) {
          var c = colsT.filter(function (x) { return x.colId === nom; })[0];
          var f = c && champs.filter(function (x) { return x.colRef === c.id; })[0];
          if (f) { ids.push(f.id); }
        });
        await G2.applyUserActions([["UpdateRecord", "_grist_Views_section", m.form.id, { layoutSpec: JSON.stringify(misePageFormulaire(ids)) }]]);
      }
      var cfg = Object.assign({}, m.config, { detailPret: true, detail: Object.assign({}, m.config.detail, (function () { var o = {}; o[outil] = true; return o; })()) });
      await G2.applyUserActions([["ModifyColumn", TABLE, COL_CONFIG, { description: JSON.stringify(cfg) }]]);
    }

    function uid() { return "v" + Math.random().toString(36).slice(2, 12); }
    function misePageFormulaire(champsIds) {
      return { id: uid(), type: "Layout", children: [
        { id: uid(), type: "Paragraph", text: "# **Compteur de visites**", alignment: "center" },
        { id: uid(), type: "Paragraph", text: "Formulaire technique : les pages de ce document y ajoutent une ligne à chaque affichage. Ne le remplissez pas.", alignment: "center" },
        { id: uid(), type: "Section", children: [{ id: uid(), type: "Paragraph", text: "## **Visite**" }].concat(champsIds.map(function (i) { return { id: uid(), type: "Field", leaf: i }; })) },
        { id: uid(), type: "Submit" }] };
    }

    // 2. Lien du formulaire publié (Grist ne le donne qu'à l'écran : il faut le copier).
    function etapeLien(m) {
      var page = m.vue ? m.vue.name : "Formulaire des visites";
      racine.innerHTML =
        "<h2 class=\"fr-h5\">Statistiques de visite : dernière étape</h2>" +
        "<ol class=\"fr-mb-2w\"><li>Dans Grist, ouvrez la page « " + esc(page) + " ».</li>" +
        "<li>Si un bouton « Publier » s'affiche, cliquez dessus.</li>" +
        "<li>Cliquez sur « Copier le lien » (ou « Partager » puis « Copier le lien ») et collez ce lien ci-dessous.</li></ol>" +
        "<div class=\"fr-input-group\"><label class=\"fr-label\" for=\"" + id + "-lien\">Lien du formulaire des visites<span class=\"fr-hint-text\">Exemple : https://grist.numerique.gouv.fr/o/organisation/forms/…/12</span></label>" +
        "<input class=\"fr-input\" id=\"" + id + "-lien\" value=\"" + esc(m.config.lien || "") + "\"></div>" +
        "<button type=\"button\" class=\"fr-btn\" id=\"" + id + "-ok\">Vérifier et activer</button><div id=\"" + id + "-res\" class=\"fr-mt-2w\" role=\"status\"></div>";
      document.getElementById(id + "-ok").addEventListener("click", function () { verifier(m, document.getElementById(id + "-lien").value.trim()); });
    }

    async function verifier(m, lien) {
      var res = document.getElementById(id + "-res");
      var a = analyserLien(lien);
      if (!a) { res.innerHTML = message("error", "Ce lien n'est pas un lien de formulaire Grist publié (il doit contenir « /forms/ »)."); return; }
      if (m.form && a.section !== m.form.id) { res.innerHTML = message("error", "Ce lien mène à un autre formulaire que celui de la table Visites (page « " + esc(m.vue ? m.vue.name : "") + " »)."); return; }
      try {
        var rep = await fetch(a.base + "/forms/" + a.section);
        if (!rep.ok) { res.innerHTML = message("error", "Le formulaire n'est pas lisible publiquement (erreur " + rep.status + "). Vérifiez qu'il est publié."); return; }
        var f = await rep.json();
        var ids = Object.keys(f.formFieldsById || {}).map(function (k) { return f.formFieldsById[k].colId; });
        if (["Outil", "Page", "Contexte"].some(function (c) { return ids.indexOf(c) < 0; })) { res.innerHTML = message("error", "Le formulaire publié doit contenir les champs Outil, Page et Contexte."); return; }
        var cfg = Object.assign({ grist: true }, m.config, { lien: a.lien });
        await G.applyUserActions([["ModifyColumn", TABLE, COL_CONFIG, { description: JSON.stringify(cfg) }]]);
        dessiner();
      } catch (e) { res.innerHTML = message("error", "Vérification impossible : " + esc(e.message || e)); }
    }

    function enregistrerDetail(m, oui) {
      var d = Object.assign({}, m.config.detail); d[outil] = oui;
      var cfg = Object.assign({}, m.config, { detail: d });
      G.applyUserActions([["ModifyColumn", TABLE, COL_CONFIG, { description: JSON.stringify(cfg) }]]).then(function () { m.config = cfg; dessiner(); },
        function (er) { document.getElementById(id + "-res").innerHTML = message("error", "Réglage non enregistré : " + esc(er.message || er)); });
    }
    // Tableau « par élément » : une ligne par ressource, proposition ou page, avec ses consultations, téléchargements et clics.
    function blocDetail(m, actif, parElement) {
      if (!compteDesElements || !m.config.detailPret || !actif) { return ""; }
      var cles = Object.keys(parElement).sort(function (a, b) { var x = parElement[a], y = parElement[b]; return (y.c + y.t + y.l) - (x.c + x.t + x.l) || (y.c - x.c) || a.localeCompare(b); });
      // Réponses « utile ? » : trois colonnes de plus, seulement quand il y en a.
      var avis = cles.some(function (k) { var e = parElement[k]; return e.u + e.i + e.n > 0; });
      return "<h3 class=\"fr-h6 fr-mt-3w\">Par élément</h3>" +
        (cles.length ? "<div class=\"fr-table fr-table--sm\"><table><thead><tr><th scope=\"col\">Élément</th><th scope=\"col\">Consultations</th><th scope=\"col\">Téléchargements</th><th scope=\"col\">Clics sur un lien</th>" + (avis ? "<th scope=\"col\">Utile</th><th scope=\"col\">Donne une idée</th><th scope=\"col\">Pas utile</th>" : "") + "</tr></thead><tbody>" +
          cles.map(function (k) { var e = parElement[k]; return "<tr><td>" + esc(k) + "</td><td>" + e.c + "</td><td>" + e.t + "</td><td>" + e.l + "</td>" + (avis ? "<td>" + e.u + "</td><td>" + e.i + "</td><td>" + e.n + "</td>" : "") + "</tr>"; }).join("") + "</tbody></table></div>" +
          "<p class=\"fr-text--sm\">Une consultation compte une fois par chargement de la page. Le téléchargement et le clic sur un lien comptent à chaque fois.</p>"
          : "<p class=\"fr-text--sm\">Aucune action comptée sur la période.</p>");
    }
    function blocReglageDetail(m, actif) {
      if (!compteDesElements) { return ""; }
      if (!m.config.detailPret) {
        return "<div class=\"fr-callout fr-mb-2w\"><p class=\"fr-callout__text\">Le détail par élément compte, en plus des pages, les consultations, les téléchargements et les clics sur un lien, sans rien d'identifiant. " +
          "Il ajoute deux colonnes (Action, Element) à la table Visites et au formulaire des visites. Aucune donnée existante n'est modifiée.</p>" +
          "<button type=\"button\" class=\"fr-btn fr-btn--secondary fr-btn--sm\" id=\"" + id + "-detail-ajout\">Activer le suivi détaillé</button></div>";
      }
      return "<div class=\"fr-checkbox-group fr-mb-2w\"><input type=\"checkbox\" id=\"" + id + "-detail\"" + (actif ? " checked" : "") + ">" +
        "<label class=\"fr-label\" for=\"" + id + "-detail\">Compter le détail par élément pour cet outil<span class=\"fr-hint-text\">Consultations, téléchargements et clics sur un lien, élément par élément. Décoché : seules les pages sont comptées.</span></label></div>";
    }

    // 3. Statistiques.
    async function etapeStats(m) {
      var t = lignes(await G.fetchTable(TABLE));
      var tout = t.filter(function (r) { return typeof r.Moment === "number" && r.Moment > 0; })
        .map(function (r) { return { id: r.id, d: new Date(r.Moment * 1000), outil: r.Outil || "", page: r.Page || "", contexte: r.Contexte || "", action: r.Action || "", element: r.Element || "" }; });
      var toutes = tout.filter(function (v) { return !v.action; });  // affichages de pages
      var evts = tout.filter(function (v) { return v.action; });     // détail par élément
      var ptDe = debutPeriode(etat.periode);
      var evChoisis = evts.filter(function (v) { return v.outil === outil && v.d >= ptDe && (!etat.contexte || v.contexte === etat.contexte); });
      var parElement = {};
      evChoisis.forEach(function (v) { var e = parElement[v.element] = parElement[v.element] || { c: 0, t: 0, l: 0, u: 0, i: 0, n: 0 }; e[{ "Téléchargement": "t", "Lien": "l", "Utile": "u", "Donne une idée": "i", "Pas utile": "n" }[v.action] || "c"]++; });
      var actif = detailActif({ detailPret: m.config.detailPret === true, detail: m.config.detail || {} }, outil);
      var pagesOutil = {};
      toutes.forEach(function (v) { if (v.outil === outil) { pagesOutil[v.page] = (pagesOutil[v.page] || 0) + 1; } });
      var toutesPages = {};
      toutes.forEach(function (v) { var k = v.outil + " › " + v.page; toutesPages[k] = (toutesPages[k] || 0) + 1; });
      var debut = debutPeriode(etat.periode);
      var choisies = toutes.filter(function (v) {
        if (v.d < debut) { return false; }
        if (etat.contexte && v.contexte !== etat.contexte) { return false; }
        if (etat.page === "outil") { return v.outil === outil; }
        if (etat.page === "tout") { return true; }
        return v.outil + " › " + v.page === etat.page;
      });
      var pts = serie(choisies, etat.periode);
      var heures = []; for (var h = 0; h < 24; h++) { heures.push({ libelle: h + " h", v: 0 }); }
      choisies.forEach(function (v) { heures[v.d.getHours()].v++; });
      var meilleur = pts.reduce(function (a, p) { return p.v > a.v ? p : a; }, { v: 0, libelle: "—" });
      var auj = jourCle(new Date());
      var aujourdhui = choisies.filter(function (v) { return jourCle(v.d) === auj; }).length;
      var parPage = {};
      choisies.forEach(function (v) { var k = v.outil + " › " + v.page; parPage[k] = parPage[k] || { n: 0, pub: 0, grist: 0 }; parPage[k].n++; if (v.contexte === "Grist") { parPage[k].grist++; } else { parPage[k].pub++; } });
      var unite = etat.periode === "12m" ? "par mois" : "par jour";
      var vieilles = tout.filter(function (v) { return v.d < new Date(Date.now() - 395 * JOUR); }).length;
      var opt = function (v, l, s) { return "<option value=\"" + esc(v) + "\"" + (s === v ? " selected" : "") + ">" + esc(l) + "</option>"; };

      racine.innerHTML =
        "<h2 class=\"fr-h5\">Statistiques de visite</h2>" +
        "<div class=\"vl-filtres\">" +
        "<div class=\"fr-select-group\"><label class=\"fr-label\" for=\"" + id + "-per\">Période</label><select class=\"fr-select\" id=\"" + id + "-per\">" +
        opt("7j", "7 derniers jours", etat.periode) + opt("30j", "30 derniers jours", etat.periode) + opt("12m", "12 derniers mois", etat.periode) + "</select></div>" +
        "<div class=\"fr-select-group\"><label class=\"fr-label\" for=\"" + id + "-page\">Pages</label><select class=\"fr-select\" id=\"" + id + "-page\">" +
        opt("outil", "Cet outil (" + outil + ")", etat.page) + opt("tout", "Toutes les pages du document", etat.page) +
        Object.keys(toutesPages).sort().map(function (k) { return opt(k, k, etat.page); }).join("") + "</select></div>" +
        "<div class=\"fr-select-group\"><label class=\"fr-label\" for=\"" + id + "-ctx\">Affichages</label><select class=\"fr-select\" id=\"" + id + "-ctx\">" +
        opt("", "Pages publiques et vues Grist", etat.contexte) + opt("Public", "Pages publiques seulement", etat.contexte) + opt("Grist", "Vues dans Grist seulement", etat.contexte) + "</select></div></div>" +
        "<div class=\"vl-chiffres\">" +
        "<p class=\"vl-chiffre fr-mb-0\"><b>" + nb(choisies.length) + "</b>visites sur la période</p>" +
        "<p class=\"vl-chiffre fr-mb-0\"><b>" + nb(aujourdhui) + "</b>aujourd'hui</p>" +
        "<p class=\"vl-chiffre fr-mb-0\"><b>" + moyenne(choisies.length / pts.length) + "</b>en moyenne " + unite + "</p>" +
        "<p class=\"vl-chiffre fr-mb-0\"><b>" + nb(meilleur.v) + "</b>au plus, " + esc(meilleur.v ? meilleur.libelle : "—") + "</p></div>" +
        barres(pts, "Visites " + unite, id + "-g1") +
        barres(heures, "Visites selon l'heure", id + "-g2") +
        "<h3 class=\"fr-h6\">Pages</h3>" +
        (Object.keys(parPage).length ? "<div class=\"fr-table fr-table--sm\"><table><thead><tr><th scope=\"col\">Outil › page</th><th scope=\"col\">Visites</th><th scope=\"col\">Publiques</th><th scope=\"col\">Dans Grist</th></tr></thead><tbody>" +
          Object.keys(parPage).sort(function (a, b) { return parPage[b].n - parPage[a].n; }).map(function (k) { return "<tr><td>" + esc(k) + "</td><td>" + parPage[k].n + "</td><td>" + parPage[k].pub + "</td><td>" + parPage[k].grist + "</td></tr>"; }).join("") +
          "</tbody></table></div>" : "<p class=\"fr-text--sm\">Aucune visite sur la période.</p>") +
        blocDetail(m, actif, parElement) +
        (outil === "grist-questionnaire" ? "<p class=\"fr-text--sm\">Questionnaire publié : enregistrez-le une fois après l'activation du compteur, pour que sa page publique compte ses visites.</p>" : "") +
        "<h3 class=\"fr-h6 fr-mt-3w\">Réglages du compteur</h3>" +
        "<div class=\"fr-checkbox-group fr-mb-2w\"><input type=\"checkbox\" id=\"" + id + "-grist\"" + (m.config.grist !== false ? " checked" : "") + ">" +
        "<label class=\"fr-label\" for=\"" + id + "-grist\">Compter aussi les vues dans Grist<span class=\"fr-hint-text\">Décoché : seules les pages publiques sont comptées.</span></label></div>" +
        blocReglageDetail(m, actif) +
        "<p class=\"fr-text--sm\">Ne sont pas comptés : les robots qui se déclarent, les navigateurs pilotés par un programme, les pages jamais affichées à l'écran et celles restées moins de 3 secondes sans aucune action. Le compteur sert d'indicateur : une personne qui revient trois fois compte trois fois.</p>" +
        "<ul class=\"fr-btns-group fr-btns-group--inline-sm\"><li><button type=\"button\" class=\"fr-btn fr-btn--secondary\" id=\"" + id + "-maj\">Actualiser</button></li>" +
        "<li><button type=\"button\" class=\"fr-btn fr-btn--tertiary\" id=\"" + id + "-purge\"" + (vieilles ? "" : " disabled") + ">Effacer les visites de plus de 13 mois (" + vieilles + ")</button></li>" +
        "<li><button type=\"button\" class=\"fr-btn fr-btn--tertiary\" id=\"" + id + "-lien\">Changer le lien du formulaire</button></li></ul>" +
        "<div id=\"" + id + "-res\" role=\"status\"></div>";

      document.getElementById(id + "-per").addEventListener("change", function (e) { etat.periode = e.target.value; etapeStats(m); });
      document.getElementById(id + "-page").addEventListener("change", function (e) { etat.page = e.target.value; etapeStats(m); });
      document.getElementById(id + "-ctx").addEventListener("change", function (e) { etat.contexte = e.target.value; etapeStats(m); });
      document.getElementById(id + "-maj").addEventListener("click", function () { dessiner(); });
      document.getElementById(id + "-lien").addEventListener("click", function () { etapeLien(m); });
      document.getElementById(id + "-grist").addEventListener("change", function (e) {
        var cfg = Object.assign({}, m.config, { grist: e.target.checked });
        G.applyUserActions([["ModifyColumn", TABLE, COL_CONFIG, { description: JSON.stringify(cfg) }]]).then(function () { m.config = cfg; },
          function (er) { document.getElementById(id + "-res").innerHTML = message("error", "Réglage non enregistré : " + esc(er.message || er)); });
      });
      var bd = document.getElementById(id + "-detail");
      if (bd) { bd.addEventListener("change", function (e) { enregistrerDetail(m, e.target.checked); }); }
      var ba = document.getElementById(id + "-detail-ajout");
      if (ba) { ba.addEventListener("click", function () {
        ba.disabled = true;
        ajouterDetail(m).then(dessiner, function (er) { ba.disabled = false; document.getElementById(id + "-res").innerHTML = message("error", "Ajout impossible : " + esc(er.message || er) + ". Il faut être propriétaire du document."); });
      }); }
      document.getElementById(id + "-purge").addEventListener("click", function () {
        var anciens = tout.filter(function (v) { return v.d < new Date(Date.now() - 395 * JOUR); }).map(function (v) { return v.id; });
        if (!anciens.length) { return; }
        G.applyUserActions([["BulkRemoveRecord", TABLE, anciens]]).then(dessiner, function (er) { document.getElementById(id + "-res").innerHTML = message("error", esc(er.message || er)); });
      });
    }

    dessiner();
    return { rafraichir: dessiner };
  }

  global.VisitesLab = {
    demarrer: demarrer,
    evenement: evenement,
    suiviActif: suiviActif,
    automatique: function (oui) { autoCoupe = !oui; },
    lireReglages: lireReglages,
    monterStatistiques: monterStatistiques,
    analyserLien: analyserLien,
    estRobot: estRobot,
    TABLE: TABLE, COL_CONFIG: COL_CONFIG, ACTIONS: ACTIONS, DETAIL_DEFAUT: DETAIL_DEFAUT, detailActif: detailActif
  };
})(window);
