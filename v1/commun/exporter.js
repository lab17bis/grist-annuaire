/*
 * Bouton « Exporter » commun des widgets Grist du Lab 17 bis.
 * Fichier partagé : la même copie dans chaque dépôt (commun/exporter.js), à modifier ici puis à recopier.
 *
 * Partout le même nom, la même icône et le même ordre : tableau (CSV), image (PNG), imprimer ou PDF, copie.
 * Rien ne quitte le navigateur : les fichiers sont fabriqués sur place, avec ce que la personne voit déjà.
 *
 * ExportLab.bouton(id, actions, { petit, gauche }) -> HTML du bouton et de sa liste
 *   actions : { csv, png, imprimer, copier } ; pour chacune, true (libellé habituel) ou un libellé
 * ExportLab.definir(id, { csv, png, imprimer, copier }) : fonctions appelées au clic ; chacune peut renvoyer
 *   un message (« Tableau téléchargé. ») ou une promesse. Une erreur affiche son message.
 * ExportLab.csv(nom, lignes)     : télécharge un tableau (première ligne : les en-têtes)
 * ExportLab.png(nom, adresse)    : télécharge une image (adresse « data: » ou « blob: »)
 * ExportLab.fichier(nom, texte, type), ExportLab.copier(texte)
 */
(function (global) {
  "use strict";

  var ORDRE = ["csv", "png", "imprimer", "copier"];
  var LIBELLES = { csv: "Tableau (CSV)", png: "Image (PNG)", imprimer: "Imprimer ou PDF", copier: "Copier le texte" };
  var actions = {};

  function esc(s) {
    return String(s === null || s === undefined ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function bouton(id, liste, o) {
    o = o || {};
    return "<div class=\"lab-export" + (o.gauche ? " lab-export--gauche" : "") + "\" data-lab-export=\"" + esc(id) + "\">" +
      "<button type=\"button\" class=\"fr-btn" + (o.petit ? " fr-btn--sm" : "") + " fr-btn--tertiary fr-icon-download-line fr-btn--icon-left\" aria-expanded=\"false\" aria-controls=\"lab-export-" + esc(id) + "\" data-lab-export-ouvrir>Exporter</button>" +
      "<ul class=\"lab-export__liste\" id=\"lab-export-" + esc(id) + "\" hidden>" +
      ORDRE.filter(function (k) { return liste[k]; }).map(function (k) {
        return "<li><button type=\"button\" data-lab-export-action=\"" + k + "\">" + esc(liste[k] === true ? LIBELLES[k] : liste[k]) + "</button></li>";
      }).join("") + "</ul><p class=\"lab-export__etat\" role=\"status\"></p></div>";
  }
  function definir(id, a) { actions[id] = a; }

  // Un texte qui commence par = + - @ serait lu comme une formule par un tableur. Un nombre négatif reste un nombre.
  function cellule(v) {
    if (typeof v === "number") { return isFinite(v) ? String(v).replace(".", ",") : ""; }
    var s = String(v === null || v === undefined ? "" : v);
    if (/^[=+\-@\t\r]/.test(s) && !/^[+\-]\s?\d[\d\s\u00a0\u202f.,]*[%€]?$/.test(s)) { s = "'" + s; }
    return /[;"\n\r]/.test(s) ? "\"" + s.replace(/"/g, "\"\"") + "\"" : s;
  }
  function telecharger(nom, adresse) {
    var a = document.createElement("a");
    a.href = adresse; a.download = nom;
    document.body.appendChild(a); a.click();
    setTimeout(function () { a.remove(); if (/^blob:/.test(adresse)) { URL.revokeObjectURL(adresse); } }, 1000);
  }
  function nomFichier(n) {
    return String(n || "export").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "export";
  }
  function fichier(nom, texte, type) { telecharger(nom, URL.createObjectURL(new Blob([texte], { type: type || "text/plain;charset=utf-8" }))); }
  function csv(nom, lignes) {
    fichier(nomFichier(nom) + ".csv", "\ufeff" + lignes.map(function (l) { return l.map(cellule).join(";"); }).join("\r\n"), "text/csv;charset=utf-8");
    return "Tableau téléchargé.";
  }
  function png(nom, adresse) { telecharger(nomFichier(nom) + ".png", adresse); return "Image téléchargée."; }
  function copier(texte) {
    if (!(navigator.clipboard && navigator.clipboard.writeText)) { return Promise.reject(new Error("Copie impossible depuis ce navigateur.")); }
    return navigator.clipboard.writeText(texte).then(function () { return "Copié."; }, function () { throw new Error("Copie refusée par le navigateur."); });
  }

  // La liste s'ouvre du côté où elle tient dans l'écran.
  function placer(z, l) {
    var largeur = document.documentElement.clientWidth, r = l.getBoundingClientRect();
    if (r.left < 4) { z.classList.add("lab-export--gauche"); } else if (r.right > largeur - 4) { z.classList.remove("lab-export--gauche"); }
  }
  function fermer(z, focus) {
    var b = z.querySelector("[data-lab-export-ouvrir]");
    z.querySelector(".lab-export__liste").hidden = true;
    b.setAttribute("aria-expanded", "false");
    if (focus) { b.focus(); }
  }
  function dire(id, t) {
    var z = document.querySelector("[data-lab-export=\"" + id + "\"] .lab-export__etat");
    if (!z) { return; }
    z.textContent = t || "";
    if (t) { setTimeout(function () { if (z.textContent === t) { z.textContent = ""; } }, 4000); }
  }

  if (global.document) {
    document.addEventListener("click", function (ev) {
      var z = ev.target.closest && ev.target.closest("[data-lab-export]");
      Array.prototype.forEach.call(document.querySelectorAll("[data-lab-export]"), function (x) { if (x !== z && !x.querySelector(".lab-export__liste").hidden) { fermer(x); } });
      if (!z) { return; }
      if (ev.target.closest("[data-lab-export-ouvrir]")) {
        var l = z.querySelector(".lab-export__liste"), ouvert = l.hidden;
        l.hidden = !ouvert;
        ev.target.closest("[data-lab-export-ouvrir]").setAttribute("aria-expanded", String(ouvert));
        if (ouvert) { placer(z, l); }
        dire(z.getAttribute("data-lab-export"), "");
        return;
      }
      var b = ev.target.closest("[data-lab-export-action]");
      if (!b) { return; }
      var id = z.getAttribute("data-lab-export"), f = (actions[id] || {})[b.getAttribute("data-lab-export-action")];
      fermer(z, true);
      if (!f) { return; }
      var r;
      // Une image est toujours faite sur fond clair, même si la personne lit en thème sombre.
      var image = b.getAttribute("data-lab-export-action") === "png" && window.ThemeLab;
      try { r = image ? window.ThemeLab.enClair(f) : Promise.resolve(f()); } catch (e) { r = Promise.reject(e); }
      r.then(function (m) { dire(id, m); }, function (e) { dire(id, (e && e.message) || "Export impossible."); });
    });
    document.addEventListener("keydown", function (ev) {
      if (ev.key !== "Escape") { return; }
      Array.prototype.forEach.call(document.querySelectorAll("[data-lab-export]"), function (z) { if (!z.querySelector(".lab-export__liste").hidden) { fermer(z, true); } });
    });
  }

  global.ExportLab = { bouton: bouton, definir: definir, csv: csv, png: png, fichier: fichier, copier: copier, nomFichier: nomFichier };
})(typeof window !== "undefined" ? window : globalThis);
