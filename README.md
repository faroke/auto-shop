# auto-shop

MCP server pour piloter Leclerc Drive depuis Claude. Recherche de produits, gestion du panier, vérification d'état — en attachant Playwright à un Chromium local via CDP.

Leclerc n'expose pas d'API publique. Plutôt que de scraper en HTTP (DataDome bloque les requêtes qui n'ont pas l'empreinte d'un vrai navigateur), `auto-shop` se branche en CDP sur un Chromium que tu lances toi-même. Les captchas et le login se font à la main dans la fenêtre visible — l'humain reste dans la boucle pour tout ce qui est sensible, par design.

## Tools MCP exposés

| Tool | Effet |
|---|---|
| `search_products(query, limit)` | Recherche sur ton drive, renvoie `id` / `name` / `priceEur` / `available` |
| `get_cart()` | Lit l'état du panier (id, nom, prix unitaire, qté) |
| `add_to_cart(productId, quantity)` | Ajoute N unités (somme avec qté existante) |
| `set_cart_quantity(productId, quantity)` | Fixe la qté exacte; `0` retire le produit |
| `validate_order(confirm)` | Stub volontaire avec garde-fou `confirm=true` — pas de validation auto pour l'instant |

## Prérequis

- Node.js ≥ 20
- Un navigateur Chromium-based : Brave, Chrome, Edge, ou Chromium (auto-détecté aux chemins standards sur Windows/macOS/Linux, sinon override via `BROWSER_BIN` dans `.env`)
- Un compte Leclerc Drive avec un magasin sélectionné

## Quickstart

Si tu utilises Claude Code, lance la skill `/setup` qui te guide pas à pas. Sinon, manuellement :

```bash
git clone <repo> auto-shop
cd auto-shop
npm install
cp .env.example .env
```

Édite `.env` et renseigne `LECLERC_DRIVE_URL` avec l'URL d'accueil de ton drive (format `https://fdN-courses.leclercdrive.fr/magasin-XXX-YYY-ville.aspx` — visible dans la barre d'adresse quand tu es sur leclercdrive.fr après avoir choisi ton magasin).

Lance le navigateur dédié dans un terminal séparé (à garder ouvert) :

```bash
npm run launch-chrome
```

Une fenêtre Brave/Chrome s'ouvre avec un profil dédié (`./data/profile/`). Va sur leclercdrive.fr, choisis ton drive habituel, connecte-toi. Ta session reste persistante entre les redémarrages.

Enregistre le MCP dans Claude Code en ajoutant dans `~/.claude.json` (section `projects` pour ce répertoire) :

```json
"mcpServers": {
  "auto-shop": {
    "type": "stdio",
    "command": "<chemin-absolu>/node_modules/.bin/tsx",
    "args": ["<chemin-absolu>/src/mcp/server.ts"],
    "env": {}
  }
}
```

Sur Windows, `tsx` devient `tsx.cmd`. La skill `/setup` calcule ces chemins automatiquement.

Vérifie : `claude mcp list` doit montrer `auto-shop: ✓ Connected`. Dans une conversation Claude Code dans ce dossier, demander "cherche du lait" lance `search_products`.

## Architecture

```
Claude Code ──stdio──▶ MCP server (Node + TypeScript)
                            │
                            ▼
                      Playwright CDP
                            │
                            ▼
            Brave/Chrome (--remote-debugging-port=9222)
                            │
                            ▼
                  leclercdrive.fr (session login)
```

Points-clés :

- Le **MCP server** (`src/mcp/server.ts`) tourne en stdio, expose les 5 tools.
- **Playwright se connecte** au navigateur via CDP (`connectOverCDP`). Pas de browser géré par Playwright — c'est le tien, persistant.
- **Tous les XHR vers Leclerc** passent par `page.evaluate(fetch)` plutôt que `APIRequestContext` — DataDome inspecte les headers `sec-ch-ua-*` que le navigateur ajoute automatiquement, et qui manquent quand Playwright fait des requêtes hors-page.
- **Source de vérité du panier** : `window.objContenuPanier` hydraté côté serveur à chaque page load. `getCart` navigue vers `accueil.aspx` pour avoir un état frais.
- **Captcha** : un détecteur (`src/browser/captcha.ts`) cherche les iframes reCAPTCHA / DataDome / hCaptcha. Si présent, il bloque jusqu'à 2 min en attendant que l'humain résolve manuellement dans la fenêtre Brave.

## Variables d'environnement

| Var | Défaut | Rôle |
|---|---|---|
| `LECLERC_DRIVE_URL` | _(requis)_ | URL d'accueil de ton drive |
| `CDP_ENDPOINT` | `http://localhost:9222` | Port CDP du navigateur |
| `BROWSER_BIN` | _(auto-détecté)_ | Chemin du binaire si non listé dans la registry |
| `CAPTCHA_TIMEOUT_MS` | `120000` | Délai max pour résolution manuelle de captcha |
| `ACTION_TIMEOUT_MS` | `15000` | Timeout par défaut des actions Playwright |

## Structure du projet

```
src/
  config.ts              Parsing de .env + dérivation des slugs Leclerc
  types.ts               Product, CartItem, erreurs custom
  browser/
    session.ts           Singleton de l'attache CDP
    captcha.ts           Détection challenges + attente humaine
    search.ts            Parse du <script> JSON inline de la page recherche
    cart.ts              add/get/set cart via XHR depuis page.evaluate
    checkout.ts          Stub validateOrder (garde-fou confirm=true)
  mcp/
    server.ts            Entrée MCP stdio, schémas Zod
  scripts/
    probe.ts             Sonde diagnostique (jetable, utilisée pendant dev)
scripts/
  launch-chrome.mjs      Lanceur cross-platform du navigateur en CDP debug
```

## Limites connues

- **Pas de checkout automatique**. `validate_order` reste un stub volontaire. La validation finale d'une commande se fait dans la fenêtre Brave, manuellement.
- **Quantités max imposées** par Leclerc sur certains produits (Label Rouge, promos, articles rares — souvent capés à 1 par commande). `set_cart_quantity` renvoie un succès même si le serveur cape — toujours vérifier avec `get_cart` après.
- **Recherche fragile à un refactor Leclerc** : on parse un `<script>` JSON inline de la page de résultats. Si Leclerc change la structure de rendu serveur (peu probable vu l'âge du code ASP.NET, mais possible), `search_products` casse. Code dans `src/browser/search.ts`.
- **DataDome peut serrer la vis** : si un challenge persiste plus de 2 min, la tool fail avec un message clair. Résolvez manuellement et relancez.

## Extension

- **Ajouter un navigateur non-listé** : éditer `REGISTRY` dans `scripts/launch-chrome.mjs` (~3 lignes). PRs bienvenues.
- **Ajouter un tool MCP** : créer la fonction dans `src/browser/`, l'exposer dans `src/mcp/server.ts` avec un schéma Zod.
- **Adapter à un autre drive ASP.NET** (Auchan, Carrefour Drive…) : la structure d'URL et l'inline-script JSON sont probablement différents. La couche `session.ts` et `captcha.ts` reste valable, à réécrire `search.ts` / `cart.ts` selon la cible.

## Sécurité / éthique

`auto-shop` automatise des actions sur ton propre compte. Les CGU de Leclerc peuvent restreindre l'usage d'outils automatisés — l'usage personnel à faible volume reste l'esprit. Le navigateur reste visible : tu vois et tu peux interrompre à tout moment. Aucune validation de commande n'est effectuée sans `confirm=true` explicite, par design.
