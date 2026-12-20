# pianOrizon•° — Lutherie transnumériste

**Un smartphone. Un câble USB. Votre piano devient plus vivant.**

Donnez une âme à votre piano numérique. Un seul instrument natif, que l'on enrichit
sans ajouter de notes : matière, geste, présence, espace et milieu.

## Trois espaces
- **Piano :** connexion MIDI, choix des O•°, sensibilité à la pédale centrale,
  animation audioreactive, enregistrement MIDI.
- **Atelier :** feutre, corps/résonances, intimité mécanique, largeur et distance
  des microphones virtuels, type de salle et réverbération, environnement et niveau.
  Huit signatures acoustiques modifiables, sauvegarde et partage des O•°.
- **Studio :** capture USB isolée, production HD automatique, préécoute,
  export WAV PCM 24 bits / MP3 / vidéo et pistes de travail indépendantes.

Les outils créatifs (arpégiateur, chorus, delay, looper, séquenceur et chopper)
ne sont plus disponibles dans le nouvel Atelier. Les anciens formats de prises
et leurs moteurs de relecture restent disponibles pour compatibilité. Les moteurs
historiques et leurs banques sont chargés à la demande lors de la relecture ;
les écrans du looper, du séquenceur, du morphing instrumental et le faux compte
ont été retirés. Les paysages intégrés et importés partagent un seul espace.

## Architecture sonore
- Yamaha CFX natif : une seule attaque MIDI par touche, sur le canal 2.
- Résonances : 16 extraits sans attaque, issus du piano droit FreePats (CC0),
  positionnés suivant le registre et sensibles au sustain.
- Mécanique : six bruits de relâchement et deux bruits de pédale du Salamander
  Grand Piano v3, Alexander Holm, Yamaha C5, CC BY 3.0
  ([sources et modifications](src/vivarium/SOURCES.md)).
  Les transitoires d'appui sont dérivés de ces enregistrements filtrés ;
  ce ne sont pas des enregistrements d'appuis de touches distincts.
- Espaces : cinq réponses impulsionnelles stéréo procédurales, avec premières
  réflexions et décroissance propres à chaque lieu. En live, elles traitent
  les enrichissements numériques ; le piano natif reçoit un niveau de
  réverbération MIDI adapté. À l'export, une réverbération diffuse additionnelle
  est calculée sur la capture USB du piano, sans copie directe.
- Milieux : vinyle, pluie, mer, forêt/vent, cheminée générés localement en stéréo.
  Import WAV/MP3 possible pour de véritables enregistrements. Le paysage
  démarre au premier geste et ne crée aucune note.
- Pendant la capture USB, la sortie numérique est suspendue ; les couches
  sont reconstruites hors ligne à partir des événements MIDI après fermeture
  de l'entrée. Les captures graves/médiums/aigus sont alignées et utilisées
  pour enrichir uniquement le signal latéral. La mécanique et les résonances
  sont exportables séparément. Équilibre RMS commun et garde de phase limitent
  les couches (salle, résonances, mécanique) avant la finition HD automatique.

## Matériel
Profil de référence : **Yamaha Clavinova CLP-825**, MIDI USB bidirectionnel et
interface audio USB intégrée. Le navigateur doit prendre en charge Web MIDI
et le téléphone doit pouvoir fonctionner en hôte USB. La sortie audio du
système doit être le piano pour entendre les couches numériques sur celui-ci.
Le moteur tente Local Control OFF à la connexion et ON lors de la fermeture.
En cas de débranchement brutal : DEMO/SONG + PIANO/VOICE, B3 sur le CLP-825.
La liaison MIDI seule permet le jeu, mais l'export natif nécessite USB Audio.

Le mode démo emploie le piano logiciel FreePats, pas le moteur Yamaha.
Les mesures de latence, le niveau de la sortie physique, le timbre et la qualité
sonore perçue nécessitent encore un essai sur le CLP-825 / Android.
La convolution procédurale ne prétend pas reproduire une salle réelle.

## Construction
Node 24. `npm install`, `npm run dev`, `npm test`, `npm run build`.
Le build vérifie et réutilise la banque FreePats des démos (première génération : 7z et accès réseau), l'encodeur MP3
et le service worker. La version web publiée est issue de `main` via GitHub Pages.
Les mises à jour PWA attendent une action explicite hors prise ou transport.

- [Architecture V2 et validation matérielle](docs/ACOUSTIC-V2.md)
- [MIDI Yamaha CLP-825](https://jp.yamaha.com/files/download/other_assets/6/2308726/CLP-825_midi_reference_En_A0.pdf)
- MP3 : @breezystack/lamejs 1.2.7 (LGPL-3.0), worker séparé avec notices et source.
