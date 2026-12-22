"""Contrôle rapide avant publication : chaque page du dépôt s'ouvre, sans erreur JavaScript, sans fichier manquant
et sans ressource chargée depuis un site tiers (hors API Grist). Aucune donnée réelle, aucun accès à Grist.
Usage : python3 tests/test_fumee.py [dossier]   (par défaut, la racine ; « v1 » contrôle la version stable)
Le navigateur est celui de Playwright, ou celui de la variable CHROME."""
import functools, glob, http.server, os, sys, threading
from playwright.sync_api import sync_playwright
racine = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), sys.argv[1] if len(sys.argv) > 1 else '')
class Muet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Muet, directory=racine))
threading.Thread(target=srv.serve_forever, daemon=True).start()
base = f'http://127.0.0.1:{srv.server_port}/'
PERMIS = ('https://docs.getgrist.com/',)
# Un outil peut charger le code d'un autre dépôt (…/grist-graphique/v1/) : absent ici, il n'est pas contrôlé.
# Services publics appelés par les outils (fond de carte, adresses) : coupés ici, ce ne sont pas des ressources de la page.
SERVICES = ('https://data.geopf.fr/', 'https://geo.api.gouv.fr/', 'https://api-adresse.data.gouv.fr/', 'https://data.education.gouv.fr/')
echecs = 0
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROME') or None, args=['--no-sandbox'])
    for f in sorted(glob.glob(os.path.join(racine, '*.html'))):
        for suite in ('', '?demo'):
            erreurs, tiers, manquants = [], [], []
            pg = b.new_page()
            pg.on('pageerror', lambda e: erreurs.append(str(e)[:200]))
            pg.on('response', lambda r: manquants.append(r.url) if r.url.startswith(base) and r.status == 404 and not r.url.endswith(('favicon.ico', 'config.json')) and not r.url[len(base):].startswith('grist-') else None)
            def route(r):
                u = r.request.url
                if u.startswith(base) or u.startswith(('data:', 'blob:')): return r.continue_()
                if u.startswith(PERMIS): return r.fulfill(status=200, content_type='application/javascript', body='')
                if not u.startswith(SERVICES): tiers.append(u)
                return r.abort()
            pg.route('**/*', route)
            pg.goto(base + os.path.basename(f) + suite, wait_until='domcontentloaded'); pg.wait_for_timeout(1500)
            probleme = erreurs or tiers or manquants or not pg.inner_text('body').strip()
            print(('ÉCHEC ' if probleme else 'OK    ') + os.path.basename(f) + suite, *(erreurs + tiers + manquants)[:3])
            echecs += bool(probleme); pg.close()
    b.close()
srv.shutdown()
print('Contrôle rapide :', 'aucun problème' if not echecs else f'{echecs} page(s) en échec')
raise SystemExit(1 if echecs else 0)
