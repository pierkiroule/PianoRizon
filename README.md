# pianOrizon•°

Un piano numérique, huit horizons, trois espaces.

- **Impro** : choisir Velours, Brindilles, Ressac, Brume, Braise, Cristal, Sillage ou Canopée. Doser la présence du milieu et conserver sa prise. Les réponses tonales restent liées aux notes jouées ; leurs niveaux et ceux des matières sont contrôlés.
- **Labo** : importer un son ou capturer dix secondes au microphone. Le paysage devient une boucle avec transition adoucie ou un milieu de grains réactifs. Les horizons personnels restent sur l'appareil.
- **Studio** : trois rendus d'une même prise (Naturel, Horizon, Immersif), préécoutes sur le même passage, écoute intégrale et export WAV stéréo 24 bits / 48 kHz. Les pistes piano, résonances et paysage sont séparées, analysées et équilibrées automatiquement ; le piano garde la priorité dans les passages denses. Validation du niveau intégré, du true peak et de la compatibilité mono.

## Connexion

Brancher un clavier ou piano numérique exposant une entrée MIDI à un navigateur compatible Web MIDI. Autoriser l'accès lors de la première connexion. Toutes les voies MIDI sont acceptées ; aucune commande de changement de programme, Local Control ou loopback n'est envoyée. Le son physique du piano reste indépendant de l'application en Impro.

En Studio, si une sortie MIDI correspond sans ambiguïté au piano connecté et qu'une entrée audio USB identifiable est disponible, la prise est rejouée et capturée sans retour audio, avec les sorties de l'application suspendues. L'application n'utilise jamais le micro comme substitut pour ce rendu. Si le routage est absent, ambigu, silencieux ou saturé, le piano échantillonné KW sert de solution de repli. La source utilisée est indiquée. La capture matérielle peut nécessiter l'autorisation audio du navigateur.

Un piano sans MIDI ne transmet pas les gestes. Certains navigateurs, notamment sur iOS, ne proposent pas Web MIDI. L'USB Audio et sa stéréo dépendent du modèle et du système. Les enregistrements et horizons historiques sont conservés ; la collection d'usine affiche huit horizons.

Les données sont stockées localement (IndexedDB et localStorage). Ne pas effacer les données du site si l'on souhaite conserver ses sons et prises.

## Développement

```sh
npm install
npm test
npm run build
```

Le rendu Vite utilise une banque de piano KW CC0 téléchargée et vérifiée par `scripts/explorer.py` durant le build. Le projet est publié via GitHub Pages.
