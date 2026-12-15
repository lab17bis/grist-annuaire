"""Réglage « Document de démonstration » de l'annuaire : aucune ligne Comptes, auteur fictif.
API Grist simulée (tests/grist-mock.js). Lancer : PORT=8767 python3 tests/test_demonstration.py"""
import os, sys, json
from playwright.sync_api import sync_playwright
PORT = os.environ.get('PORT', '8767'); BASE = f'http://localhost:{PORT}'
ICI = os.path.dirname(os.path.abspath(__file__))
ok = ko = 0
def verifier(nom, cond, detail=''):
    global ok, ko
    print(('OK   ' if cond else 'ÉCHEC ') + nom + (' — ' + str(detail) if detail and not cond else '')); ok += bool(cond); ko += (not cond)
MOCK = open(os.path.join(ICI, 'grist-mock.js')).read()
HOTE = '<!DOCTYPE html><html><body style="margin:0"><iframe id="w" style="width:100%;height:100vh;border:0"></iframe><script>window.charger=function(u){document.getElementById("w").src=u;};</script></body></html>'
def document(reglages):
    return {'Personnes': {'colonnes': {'Nom': {'type': 'Text'}, 'Email': {'type': 'Text'}, 'Structure': {'type': 'Ref:Structures'}, 'Cree_par': {'type': 'Text', 'formula': '(user.Email or "").strip().lower()'},
                                        'Archive': {'type': 'Bool'}, 'Gestion_annuaire': {'type': 'Bool'}, 'Config_annuaire': {'type': 'Text', 'description': json.dumps(reglages)}},
                          'lignes': [{'id': 1, 'Nom': 'Camille Exemple', 'Email': 'camille@exemple.fr'}]},
            'Structures': {'colonnes': {'Nom': {'type': 'Text'}, 'Type': {'type': 'Choice'}, 'Parent': {'type': 'Ref:Structures'}}, 'lignes': [{'id': 1, 'Nom': 'Service fictif'}]},
            'Comptes': {'colonnes': {'Email': {'type': 'Text', 'formula': '(user.Email or "").strip().lower()'}}, 'lignes': []}}
def ouvrir(b, reglages, page):
    pg = b.new_page(viewport={'width': 1280, 'height': 900}); err = []
    pg.on('pageerror', lambda e: err.append(str(e)))
    pg.route('**/grist-plugin-api.js', lambda r: r.fulfill(status=200, content_type='application/javascript', body=MOCK))
    pg.route(f'{BASE}/__hote.html', lambda r: r.fulfill(status=200, content_type='text/html', body=HOTE))
    pg.goto(f'{BASE}/__hote.html')
    pg.evaluate('([m,u]) => { window.MOCK = m; charger(u); }', [{'tables': document(reglages), 'table': 'Personnes', 'utilisateur': {'email': 'prenom.nom@exemple.fr', 'nom': 'Prénom Nom'}}, page])
    pg.wait_for_timeout(2500)
    return pg, pg.frame_locator('#w'), err
def lignes(pg, t): return pg.evaluate('window.MOCK')['tables'][t]['lignes']
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROME') or None, args=['--no-sandbox'])
    pg, f, err = ouvrir(b, {}, '/index.html#/moi')
    x = f.locator('body').inner_text()
    verifier('sans réglage : « Ma fiche » cherche à reconnaître la personne (inchangé)', 'Document de démonstration' not in x and ('reconnaître' in x or 'Créez votre fiche' in x or 'Identification' in x), x[:200])
    pg.close()
    pg, f, err = ouvrir(b, {'demonstration': True}, '/index.html#/moi')
    verifier('démonstration : « Ma fiche » n\'ajoute aucune ligne Comptes', lignes(pg, 'Comptes') == [])
    verifier('démonstration : message explicite', 'Document de démonstration' in f.locator('body').inner_text())
    pg.close()
    pg, f, err = ouvrir(b, {'demonstration': True}, '/index.html#/nouvelle-personne')
    f.locator('#pf-nom').fill('Sacha Exemple'); f.locator('form[data-form=personne] button[type=submit]').click(); pg.wait_for_timeout(1500)
    l = [x for x in lignes(pg, 'Personnes') if x.get('Nom') == 'Sacha Exemple']
    verifier('démonstration : fiche créée avec un auteur fictif', len(l) == 1 and l[0].get('Cree_par') == 'demonstration@exemple.fr', l)
    verifier('démonstration : aucune erreur', not err, err); pg.close()
    pg, f, err = ouvrir(b, {}, '/index.html#reglages')
    verifier('réglages : case « Ce document sert de démonstration »', f.locator('#rg-demo').count() == 1)
    f.locator('label[for=rg-demo]').click(); pg.wait_for_timeout(300)
    verifier('réglages : cocher la case signale des réglages non enregistrés', 'non enregistr' in f.locator('body').inner_text().lower()); pg.close()
    b.close()
print(f'{ok} OK, {ko} échec(s)'); sys.exit(1 if ko else 0)
