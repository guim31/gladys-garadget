# Garadget

Suivez et pilotez vos contrôleurs de porte de garage
[Garadget](https://www.garadget.com/) depuis Gladys, via le cloud Particle
auquel ils se connectent.

> Développée sans le matériel : vos retours sont bienvenus. L'intégration suit
> la documentation de l'API cloud de Particle et le code du firmware Garadget,
> et elle est testée contre un cloud Particle simulé.

## Ce que vous obtenez

Un appareil par Garadget, avec :

- **Porte** : capteur d'ouverture, ouverte ou fermée (arrêtée à mi-course
  compte comme ouverte) ;
- **État de la porte** : ouverte, fermée, en ouverture, en fermeture, arrêtée
  à mi-course, hors ligne ;
- boutons **Ouvrir** et **Fermer**, refusés tant que vous n'autorisez pas les
  commandes ;
- **Réflexion du capteur** (%), **Durée dans cet état** (minutes), **Signal
  Wi-Fi** (0 à 5) et **En ligne**.

Un déclencheur de scène, une action de scène et un widget de tableau de bord
l'accompagnent (Gladys 5.1 ou plus récent).

## Configuration

1. Installez l'intégration : **Intégrations → Installer depuis GitHub**,
   adresse `https://github.com/guim31/gladys-garadget`.
2. Saisissez **soit** un jeton d'accès Particle (conseillé, obligatoire si
   votre compte utilise la double authentification : créez-le avec
   `particle token create --never-expires`), **soit** l'e-mail et le mot de passe de votre
   compte de l'application Garadget (l'application crée un compte Particle).
3. Facultatif : **Portes à afficher**, noms ou identifiants Particle séparés
   par des virgules (vide : tous les Garadget du compte). **Tester la
   connexion** les liste.
4. **Intervalle de rafraîchissement** : 30 secondes par défaut (15 à 3600).
   Chaque lecture coûte une requête par porte au cloud Particle.
5. **Autoriser les commandes** : désactivé par défaut. Une porte de garage peut
   blesser ou laisser entrer : ne l'activez que si vous voulez que Gladys
   l'ouvre et la ferme.
6. Dans **Découverte**, ajoutez vos portes à Gladys. Seules les portes ajoutées
   sont lues.

Les noms des fonctionnalités suivent le réglage **Langue** (français par
défaut) et sont fixés à l'ajout d'une porte.

## Actions

- **Tester la connexion** : se connecte, liste les Garadget du compte avec leur
  identifiant Particle et leur état, et rafraîchit l'onglet Découverte. Un
  jeton refusé, un compte en double authentification ou un compte sans Garadget
  s'affiche en rouge.

## Scènes

- Déclencheur **Porte de garage ouverte trop longtemps** : se déclenche une
  fois par ouverture quand la porte est ouverte (ou arrêtée à mi-course) depuis
  5, 10, 15, 30 minutes, 1, 2 ou 4 heures, la durée choisie. La scène peut lire
  le nom de la porte et les minutes. Une porte déjà ouverte au démarrage de
  l'intégration ne déclenche pas les durées déjà écoulées.
- Action **Ouvrir ou fermer une porte de garage** : envoie la commande à la
  porte choisie. Elle échoue (et la scène continue) tant que **Autoriser les
  commandes** est désactivé.

L'état de la porte est aussi un état d'appareil classique : les scènes « porte
fermée » utilisent le capteur d'ouverture **Porte**.

## Tableau de bord

Widget **Porte de garage** : l'état d'une porte et depuis quand, sa réflexion et
son signal Wi-Fi, et des boutons **Ouvrir** / **Fermer** avec confirmation
quand les commandes sont autorisées. Des réglages masquent les détails ou les
boutons.

## Limites

- Cloud uniquement : les portes sont lues via le cloud Particle, jamais sur le
  réseau local. Sans Internet, Gladys ne voit rien.
- Particle compte les requêtes : 10 000 par tranche de 5 minutes et par adresse
  IP, et Particle déconseille d'interroger trop souvent. Une porte lue toutes
  les 30 secondes, c'est 2 880 requêtes par jour. Sur une réponse 429,
  l'intégration attend (le délai demandé par Particle, sinon cinq minutes).
- Après 10 connexions refusées, Particle bloque l'adresse IP 30 minutes : un
  mot de passe refusé n'est jamais retenté avant un changement de
  configuration.
- **MQTT local** : les firmwares Garadget récents savent aussi parler à un
  broker MQTT (sujets `garadget/<nom>/status`, `garadget/<nom>/command`).
  Cette intégration ne s'en sert pas ; l'intégration MQTT de Gladys peut lire
  ces sujets si vous avez réglé le broker sur le Garadget.
- La « durée dans cet état » vient du Garadget, qui compte en secondes, puis
  minutes, heures et jours : au-delà de deux heures, elle est précise à l'heure.

## Dépannage

- **Particle refuse les identifiants** : vérifiez le jeton, ou l'e-mail et le
  mot de passe, puis enregistrez de nouveau la configuration.
- **Double authentification** : créez un jeton d'accès et utilisez-le à la
  place du mot de passe.
- **Une porte reste hors ligne** : le Garadget n'est pas connecté au cloud
  Particle (Wi-Fi, alimentation). L'application affiche la même chose.
- Les journaux de l'intégration disent quand une porte se déconnecte ou
  revient, et pourquoi Particle a refusé une requête.

Sans lien avec Garadget ni Particle.
