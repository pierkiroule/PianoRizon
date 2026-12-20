# pianOrizon•°

**Réveillez l’horizon infini de votre piano numérique.**

Un smartphone. Un câble USB. Un nouvel instrument sensible.

Une intelligence musicale qui écoute votre jeu, s’accorde à vos nuances et sublime vos improvisations en révélant les ressources sonores insoupçonnées de votre piano.

Sans cloud. Sans VST. Sans abonnement.

**Matériel requis** — Piano numérique avec moteur sonore intégré, MIDI USB bidirectionnel et interface audio USB intégrée en lecture et enregistrement. Câble USB de données et appareil compatible Web MIDI. Le profil de référence est le **Yamaha Clavinova CLP-825**. Un port USB MIDI seul ne suffit pas pour capturer le son natif. **Les autres modèles restent à vérifier.**

pianOrizon transforme le piano numérique en un espace d'exploration sonore et visuelle. Un seul pianiste, aucune improvisation autonome. Pas de grille rythmique obligatoire ni de studio multipiste.

## Jouer et enregistrer

Dans Orizons, Enregistrer arme une prise à la première note. Arrêter ouvre Écouter. Chaque prise reste indépendante, dans la limite de 3 minutes par prise et 10 minutes cumulées. Le MIDI standard conserve les notes et le sustain. La sauvegarde JSON inclut aussi les réglages et variations de pédale centrale. Les anciennes prises restent disponibles dans le sélecteur.

Les six instruments de scène utilisent le canal 7 en plus des canaux 2 à 6. Velours colore le toucher doux, Ressac répond au dernier geste, Prisme souligne le sommet accentué, Éclipse prolonge la basse, Floraison suit une touche tenue et Sillage ponctue le détaché. Les profils historiques restent disponibles pour relire les sauvegardes. Le Labo conserve son moteur de recettes.

Connecter le CLP-825 via USB TO HOST. Si le navigateur a déjà accordé Web MIDI, la détection démarre automatiquement ; sinon, un clic sur Connecter suffit. L’application sélectionne une paire Yamaha non ambiguë, ouvre les ports, envoie Local Control OFF (CC122 sur canal 1), puis configure le moteur natif. Elle tente Local Control ON à la fermeture normale ; après arrachement du câble, réactiver Local Control manuellement si nécessaire (DEMO/SONG + PIANO/VOICE, B3). CC122 est reconnu dans la table MIDI officielle, mais son exécution n’est pas acquittée. Les cas de ports multiples ou génériques nécessitent une sélection manuelle. Le clavier transmet sur le canal 1 et les autres canaux d'entrée sont ignorés. Le moteur matériel rejoue les notes sur les canaux 2 (CFX original), 3 (Orizon), 4 (cordes), 5 (échos), 6 (deuxième timbre hybride). La pédale centrale CC66 pilote un oscillateur à maintien : le mix oscille progressivement entre Original et Orizon pendant l’appui, se fige au relâchement et reprend au même endroit en sens inverse au prochain appui (logique Pianobasique : courbe progressive, durée aller par défaut 8 s, réglable de 2 à 20 s). L'oscillateur continu à l'écran utilise le même moteur et la même durée. La pédale forte CC64 transmet le sustain. Aucun clavier virtuel, aucun synthétiseur logiciel, aucune entrée audio ouverte pendant le jeu. Ne pas utiliser d'autres apps sur ces canaux.

## Produire une édition

Dans Éditions, l'entrée audio USB identifiable est présélectionnée automatiquement. Si le navigateur masque les noms des entrées, une autorisation audio explicite ouvre puis ferme aussitôt un flux de découverte sans lecture ni enregistrement. En cas d'ambiguïté, choisir l'entrée USB manuellement. Le Studio propose deux fichiers indépendants, MIDI et WAV d’ambiance, sans capture. Pour le rendu matériel, suspendre toute écoute directe externe. Le loopback désactivé reste préférable si disponible. Le collecteur AudioWorklet n’a aucun port de sortie. Le MIDI est rejoué en temps réel. Après la capture, toutes les pistes d’entrée sont fermées. Quatre profils de mastering (Naturel, Velours, Horizon, Intime), chaleur, clarté, espace, largeur stéréo, compression et niveau RMS cible sont calculés dans un OfflineAudioContext. Le master est limité à −1,5 dBFS en crête échantillonnée (pas une mesure true peak ou LUFS). L’original est conservé intact. La préécoute A/B utilise uniquement un tampon audio fini en lecture, sans entrée USB ni MIDI ; les exports réutilisent le master calculé. Un changement de réglage demande un nouveau calcul. Les fichiers restent en mémoire ; télécharger avant de fermer ou modifier l'œuvre. Une capture arrivant à pleine échelle doit être refaite à niveau inférieur. Un retour externe ou les sons d’autres applications peuvent encore perturber la prise.

Limite actuelle de capture : trois minutes. Le WAV encode les échantillons réellement fournis par le navigateur en PCM 24 bits sans prétendre augmenter la résolution native. Le MP3 est produit par un worker séparé à 320 kb/s, aux fréquences prises en charge. La vidéo portrait est produite séparément avec MediaRecorder et une nouvelle sculpture synchronisée sur le master ; le rendu n'est pas une reproduction visuelle pixel pour pixel du live. La qualité et la disponibilité de WebMIDI, USB Audio, des encodeurs et la latence doivent être validées sur le matériel cible.

## Construction

Node 24. npm install, npm run dev. npm run build effectue les tests, prépare l'encodeur MP3, puis compile Vite. Déploiement GitHub Actions / Pages.

- [Documentation MIDI Yamaha CLP-825 (août 2024)](https://jp.yamaha.com/files/download/other_assets/6/2308726/CLP-825_midi_reference_En_A0.pdf). 
- MP3 : @breezystack/lamejs 1.2.7 (LGPL-3.0), module non modifié servi séparément avec notices et source dans vendor/. Wrapper public/mp3.worker.js LGPL-3.0-only. Vérifier la provenance et les obligations de distribution avant commercialisation.
- Déploiement : https://pierkiroule.github.io/PianoRizon/
- Aucun compte, serveur d'enregistrement ni garantie de fonctionnement hors ligne.

Version 0.16.0 — alpha. Le test USB-MIDI / Audio sur le CLP-825 et les exports sur les différents navigateurs restent nécessaires avant une sortie commerciale.


## Écoute expressive locale

Le jeu direct et les démos MIDI partagent le même moteur. Les 32 dernières attaques groupées servent à situer le toucher. Le moteur compare aussi les quatre dernières intensités. Les réponses se font plus discrètes dans les passages denses et sous une pédale très chargée. Archipel et Pulsar rapprochent leurs intervalles de la pulsation quand elle est régulière. Vestige laisse passer une fin de phrase très diminuée.

Les réponses brèves utilisent les hauteurs jouées ou leurs octaves. Elles se retirent à la reprise et évitent de renforcer les frottements de demi-ton avec les notes qui résonnent encore. Le moteur ne corrige jamais les notes du pianiste. Ces règles ne déduisent aucune émotion personnelle. Les fichiers sonores et les harmonisations explicitement programmées dans le Labo restent indépendants.

## Acoustic Studio V2 (beta)

See [architecture and hardware validation](docs/ACOUSTIC-V2.md). This branch is not a production deployment.
