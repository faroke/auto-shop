---
name: setup
description: Initialise auto-shop pour un nouvel utilisateur — installe les dépendances, configure .env, valide la détection du navigateur, et enregistre le MCP server dans Claude Code. À utiliser après un git clone fraîchement réalisé.
---

# auto-shop setup

Tu pilotes un setup interactif. Travaille étape par étape, vérifie chaque résultat avant d'enchaîner, et utilise `AskUserQuestion` quand tu as besoin d'une info que l'utilisateur seul peut fournir.

## 1. Vérifier Node

Lance `node --version`. Attendu : ≥ v20. Si plus ancien, dis-le clairement et arrête — l'utilisateur doit mettre à jour avant de continuer.

## 2. Installer les dépendances

Si `node_modules/` n'existe pas, lance `npm install`. Sinon saute cette étape.

## 3. Configurer .env

Si `.env` n'existe pas, copie depuis `.env.example`.

Lis `.env` et vérifie que `LECLERC_DRIVE_URL` est renseigné. Si vide, demande à l'utilisateur via `AskUserQuestion` :

> "Donne-moi l'URL d'accueil de ton drive Leclerc. Format attendu : `https://fdN-courses.leclercdrive.fr/magasin-XXX-YYY-ville.aspx`. Tu la trouves en allant sur leclercdrive.fr et en choisissant ton magasin habituel — elle est dans la barre d'adresse."

Édite `.env` avec la valeur fournie.

## 4. Valider la détection du navigateur

Lance `node scripts/launch-chrome.mjs` avec un timeout court (~2s) — tu veux juste voir la ligne "Lancement de X..." pour savoir quel binaire est détecté. Tue le process ensuite.

- Si un navigateur est détecté → OK, passer à l'étape 5.
- Si "Aucun navigateur trouvé" → demander à l'utilisateur via `AskUserQuestion` quel browser Chromium il a installé et où, puis lui dire d'ajouter `BROWSER_BIN=/chemin/vers/binaire` dans `.env`.

## 5. Demander à l'utilisateur de lancer le navigateur

Donne cette instruction explicite :

> "Ouvre un nouveau terminal dans ce dossier et lance `npm run launch-chrome`. Une fenêtre Brave/Chrome va s'ouvrir. Va sur leclercdrive.fr, choisis ton drive, et connecte-toi. **Garde cette fenêtre ouverte** tant que tu utilises le MCP. Dis-moi quand c'est fait."

Attends sa confirmation avant la suite.

## 6. Enregistrer le MCP server dans Claude Code

Construis le chemin absolu vers le binaire `tsx` :
- Sur Windows : `<projectRoot>\node_modules\.bin\tsx.cmd`
- Ailleurs : `<projectRoot>/node_modules/.bin/tsx`

Et le chemin absolu vers `src/mcp/server.ts`.

Édite `~/.claude.json` (ou `%USERPROFILE%\.claude.json` sous Windows) pour ajouter dans la section `projects` correspondant à ce répertoire :

```json
"mcpServers": {
  "auto-shop": {
    "type": "stdio",
    "command": "<chemin-absolu-tsx>",
    "args": ["<chemin-absolu-src/mcp/server.ts>"],
    "env": {}
  }
}
```

Préfère éditer directement le fichier plutôt que d'utiliser `claude mcp add-json` — le CLI a des problèmes de quoting sur certains shells (PowerShell mange le `--`).

## 7. Vérifier la connexion

Lance `claude mcp list`. Attendu : ligne `auto-shop: ... - ✓ Connected`. Si "Failed to connect" : vérifier que les chemins absolus sont corrects et que `tsx.cmd`/`tsx` existe.

## 8. Test fonctionnel final

Dis à l'utilisateur :

> "Relance Claude Code (ou tape `/mcp` pour reload), puis demande-moi de chercher du lait. Si tu vois une liste avec ids et prix, tout marche."

## Cas d'échec récurrents

- **search retourne `[]`** : l'utilisateur n'est pas connecté à Leclerc dans la fenêtre Brave, OU l'URL `LECLERC_DRIVE_URL` est fausse, OU la fenêtre Brave attachée au MCP n'est pas celle où il s'est connecté.
- **HTTP 403 (DataDome)** : ne JAMAIS contourner. La cause est typiquement qu'on n'utilise pas la fenêtre lancée par `npm run launch-chrome` (les headers d'empreinte sont essentiels).
- **MCP "Failed to connect"** : 9 fois sur 10, chemin de `tsx.cmd` mal escapé ou `npm install` pas fait.
