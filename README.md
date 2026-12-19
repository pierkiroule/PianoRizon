# pianOrizon•°

Un piano numérique, un paysage sonore, trois espaces.

- **Impro** : choisir un horizon, doser sa présence, improviser et conserver une prise. La pédale centrale (CC66, si disponible) fait évoluer la présence.
- **Labo** : choisir une couleur de piano, importer un son ou capturer dix secondes au microphone. Le paysage devient une boucle avec transition adoucie ou un milieu de grains réactifs. Les horizons personnels restent sur l'appareil.
- **Studio** : écouter ou exporter les prises en WAV stéréo 24 bits. Le rendu des nouvelles prises utilise le piano échantillonné KW, une image gauche/droite par registre, les résonances et le paysage, puis un mastering automatique.

## Connexion

Brancher un clavier ou piano numérique exposant une entrée MIDI à un navigateur compatible Web MIDI (USB, ou une interface MIDI reconnue par le système). Autoriser l'accès lors de la première connexion. Toutes les voies MIDI sont acceptées ; aucune sortie MIDI, commande Local Control, modification de programme ou configuration de boucle audio n'est envoyée. Le son physique du piano reste indépendant de l'application.

Le moteur restitue les nuances des notes et la pédale via le piano de studio au moment du rendu, pas l'audio exact du piano physique. Les anciennes captures audio conservées restent utilisables. Il n'y a pas de retour micro : le micro ne sert qu'à capturer des paysages et la sortie web est suspendue pendant cette opération. La compatibilité dépend du navigateur et de l'interface : certains iPhone/iPad/navigateurs ne proposent pas Web MIDI ; un piano sans MIDI ne transmet pas les gestes. Les touches de préécoute à l'écran restent disponibles.

Les données sont stockées localement (IndexedDB et localStorage). Ne pas effacer les données du site si l'on souhaite conserver ses sons et prises.

## Développement

```sh
npm install
npm test
npm run build
```

Le rendu Vite utilise une banque de piano KW CC0 téléchargée et vérifiée par `scripts/explorer.py` durant le build. Le projet est publié via GitHub Pages. Les anciens modules de traitement, tests et formats de prises restent présents pour la compatibilité des données, mais l'interface active ne les charge plus.
