/*
 * En-tête et pied de page DSFR configurables.
 * Module commun aux outils « questionnaire », « catalogue » et « suivi-projet ».
 *
 * PageDSFR.appliquer(page, options)
 *   page : réglages (voir PageDSFR.DEFAUT)
 *   options.entete : élément où placer l'en-tête (remplacé)
 *   options.pied : élément où placer le pied de page (remplacé)
 *   options.accueil : lien du titre du service (par défaut « # »)
 *   options.contexte : { titre } : remplace {titre} et {page} dans les liens des boutons
 *
 * page.pied.obligatoires : { mentions, donnees, cookies } : adresses des liens attendus en bas d'un site de l'État.
 *   Un lien vide ne s'affiche pas ; PageDSFR.manques(page) donne la liste de ceux qui manquent.
 * page.pied.declaration : { mode: "ici" | "lien", lien, administration, contact, date, tests } : déclaration d'accessibilité,
 *   rédigée d'après le modèle du RGAA et affichée à la place de la page, ou renvoi vers une page existante.
 *
 * Tous les textes sont insérés comme texte (jamais comme HTML).
 */
(function (global) {
  "use strict";

  var DEFAUT = {
    marque: "République\nfrançaise",
    logo: { src: "", alt: "", hauteur: 3 },
    titre: "",
    sousTitre: "",
    boutons: [],
    pied: {
      texte: "",
      logos: [],
      liens: [],
      mention: "",
      accessibilite: "non conforme"
    }
  };

  var CREDIT = "Widget conçu par le Lab 17 bis, le laboratoire d'innovation publique de l'académie de Reims";

  function el(tag, attrs, enfants) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) { return; }
      if (k === "class") { n.className = v; }
      else if (k === "text") { n.textContent = v; }
      else if (k === "style") { n.setAttribute("style", v); }
      else { n.setAttribute(k, v === true ? "" : v); }
    });
    (enfants || []).forEach(function (e) {
      if (e === null || e === undefined || e === false) { return; }
      n.appendChild(typeof e === "string" ? document.createTextNode(e) : e);
    });
    return n;
  }

  function lignes(texte) {
    var out = [];
    String(texte || "").split("\n").forEach(function (l, i) {
      if (i) { out.push(el("br")); }
      out.push(document.createTextNode(l));
    });
    return out;
  }

  // Adresse sûre : http(s), mailto, tel, data:image, ancre ou chemin relatif.
  // Le navigateur ignore les tabulations, retours à la ligne et caractères de contrôle
  // d'une adresse (« java⇥script: » devient « javascript: ») : on les retire, puis on
  // laisse le navigateur lire l'adresse (new URL) avant de juger son protocole.
  function adresseSure(u) {
    var s = String(u || "").replace(/[\u0000-\u001f\u007f]/g, "").trim();
    if (!s) { return ""; }
    var x;
    try { x = new URL(s, location.href); } catch (e) { return ""; }
    if (/^(https?|mailto|tel):$/.test(x.protocol)) { return s; }
    if (x.protocol === "data:") { return /^data:image\/(png|jpe?g|gif|webp|svg\+xml);/i.test(s) ? s : ""; }
    return /^[a-z][a-z0-9+.-]*:/i.test(s) ? "" : s;
  }

  function remplacer(lien, contexte) {
    contexte = contexte || {};
    return String(lien || "")
      .replace(/\{titre\}/g, encodeURIComponent(contexte.titre || ""))
      .replace(/\{page\}/g, encodeURIComponent(contexte.page || location.href));
  }

  function fusion(page) {
    page = page || {};
    var p = Object.assign({}, DEFAUT, page);
    p.logo = Object.assign({}, DEFAUT.logo, page.logo || {});
    p.pied = Object.assign({}, DEFAUT.pied, page.pied || {});
    p.pied.obligatoires = Object.assign({}, p.pied.obligatoires || {});
    p.pied.declaration = Object.assign({ mode: "ici" }, p.pied.declaration || {});
    p.boutons = page.boutons || [];
    return p;
  }

  function externe(lien) { return /^https?:/i.test(lien) && lien.indexOf(location.origin) !== 0; }

  function bouton(b, contexte) {
    var lien = adresseSure(remplacer(b.lien, contexte));
    if (!b.libelle || !lien) { return null; }
    var classes = "fr-btn";
    if (b.style === "secondaire") { classes += " fr-btn--secondary"; }
    if (b.style === "tertiaire") { classes += " fr-btn--tertiary-no-outline"; }
    var style = "";
    if (b.couleur && /^#[0-9a-f]{3,8}$/i.test(b.couleur)) {
      style = "background-color:" + b.couleur + ";color:" + (b.couleurTexte || "#fff") + ";--hover-tint:" + b.couleur + ";--active-tint:" + b.couleur;
    }
    var a = el("a", {
      class: classes, href: lien, style: style || null,
      target: externe(lien) ? "_blank" : null, rel: externe(lien) ? "noopener" : null,
      title: externe(lien) ? b.libelle + " - nouvelle fenêtre" : (b.aide || null),
      "data-lien-modele": b.lien
    }, [b.libelle]);
    return el("li", {}, [a]);
  }

  function entete(page, options) {
    var marque = page.marque ? el("div", { class: "fr-header__logo" }, [el("p", { class: "fr-logo" }, lignes(page.marque))]) : null;
    var logoSrc = adresseSure(page.logo.src);
    var operateur = logoSrc ? el("div", { class: "fr-header__operator" }, [
      el("img", {
        class: "fr-responsive-img pd-logo", src: logoSrc, alt: page.logo.alt || page.titre || "",
        style: "height:" + (Number(page.logo.hauteur) || 3) + "rem;width:auto;max-width:none"
      })
    ]) : null;
    var service = (page.titre || page.sousTitre) ? el("div", { class: "fr-header__service" }, [
      el("a", { href: options.accueil || "#", title: "Accueil - " + (page.titre || ""), class: "pd-accueil" }, [
        el("p", { class: "fr-header__service-title", text: page.titre || "" })
      ]),
      page.sousTitre ? el("p", { class: "fr-header__service-tagline", text: page.sousTitre }) : null
    ]) : null;
    var boutons = page.boutons.map(function (b) { return bouton(b, options.contexte); }).filter(Boolean);
    var outils = boutons.length ? el("div", { class: "fr-header__tools" }, [
      el("div", { class: "fr-header__tools-links" }, [el("ul", { class: "fr-btns-group" }, boutons)])
    ]) : null;

    return el("header", { role: "banner", class: "fr-header pd-entete" }, [
      el("div", { class: "fr-header__body" }, [
        el("div", { class: "fr-container" }, [
          el("div", { class: "fr-header__body-row" }, [
            el("div", { class: "fr-header__brand" }, [
              el("div", { class: "fr-header__brand-top" }, [marque, operateur]),
              service
            ]),
            outils
          ])
        ])
      ])
    ]);
  }

  var OBLIGATOIRES = [["mentions", "Mentions légales", /mentions?\s+l[ée]gales?/i], ["donnees", "Données personnelles", /donn[ée]es\s+personnelles|confidentialit[ée]|rgpd/i], ["cookies", "Gestion des cookies", /cookies?/i]];
  function lienPied(libelle, lien) {
    return el("li", { class: "fr-footer__bottom-item" }, [
      el("a", {
        class: "fr-footer__bottom-link", href: lien,
        target: externe(lien) ? "_blank" : null, rel: externe(lien) ? "noopener" : null,
        title: externe(lien) ? libelle + " - nouvelle fenêtre" : null
      }, [libelle])
    ]);
  }

  // Liens attendus qui manquent (un lien libre qui porte déjà ce nom compte), et déclaration d'accessibilité à compléter.
  function declarationPrete(d) { return d.mode === "lien" ? !!adresseSure(d.lien) : !!(String(d.administration || "").trim() && String(d.contact || "").trim()); }
  function manques(pageBrute) {
    var p = fusion(pageBrute).pied;
    var l = OBLIGATOIRES.filter(function (o) {
      return !adresseSure(p.obligatoires[o[0]]) && !(p.liens || []).some(function (x) { return o[2].test(x.libelle || "") && adresseSure(x.lien); });
    }).map(function (o) { return o[1]; });
    if (!p.accessibilite || !declarationPrete(p.declaration)) { l.push("Déclaration d'accessibilité"); }
    return l;
  }

  // Déclaration d'accessibilité, d'après le modèle du RGAA (accessibilite.numerique.gouv.fr).
  function declaration(pageBrute) {
    var page = fusion(pageBrute), d = page.pied.declaration, etat = page.pied.accessibilite || "non conforme";
    var nom = String(d.administration || "").trim() || "[Nom de l'administration]", service = page.titre ? "« " + page.titre + " »" : "ce service";
    var contact = String(d.contact || "").trim(), courriel = /^[^\s@\/:]+@[^\s@\/:]+\.[^\s@\/:]+$/.test(contact), adresse = adresseSure(courriel ? "mailto:" + contact : contact);
    var date = /^\d{4}-\d{2}-\d{2}$/.test(d.date || "") ? new Date(d.date + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : "";
    function para(enfants) { return el("p", {}, enfants); }
    function lien(texte, u) { return el("a", { href: u, target: externe(u) ? "_blank" : null, rel: externe(u) ? "noopener" : null, title: externe(u) ? texte + " - nouvelle fenêtre" : null }, [texte]); }
    function titre(t) { return el("h2", { class: "fr-h5", text: t }); }
    var phrase = { "totalement conforme": " est totalement conforme avec le référentiel général d'amélioration de l'accessibilité (RGAA).",
      "partiellement conforme": " est partiellement conforme avec le référentiel général d'amélioration de l'accessibilité (RGAA)." }[etat] || " n'est pas conforme avec le référentiel général d'amélioration de l'accessibilité (RGAA).";
    var sujet = page.titre ? "Le service " + service : "Ce service";
    return [
      para([nom + " s'engage à rendre ses services numériques accessibles, conformément à l'article 47 de la loi n° 2005-102 du 11 février 2005."]),
      para(["Cette déclaration d'accessibilité s'applique à " + service + "."]),
      titre("État de conformité"), para([sujet + phrase]),
      titre("Résultats des tests et contenus non accessibles"),
      para(lignes(String(d.tests || "").trim() || (etat === "non conforme" ? "Aucun audit de conformité n'est disponible à ce jour." : "[Nom de l'auditeur, taux de conformité et contenus non accessibles à compléter]"))),
      date ? titre("Établissement de cette déclaration") : null, date ? para(["Cette déclaration a été établie le " + date + "."]) : null,
      titre("Retour d'information et contact"),
      para(["Si vous n'arrivez pas à accéder à un contenu ou à un service, vous pouvez demander une aide ou le contenu sous une autre forme : ", adresse ? lien(courriel ? contact : "contacter " + nom, adresse) : (contact || "[contact à compléter]"), "."]),
      titre("Voies de recours"),
      para(["Si vous avez signalé un défaut d'accessibilité et que vous n'avez pas obtenu de réponse satisfaisante, vous pouvez :"]),
      el("ul", {}, [
        el("li", {}, [lien("écrire un message au Défenseur des droits", "https://formulaire.defenseurdesdroits.fr/")]),
        el("li", {}, [lien("contacter le délégué du Défenseur des droits dans votre région", "https://www.defenseurdesdroits.fr/saisir/delegues")]),
        el("li", {}, ["envoyer un courrier, sans timbre : Défenseur des droits, Libre réponse 71120, 75342 Paris CEDEX 07."])
      ])
    ].filter(Boolean);
  }
  // La déclaration prend la place du contenu, entre l'en-tête et le pied de page. « Accueil » ramène à la page.
  function voirDeclaration(page, bouton) {
    var bas = bouton.closest(".pd-pied"), hote = bas.parentNode;
    if (hote.querySelector(":scope > .pd-declaration")) { return; }
    function fermer() { hote.classList.remove("pd-voir-declaration"); z.remove(); var b = hote.querySelector("[data-pd-declaration]"); if (b) { b.focus(); } }
    var retour = el("button", { type: "button", class: "fr-breadcrumb__link", text: "Accueil" });
    retour.addEventListener("click", fermer);
    var h1 = el("h1", { class: "fr-h3", tabindex: "-1", text: "Déclaration d'accessibilité" });
    var z = el("main", { class: "pd-declaration fr-container fr-py-4w" }, [
      el("nav", { role: "navigation", class: "fr-breadcrumb", "aria-label": "vous êtes ici :" }, [el("ol", { class: "fr-breadcrumb__list" }, [el("li", {}, [retour]), el("li", {}, [el("a", { class: "fr-breadcrumb__link", "aria-current": "page", text: "Accessibilité" })])])]), h1
    ].concat(declaration(page)));
    hote.insertBefore(z, bas);
    hote.classList.add("pd-voir-declaration");
    h1.focus({ preventScroll: true });
    (hote.querySelector(":scope > .pd-entete") || z).scrollIntoView();
  }

  function pied(page) {
    var p = page.pied;
    var logos = (p.logos || []).map(function (l) {
      var src = adresseSure(l.src);
      return src ? el("img", {
        class: "fr-footer__logo pd-logo-pied", src: src, alt: l.alt || "",
        style: "height:" + (Number(l.hauteur) || 5) + "rem;width:auto;max-width:none"
      }) : null;
    }).filter(Boolean);
    var marque = page.marque ? el("p", { class: "fr-logo" }, lignes(page.marque)) : null;
    // Ordre du DSFR : accessibilité, mentions légales, données personnelles, cookies, puis les liens libres.
    var liens = [];
    if (p.accessibilite) {
      var texteAcc = "Accessibilité : " + p.accessibilite, d = p.declaration;
      if (!declarationPrete(d)) { liens.push(el("li", { class: "fr-footer__bottom-item" }, [el("span", { class: "fr-footer__bottom-link", text: texteAcc })])); }
      else if (d.mode === "lien") { liens.push(lienPied(texteAcc, adresseSure(d.lien))); }
      else {
        var ba = el("button", { type: "button", class: "fr-footer__bottom-link", "data-pd-declaration": "1", text: texteAcc });
        ba.addEventListener("click", function () { voirDeclaration(page, ba); });
        liens.push(el("li", { class: "fr-footer__bottom-item" }, [ba]));
      }
    }
    OBLIGATOIRES.forEach(function (o) { var u = adresseSure(p.obligatoires[o[0]]); if (u) { liens.push(lienPied(o[1], u)); } });
    (p.liens || []).forEach(function (l) {
      var u = adresseSure(l.lien);
      if (l.libelle && u) { liens.push(lienPied(l.libelle, u)); }
    });
    var aMarque = marque || logos.length;
    var corps = (aMarque || p.texte) ? el("div", { class: "fr-footer__body" + (aMarque ? "" : " pd-pied-sans-marque") }, [
      aMarque ? el("div", { class: "fr-footer__brand pd-pied-marques" }, [marque].concat(logos)) : null,
      p.texte ? el("div", { class: "fr-footer__content" }, [el("p", { class: "fr-footer__content-desc" }, lignes(p.texte))]) : null
    ]) : null;
    // Mention de l'auteur des widgets : toujours présente, discrète, non réglable.
    var credit = el("div", { class: "pd-bas" }, [el("p", { class: "pd-credit", text: CREDIT })]);
    var bas = (liens.length || p.mention) ? el("div", { class: "fr-footer__bottom" }, [
      el("ul", { class: "fr-footer__bottom-list" }, liens),
      p.mention ? el("div", { class: "fr-footer__bottom-copy" }, [el("p", {}, lignes(p.mention))]) : null,
      credit
    ]) : null;
    if (!corps && !bas) { return el("div", { class: "pd-pied pd-pied--credit", id: "pied" }, [credit]); }
    if (!bas) { bas = el("div", { class: "fr-footer__bottom" }, [credit]); }
    return el("footer", { class: "fr-footer pd-pied", role: "contentinfo", id: "pied" }, [
      el("div", { class: "fr-container" }, [corps, bas])
    ]);
  }

  // Choix du thème clair ou sombre, sur la dernière ligne du pied de page.
  function choixTheme(f) {
    var bas = f.querySelector(".pd-bas");
    if (global.ThemeLab && bas) { bas.appendChild(global.ThemeLab.selecteur()); }
  }

  function appliquer(pageBrute, options) {
    options = options || {};
    var page = fusion(pageBrute);
    if (options.entete) {
      var e = entete(page, options);
      options.entete.replaceWith(e);
      options.entete = e;
    }
    if (options.pied) {
      if (options.pied.id === "pied") {
        Array.prototype.forEach.call(document.querySelectorAll(".pd-bas--seul"), function (n) { n.remove(); });
      }
      var f = pied(page);
      choixTheme(f);
      options.pied.replaceWith(f);
      options.pied = f;
    }
    return options;
  }

  // Met à jour les liens des boutons (ex. : sujet de courriel avec le titre de la fiche).
  function contextualiser(contexte) {
    Array.prototype.forEach.call(document.querySelectorAll(".pd-entete [data-lien-modele]"), function (a) {
      var lien = adresseSure(remplacer(a.getAttribute("data-lien-modele"), contexte));
      if (lien) { a.setAttribute("href", lien); }
    });
  }

  // Lecture d'une image choisie par l'utilisateur (éditeurs) : adresse data:, taille limitée.
  function lireImage(fichier, maxOctets) {
    maxOctets = maxOctets || 200000;
    return new Promise(function (ok, ko) {
      if (!fichier) { return ko(new Error("Aucun fichier")); }
      if (!/^image\/(png|jpeg|gif|webp|svg\+xml)$/.test(fichier.type)) { return ko(new Error("Format accepté : PNG, JPEG, GIF, WebP ou SVG.")); }
      if (fichier.size > maxOctets) { return ko(new Error("Image trop lourde (" + Math.round(fichier.size / 1000) + " ko). Maximum : " + Math.round(maxOctets / 1000) + " ko.")); }
      var r = new FileReader();
      r.onload = function () { ok(r.result); };
      r.onerror = function () { ko(new Error("Lecture impossible")); };
      r.readAsDataURL(fichier);
    });
  }

  global.PageDSFR = {
    DEFAUT: DEFAUT,
    fusion: fusion,
    appliquer: appliquer,
    contextualiser: contextualiser,
    adresseSure: adresseSure,
    manques: manques,
    declaration: declaration,
    lireImage: lireImage
  };
  // Mention de l'auteur aussi quand le pied de page DSFR n'est pas réglé : placée dans l'emplacement du pied (#pied),
  // sauf pour une page intégrée dans une autre, qui a déjà la sienne.
  function creditSeul() {
    if (/[?&#]integre=1(\b|$)/.test(location.search + location.hash)) { return; }
    if (document.querySelector(".pd-credit")) { return; }
    var place = document.getElementById("pied");
    if (!place) { return; }
    var seul = el("div", { class: "pd-bas pd-bas--seul" }, [el("p", { class: "pd-credit", text: CREDIT })]);
    place.appendChild(seul);
    if (global.ThemeLab) { seul.appendChild(global.ThemeLab.selecteur()); }
  }
  if (document.readyState === "loading") { document.addEventListener("DOMContentLoaded", creditSeul); } else { creditSeul(); }

})(typeof window !== "undefined" ? window : globalThis);
