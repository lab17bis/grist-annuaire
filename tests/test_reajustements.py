"""Annuaire : pages, suppression isolée, erreurs sous les champs.
Lancer un serveur à la racine (python3 -m http.server 8844), puis : python3 tests/test_reajustements.py"""
import os, json
from playwright.sync_api import sync_playwright
ok = ko = 0
def verifier(nom, cond):
    global ok, ko
    print(('OK   ' if cond else 'ÉCHEC ') + nom); ok += bool(cond); ko += (not cond)
PORT = os.environ.get('PORT', 8844); BASE = f'http://localhost:{PORT}/'
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROME') or None, args=['--no-sandbox'])
    erreurs = []
    def page(suite='index.html?demo', l=1200, prep=None):
        pg = b.new_page(viewport={'width': l, 'height': 900}, locale='fr-FR'); pg.on('pageerror', lambda e: erreurs.append(str(e)))
        pg.route('https://**', lambda r: r.fulfill(status=200, body='', content_type='application/javascript'))
        if prep: prep(pg)
        pg.goto(BASE + suite); pg.wait_for_timeout(1800); return pg
    actif = lambda pg, k='id': pg.evaluate('k => document.activeElement[k]', k)
    pg = page()
    un = pg.locator('#an-app tbody, #an-app').first.inner_text()
    pg.locator('.fr-pagination__link', has_text='Page suivante').click(); pg.wait_for_timeout(300)
    verifier('page suivante', pg.locator('#an-app tbody, #an-app').first.inner_text() != un and pg.locator('.fr-pagination [aria-current=page]').inner_text().strip().endswith('2'))
    pg = page('index.html?demo#/nouvelle-personne'); pg.fill('#pf-email', 'aaa'); pg.locator('form [type=submit]').first.click(); pg.wait_for_timeout(300)
    verifier('erreurs sous les champs', pg.locator('.fr-error-text').count() >= 1)
    pg = page('index.html?demo#/personne/3')
    verifier('suppression isolée en bas de fiche', pg.locator('.an-suppression').count() == 1)
    verifier('aucune erreur JavaScript', not erreurs)
    if erreurs: print(erreurs[:3])
    b.close()
print(f'{ok} OK, {ko} échec(s)'); raise SystemExit(1 if ko else 0)
