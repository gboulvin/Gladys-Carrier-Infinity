# Carrier Infinity

Pilotez depuis Gladys vos thermostats **Carrier Infinity**, **Bryant
Evolution** et les autres thermostats du compte cloud Carrier « Infinity /
Côr » : températures, consignes, mode du système, préréglages, ventilation,
mode Vacances et durée de vie restante du filtre.

L'intégration dialogue avec le **cloud Carrier** (le service derrière les
applications mobiles Carrier et Bryant) : elle a besoin d'une connexion
internet et de votre compte Carrier. Carrier commercialise ces systèmes aux
**États-Unis et au Canada** ; ils n'ont pas d'API locale.

## Avant de commencer

- Votre thermostat (par exemple le SYSTXCCWIC01-B) fonctionne dans
  l'application mobile Carrier ou Bryant.
- Vous connaissez l'e-mail et le mot de passe de ce compte. Un compte dédié,
  partagé depuis l'application, fonctionne aussi.
- Gladys 5.3 ou plus récent.

## Configuration

1. Ouvrez l'onglet **Configuration** de l'intégration.
2. Saisissez l'**e-mail** et le **mot de passe** de votre compte Carrier.
3. Ajustez si besoin :
   - **Intervalle de rafraîchissement** — fréquence de lecture du cloud
     Carrier (2 minutes par défaut, 1 minute minimum). Une seule requête lit
     tout le compte.
   - **Changements faits depuis Gladys** — une consigne ou un préréglage
     changé depuis Gladys maintient la zone **jusqu'à la reprise du
     programme** (par défaut) ou **jusqu'à la prochaine activité du
     programme**, comme le thermostat.
   - **Seuil d'alerte du filtre** — vie restante du filtre (%) sous laquelle
     le déclencheur de scène _Filtre bientôt usé_ se déclenche (10 % par
     défaut).
4. Enregistrez, puis cliquez sur **Tester la connexion Carrier** : le nombre
   de systèmes et de zones trouvés s'affiche.
5. Ouvrez l'onglet **Découverte** et ajoutez les appareils.

## Appareils

Pour chaque système Carrier, vous obtenez :

- un appareil **système** : température extérieure, vie restante du filtre
  (et du tampon d'humidificateur et de la lampe UV s'ils sont installés), et
  l'interrupteur **Vacances** ;
- un appareil **zone** par zone active, affiché comme un thermostat :
  - température et humidité de la zone ;
  - **consignes de chauffage** et **de refroidissement** — en changer une
    écrit l'activité _Manuel_ et y maintient la zone, comme le fait le
    thermostat. La consigne de refroidissement reste au-dessus de celle de
    chauffage ;
  - **mode du système** (arrêt, chauffage, climatisation, auto) — commun à
    tout le système : il change toutes les zones. Le mode ventilation seule
    se lit comme arrêt ;
  - **état de fonctionnement** — au repos, chauffe ou refroidit en ce moment ;
  - **préréglage** — _Programme_ (suivre le programme), _Maison_, _Absent_
    ou _Nuit_. Les maintiens _Réveil_ et _Manuel_ n'ont pas d'équivalent dans
    Gladys : le widget les affiche ;
  - **vitesse de ventilation** — auto, faible, moyenne ou forte, pour
    l'activité en cours.

Les consignes sont dans l'unité de votre thermostat (°F ou °C).

## Actions

- **Tester la connexion Carrier** — lit le compte et affiche ce qui a été
  trouvé, ou la raison de l'échec.
- **Reprendre le programme de toutes les zones** — annule tous les maintiens.

## Scènes

L'intégration ajoute ses propres cartes à l'éditeur de scènes, dans la
catégorie **Intégrations**.

Déclencheurs :

- **Une zone commence ou arrête de chauffer/refroidir** — filtrable sur une
  zone et sur le nouvel état (chauffe, refroidit, au repos). Variables :
  `state`, `zone`, `temperature`.
- **Le système Carrier se déconnecte ou se reconnecte** — le thermostat a
  perdu ou retrouvé sa connexion au cloud Carrier. Variables : `status`,
  `system`.
- **Filtre bientôt usé** — la vie restante du filtre est passée sous le seuil
  de la configuration. Variables : `remaining`, `system`.

Actions :

- **Changer l'activité d'une zone** — maintenir Maison, Absent, Nuit, Réveil
  ou Manuel, ou reprendre le programme.
- **Régler les consignes d'une zone** — consigne de chauffage et/ou de
  refroidissement, puis maintien Manuel. Renvoie les consignes réellement
  appliquées.
- **Régler la ventilation d'une zone** — auto, faible, moyenne, forte.
- **Changer le mode du système** — arrêt, chauffage, climatisation, auto ou
  ventilation seule.
- **Activer ou désactiver Vacances** — avec les dates et consignes
  enregistrées dans le thermostat.
- **Reprendre tous les programmes** — renvoie le nombre de zones reprises.

Chaque action renvoie `applied` : faux quand l'appareil choisi ne convient pas
(un système là où une zone est attendue, un appareil retiré du compte).

## Tableau de bord

- **Vue d'ensemble Carrier** — températures en direct des premières zones et
  de l'extérieur, connexion, mode, Vacances, vie du filtre et ce que fait
  chaque zone, avec les boutons **Actualiser** et **Reprendre programmes**.
- **Zone Carrier** — choisissez une zone dans les réglages du widget :
  température et humidité en direct, consignes, activité, équipement, mode,
  ventilation, et les boutons **Maison**, **Absent**, **Nuit** et
  **Programme**.

## Limites

- Cloud uniquement : si le cloud Carrier ou votre connexion internet est en
  panne, Gladys ne peut ni lire ni piloter le thermostat.
- Les changements passent par le cloud Carrier et atteignent le thermostat
  après quelques secondes ; l'intégration relit le compte 20 secondes après
  une commande.
- Les rapports d'énergie et l'éditeur du programme hebdomadaire de
  l'application Carrier ne sont pas disponibles dans Gladys.
- L'API Carrier n'est pas publique : Carrier peut la modifier sans préavis.

## Dépannage

- **« Carrier a refusé l'e-mail ou le mot de passe »** — vérifiez-les dans
  l'application Carrier, puis dans la configuration.
- **« Le cloud Carrier est injoignable »** — temporaire : l'intégration
  réessaie à chaque intervalle de rafraîchissement.
- L'intégration journalise tout ce qu'elle fait (jamais votre mot de passe) :
  consultez les logs de l'intégration depuis Gladys, avec `LOG_LEVEL=debug`
  pour le détail.

Merci aux projets [ha_carrier](https://github.com/dahlb/ha_carrier) et
[carrier_api](https://github.com/dahlb/carrier_api), qui ont documenté le
protocole du cloud Carrier.
