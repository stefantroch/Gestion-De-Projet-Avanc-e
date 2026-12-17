# Grafana k6 : le load testing en direct

Ce dépôt sert à découvrir [Grafana k6](https://grafana.com/docs/k6/latest/), un outil open source de **tests de charge** (*load testing*).
L'idée : simuler des dizaines ou des centaines d'utilisateurs qui utilisent une application en même temps, et mesurer comment elle réagit.

Tout tourne **en local** dans Docker. Il n'y a ni compte ni Grafana Cloud à créer.

- 🍕 **QuickPizza** : une petite application web de démo fournie par Grafana. C'est elle qu'on va « attaquer ».
- 📊 **Le dashboard** : une page web avec 4 boutons. Chaque bouton lance un test k6, et les résultats s'affichent en direct.

![Le dashboard pendant un stress test : 4 boutons, chiffres clés, courbes en direct, code du script](docs/dashboard.png)

## Sommaire

1. [Installation](#1-installation)
2. [Comment ça marche](#2-comment-ça-marche)
3. [Le vocabulaire du load testing](#3-le-vocabulaire-du-load-testing)
4. [Lire le dashboard](#4-lire-le-dashboard)
5. [Les 4 tests et comment les interpréter](#5-les-4-tests-et-comment-les-interpréter)
6. [Checks, thresholds et code de sortie](#6-checks-thresholds-et-code-de-sortie)
7. [Modifier ou ajouter un test](#7-modifier-ou-ajouter-un-test)
8. [Lancer k6 en ligne de commande](#8-lancer-k6-en-ligne-de-commande)
9. [Dépannage](#9-dépannage)
10. [Pour aller plus loin](#10-pour-aller-plus-loin)

---

## 1. Installation

### Prérequis

| Outil | Pourquoi | Installation |
|---|---|---|
| **Docker Desktop** (ou Docker Engine + Compose) | fait tourner l'appli et k6 | [docker.com](https://www.docker.com/products/docker-desktop/) (sous Windows, activer WSL 2) |
| **Git** | récupérer le projet | [git-scm.com](https://git-scm.com/) |
| Un navigateur | afficher le dashboard | n'importe lequel |

Il n'est **pas** nécessaire d'installer k6 ni Node.js : ils sont inclus dans l'image Docker du dashboard.

### Étape 1 : faire un fork

Un *fork*, c'est **ta propre copie** du dépôt sur ton compte GitHub. Tu peux la modifier librement sans toucher à l'original.

1. Ouvre le dépôt sur GitHub : <https://github.com/stefantroch/Gestion-De-Projet-Avanc-e>
2. Clique sur **Fork** (en haut à droite), puis sur **Create fork**.
3. Tu as maintenant `https://github.com/<ton-compte>/Gestion-De-Projet-Avanc-e`.

### Étape 2 : cloner ton fork

```bash
git clone https://github.com/<ton-compte>/Gestion-De-Projet-Avanc-e.git
cd Gestion-De-Projet-Avanc-e
```

### Étape 3 : tout démarrer

Vérifie que Docker Desktop est lancé, puis :

```bash
docker compose up -d --build
```

Le premier lancement télécharge les images, ce qui prend 1 à 2 minutes. Ensuite, ouvre :

| Adresse | Ce que c'est |
|---|---|
| <http://localhost:4000> | **le dashboard de démo** |
| <http://localhost:3333> | QuickPizza, l'application testée (clique sur « Pizza, please! ») |

Pour tout arrêter :

```bash
docker compose down
```

### Alternative : GitHub Codespaces (rien à installer)

Sur ton fork : **Code → Codespaces → Create codespace on main**. Dans le terminal du Codespace, lance `docker compose up -d --build`, puis ouvre l'onglet **Ports** et clique sur le port **4000**.

---

## 2. Comment ça marche

```mermaid
flowchart LR
    A[🌐 Navigateur<br/>localhost:4000] -- "clic sur un bouton" --> B[📊 Dashboard<br/>Node.js]
    B -- "lance k6 run demo/xxx.js" --> C[⚙️ k6]
    C -- "requêtes HTTP<br/>(des centaines/s)" --> D[🍕 QuickPizza<br/>localhost:3333]
    C -- "métriques (JSON)" --> B
    B -- "agrégats chaque seconde<br/>(Server-Sent Events)" --> A
```

1. Tu cliques sur un bouton : le serveur lance `k6 run` avec le script choisi dans [`demo/`](demo/).
2. k6 crée des **utilisateurs virtuels** qui envoient des requêtes à QuickPizza.
3. Pour chaque requête, k6 écrit une mesure : durée, statut, etc.
4. Le serveur regroupe ces mesures **par seconde** et les envoie à la page, qui met à jour les courbes.
5. À la fin, k6 affiche son **résumé** et un **code de sortie** qui dit si le test est réussi.

> Les courbes ont environ 2 secondes de retard. C'est voulu : on attend que chaque seconde soit complète avant de l'afficher.

### Anatomie d'un script k6

Un script k6, c'est du JavaScript en 3 parties :

```javascript
import http from 'k6/http';
import { check, sleep } from 'k6';

// 1. LA CONFIGURATION : combien d'utilisateurs, combien de temps, quels critères de réussite
export const options = {
  vus: 1,
  duration: '10s',
  thresholds: {
    http_req_failed: ['rate<0.01'],   // moins de 1 % d'erreurs
    http_req_duration: ['p(95)<500'], // p95 sous 500 ms
  },
};

// 2. LE SCÉNARIO : ce que fait CHAQUE utilisateur virtuel, en boucle, jusqu'à la fin du test
export default function () {
  const res = http.get('http://localhost:3333');

  // 3. LES VÉRIFICATIONS : la réponse est-elle correcte ?
  check(res, { 'statut 200': (r) => r.status === 200 });

  sleep(1); // l'utilisateur "réfléchit" 1 seconde avant de recommencer
}
```

---

## 3. Le vocabulaire du load testing

### Les paramètres d'un test (ce que **tu** choisis)

| Terme | Signification | Exemple |
|---|---|---|
| **VU** (*Virtual User*) | un utilisateur simulé. Chaque VU exécute la fonction `default` en boucle. | `vus: 20` = 20 utilisateurs en parallèle |
| **Itération** | un passage complet dans la fonction `default` | 1 itération = « accueil puis commande d'une pizza » |
| **duration** | la durée du test (avec un nombre fixe de VUs) | `duration: '10s'` |
| **stages** | des paliers : k6 fait évoluer le nombre de VUs progressivement | `{ duration: '10s', target: 50 }` = passer à 50 VUs en 10 s |
| **sleep** (*think time*) | la pause entre deux actions. Un vrai humain ne clique pas en continu. | `sleep(1)` |
| **check** | une vérification sur une réponse. Elle **n'arrête pas** le test. | `r.status === 200` |
| **threshold** | un critère de réussite **global**. Il décide si le test passe ou échoue. | `p(95)<500` |

### Les mesures (ce que **k6** te renvoie)

| Métrique k6 | Sur le dashboard | Signification |
|---|---|---|
| `vus` | Utilisateurs virtuels | nombre de VUs actifs à cet instant |
| `http_reqs` | Débit (req/s) | nombre de requêtes envoyées par seconde (*throughput*) |
| `http_req_duration` | Temps de réponse | temps entre l'envoi de la requête et la réception complète de la réponse (*latence*) |
| `http_req_failed` | Taux d'erreur | part des requêtes en échec : statut HTTP ≥ 400 ou erreur réseau (timeout, connexion refusée) |
| `checks` | (résumé k6) | pourcentage de checks réussis |
| `iterations` | (résumé k6) | nombre de fois où la fonction `default` a été exécutée |

### Moyenne, médiane, p95, p99, max : pourquoi le p95 ?

Imagine qu'on **trie toutes les requêtes** de la plus rapide à la plus lente :

```
 rapide ◄──────────────────────────────────────────────────────► lente
 │ min │        │ med (p50) │                 │ p95 │  │ p99 │ │ max │
        50 % des requêtes        95 % des requêtes      99 %
        sont plus rapides        sont plus rapides
```

| Statistique | Lecture | Ce qu'elle dit |
|---|---|---|
| **avg** (moyenne) | somme ÷ nombre | ⚠️ trompeuse : quelques requêtes très lentes ou très rapides la tirent dans un sens |
| **med** (médiane, p50) | 50 % des requêtes sont plus rapides | l'expérience d'un utilisateur « typique » |
| **p90 / p95** | 90 % / 95 % des requêtes sont plus rapides | l'expérience des utilisateurs **les moins chanceux**. C'est la valeur qu'on surveille. |
| **p99** | 99 % des requêtes sont plus rapides | le « pire cas normal » : 1 requête sur 100 est plus lente |
| **max** | la requête la plus lente | souvent un accident isolé, peu fiable seul |

**p95 = 500 ms** veut dire : *« 95 % des utilisateurs ont eu leur réponse en moins de 500 ms ; 1 sur 20 a attendu plus longtemps. »*

**Exemple réel tiré du load test** de ce dépôt :

```
http_req_duration: avg=38.85ms  med=11ms  p(95)=117.48ms  max=175.32ms
```

La moyenne (39 ms) ne correspond à **aucune** requête réelle. Le script fait deux appels : la page d'accueil, très rapide (~1 ms), et la commande d'une pizza, plus lente (~100 ms). La médiane voit surtout la page d'accueil, le p95 voit les pizzas. **Une moyenne cache la réalité, les percentiles la montrent.**

### La relation entre VUs, temps de réponse et débit

Une règle simple permet de **prévoir** le débit :

```
débit (itérations/s) ≈ nombre de VUs ÷ durée d'une itération
durée d'une itération = temps de réponse + sleep
```

- **Load test** : 20 VUs, une itération ≈ 1 s de `sleep` + ~0,05 s de réponse.
  20 ÷ 1,05 ≈ 19 itérations/s × 2 requêtes ≈ **38 req/s**. C'est exactement ce que montre le dashboard.
- **Stress test à 300 VUs** : 300 ÷ (0,5 s + 0,06 s) ≈ 535 req/s en théorie… mais on n'en mesure qu'environ **140**.

👉 Quand **les VUs augmentent mais le débit n'augmente plus**, et que **les temps de réponse grimpent**, le serveur est **saturé**. Les requêtes font la file d'attente. C'est exactement ce qu'on cherche à repérer.

---

## 4. Lire le dashboard

La page se lit de haut en bas, en 3 étapes.

### ① Choisis un test

Un bouton par script présent dans [`demo/`](demo/). Le bouton du test en cours est entouré en violet. **■ Arrêter** stoppe le test proprement, comme un Ctrl+C.

À la fin, un message donne le verdict :

| Message | Code de sortie k6 | Signification |
|---|---|---|
| ✅ Réussi | `0` | tous les thresholds sont respectés |
| ❌ Échec | `99` | au moins un threshold est dépassé : une pipeline CI serait **rouge** |
| ⏹ Interrompu | `105` | test arrêté avant la fin (bouton Arrêter) |

### ② Observe en direct

**Les 5 chiffres clés** (valeurs de la dernière seconde) :

| Tuile | Question à se poser |
|---|---|
| Utilisateurs virtuels | Combien de personnes simule-t-on **maintenant** ? |
| Débit (req/s) | Combien de requêtes le serveur traite-t-il par seconde ? |
| Temps de réponse p95 | Combien de temps attendent les 5 % d'utilisateurs les plus mal servis ? |
| Erreurs (%) | Quelle part des requêtes échoue ? Avec ⚠, le nombre d'échecs de la seconde. |
| Requêtes envoyées | Combien de requêtes au total depuis le début ? |

**Les 4 courbes**, à lire **ensemble**, avec le même axe du temps :

| Courbe | Ce qu'on y voit |
|---|---|
| Utilisateurs virtuels | le **profil de charge** voulu par le script (paliers, montées, pics) |
| Requêtes par seconde | ce que le serveur **arrive réellement** à traiter |
| Temps de réponse (moyenne + p95) | la **qualité de service** : l'écart entre les deux courbes montre l'irrégularité |
| Taux d'erreur | le moment où le serveur **commence à refuser** du travail |

**Lecture type :** quand la courbe des VUs monte, celle des req/s doit suivre.
- Si req/s suit et que la latence reste plate, tout va bien ✅
- Si req/s plafonne pendant que la latence monte, le serveur est saturé ⚠️
- Si en plus des erreurs apparaissent, on a atteint le point de rupture ❌

### ③ Comprends ce qui s'est passé

- **Le script** : le code exact qui vient d'être lancé. Compare les `stages` à la courbe des VUs !
- **Sortie de k6** : le résumé officiel de k6 à la fin du test. Il commence par la section **THRESHOLDS** (✓ ou ✗ pour chaque critère), puis donne toutes les statistiques (`avg`, `min`, `med`, `max`, `p(90)`, `p(95)`).

---

## 5. Les 4 tests et comment les interpréter

Chaque type de test répond à **une question différente**.

```
Nombre de VUs au cours du temps :

Smoke    ▁▁▁▁▁▁▁▁▁▁            1 utilisateur, constant
Load     ▁▃▅▅▅▅▅▅▅▅▅▃▁         montée, palier stable, descente
Stress   ▂▂▂▂▄▄▄▄██████▁       paliers de plus en plus hauts
Spike    ▁████████▁            pic brutal, puis retour au calme
```

> Les chiffres ci-dessous ont été mesurés sur un laptop. **Les tiens seront différents** : ils dépendent de la puissance de ta machine. C'est normal, et intéressant à comparer entre vous.

### Test 1 : Smoke test 💨

**Question :** *Est-ce que le script et l'application fonctionnent ?*

| Paramètre | Valeur |
|---|---|
| VUs | 1 |
| Durée | 10 s |
| Scénario | `GET /` puis `sleep(1)` |
| Thresholds | erreurs < 1 %, p95 < 500 ms |

**Résultat attendu :** ✅ environ 10 requêtes (1 par seconde à cause du `sleep(1)`), p95 de quelques millisecondes, 0 erreur.

**Interprétation :**
- C'est un **contrôle de santé**, pas un test de performance. On le lance **toujours en premier**.
- S'il échoue, inutile d'aller plus loin : le problème vient du script (mauvaise URL, mauvais check) ou de l'application (pas démarrée), pas de la charge.
- C'est aussi le test idéal pour la **CI** : rapide et léger. Voir [`.github/workflows/k6.yaml`](.github/workflows/k6.yaml).

**Pour réfléchir :** pourquoi exactement ~10 requêtes en 10 s ? Que se passe-t-il si on retire `sleep(1)` ?

### Test 2 : Load test 📈

**Question :** *L'application tient-elle la charge **normale** attendue ?*

| Paramètre | Valeur |
|---|---|
| VUs | montée à 20 en 10 s → palier de 30 s → descente en 10 s |
| Scénario | `GET /` (accueil) puis `POST /api/pizza` (commander une pizza), `sleep(1)` |
| Checks | accueil 200, pizza 200, une pizza reçue |
| Thresholds | erreurs < 1 %, p95 < 500 ms |

**Résultat attendu :** ✅ ~38 req/s pendant le palier, p95 ≈ 120 ms, 0 % d'erreur.

**Interprétation :**
- La courbe **req/s a la même forme que la courbe des VUs** : le serveur suit la charge sans difficulté.
- La **latence reste plate** pendant le palier : pas de dégradation dans le temps.
- L'écart entre **moyenne (~40 ms)** et **p95 (~120 ms)** s'explique par le mélange de deux requêtes très différentes (voir [p95](#moyenne-médiane-p95-p99-max--pourquoi-le-p95-)).
- Conclusion : *« Avec 20 utilisateurs simultanés, 95 % des requêtes répondent en moins de 120 ms. »* C'est le genre de phrase qu'on met dans un rapport ou un SLA.

**Pour réfléchir :** combien de pizzas ont été commandées ? (indice : `iterations` dans le résumé)

### Test 3 : Stress test 🔥

**Question :** *Où sont les limites de l'application ? Que se passe-t-il **au-delà** de la charge normale ?*

| Paramètre | Valeur |
|---|---|
| VUs | paliers 50 → 150 → 300, chacun maintenu 10 s, puis retour à 0 |
| Scénario | `POST /api/pizza`, `sleep(0.5)` |
| Thresholds | erreurs < 1 %, p95 < 500 ms |

**Résultat observé :** ❌ code 99.

| Palier | req/s | p95 | Erreurs | État |
|---|---|---|---|---|
| 50 VUs | ~90 | ~110 ms | 0 % | ✅ confortable |
| 150 VUs | ~120 | ~1,2 s | ~40 % | ⚠️ saturé |
| 300 VUs | ~140 | ~2 s | ~80 % | ❌ rupture |

**Interprétation :**
- Jusqu'à 50 VUs, tout va bien : on est dans la zone de confort.
- Entre 50 et 150 VUs, les VUs triplent mais le débit ne gagne qu'environ 30 % : c'est la **saturation**. Les requêtes attendent leur tour et la latence explose.
- Les **erreurs** apparaissent ensuite. Dans les logs de QuickPizza (`docker compose logs quickpizza`), on voit des erreurs `500` dues à la base de données (SQLite) qui n'arrive plus à suivre les écritures.
- Le **point de rupture** se situe autour de **100 VUs** sur cette machine. C'est l'information que cherche un stress test.
- À la fin, quand les VUs redescendent, la latence revient à ~65 ms : l'application **récupère** toute seule. C'est une bonne nouvelle, qui n'est pas toujours le cas.

**Pour réfléchir :** quel est le **goulot d'étranglement** ? Le réseau, le CPU, la base de données ? Que faudrait-il changer pour tenir 300 utilisateurs ?

### Test 4 : Spike test ⚡

**Question :** *L'application encaisse-t-elle un **pic soudain** ? (ouverture des soldes, passage à la télé, notification push…)*

| Paramètre | Valeur |
|---|---|
| VUs | 0 → 300 en **5 s**, maintien 10 s, retour à 0 en 5 s |
| Scénario | `POST /api/pizza`, `sleep(0.5)` |
| Thresholds | erreurs < 1 %, p95 < **300 ms** (plus strict) |

**Résultat observé :** ❌ code 99, ~37 % d'erreurs sur l'ensemble du test (bien plus pendant le pic), p95 ≈ 1,3 s, soit 4 fois le seuil.

**Interprétation :**
- La différence avec le stress test : **pas le temps de s'adapter**. Les erreurs apparaissent dès les premières secondes.
- Même nombre maximum de VUs que le stress test, mais l'effet est plus brutal. La manière dont la charge arrive compte autant que la charge elle-même.
- À regarder après le pic : est-ce que les erreurs disparaissent quand les VUs redescendent ? Combien de temps faut-il pour revenir à la normale ?
- Dans la vraie vie, on répond à ce problème avec de l'**autoscaling**, du **cache**, une **file d'attente** ou du **rate limiting**.

**Pour réfléchir :** relance le spike plusieurs fois. Les résultats sont-ils identiques ? Pourquoi ?

### Les autres types de tests (non inclus ici)

| Type | Question | Profil |
|---|---|---|
| **Soak** (endurance) | L'appli se dégrade-t-elle avec le temps (fuite mémoire…) ? | charge moyenne pendant des heures |
| **Breakpoint** | À partir de combien d'utilisateurs exactement ça casse ? | montée continue jusqu'à la rupture |

Plus de détails : [types de tests dans la doc k6](https://grafana.com/docs/k6/latest/testing-guides/test-types/).

---

## 6. Checks, thresholds et code de sortie

C'est **la** différence à retenir :

| | **check** | **threshold** |
|---|---|---|
| Porte sur | **une** réponse | **l'ensemble** du test |
| Exemple | `r.status === 200` | `p(95)<500` |
| Si ça échoue | le test **continue**, k6 compte le check comme raté | le test est marqué **en échec** |
| Effet sur le code de sortie | aucun | `99` |

**Exemples de thresholds :**

```javascript
thresholds: {
  http_req_failed:   ['rate<0.01'],             // moins de 1 % d'erreurs
  http_req_duration: ['p(95)<500', 'p(99)<1000'], // p95 < 500 ms ET p99 < 1 s
  checks:            ['rate>0.99'],             // plus de 99 % de checks réussis
}
```

**Pourquoi c'est important en DevSecOps ?** Un code de sortie non nul **fait échouer une pipeline CI**. On peut donc bloquer un déploiement si une modification du code rend l'application trop lente, exactement comme on bloque un déploiement si des tests unitaires échouent.

Dans ce dépôt, [`.github/workflows/k6.yaml`](.github/workflows/k6.yaml) lance le smoke test à **chaque push**. Regarde l'onglet **Actions** de ton fork !

---

## 7. Modifier ou ajouter un test

**Chaque fichier `.js` du dossier [`demo/`](demo/) devient automatiquement un bouton.** Il n'y a pas besoin de redémarrer quoi que ce soit : recharge simplement la page.

Le titre et la description du bouton viennent des deux premières lignes du fichier :

```javascript
// @title Mon super test
// @desc Ce que fait ce test, en une phrase
import http from 'k6/http';
// ...
```

**Idées pour expérimenter :**
- Dans `2-load.js`, passe `target: 20` à `target: 80`. Le test passe-t-il encore ?
- Dans `1-smoke.js`, mets un threshold impossible, `p(95)<1`, et observe le ❌.
- Retire `sleep(0.5)` du stress test : que deviennent le débit et la latence ?
- Crée un `8-breakpoint.js` qui monte de 0 à 500 VUs en 2 minutes pour trouver le point de rupture exact.

**Labos « trouve l'erreur » :** chaque script de labo échoue à cause d'un mauvais réglage. L'énoncé se trouve en commentaire en haut du fichier.

| Script | Symptôme | Concept travaillé |
|---|---|---|
| `6-Check-labo.js` | 0 % d'erreurs, et pourtant ❌ | check ≠ erreur HTTP, threshold sur `checks` |
| `7-Auth-labo.js` | 100 % d'erreurs avec 1 seul VU | codes HTTP, en-têtes, diagnostic avec `console.log` |

<details>
<summary>Solutions (à ouvrir après avoir cherché !)</summary>

- **6-Check-labo.js** : le threshold `checks` est en ✗. Le check attend `201` (*Created*, la réponse à une création), alors qu'une simple visite de la page d'accueil renvoie `200` (*OK*). Le serveur fonctionne : c'est **le test** qui a tort. Il faut corriger le check en `r.status === 200`. À retenir : un check raté ne compte pas dans `http_req_failed`, il ne fait échouer le test que si un threshold porte sur `checks`.
- **7-Auth-labo.js** : le statut reçu est `401` (*Unauthorized*). La requête n'est pas authentifiée : l'en-tête `Authorization: 'token abcdef0123456789'` présent dans `4-spike.js` manque dans `params.headers`. Avec 1 seul VU, 100 % d'erreurs dès le départ, ce n'est jamais un problème de charge, mais de configuration.

</details>

> Utilise toujours `const BASE_URL = __ENV.BASE_URL || 'http://localhost:3333';` pour l'adresse de l'appli. Dans Docker, le dashboard la remplace automatiquement par `http://quickpizza:3333`.

---

## 8. Lancer k6 en ligne de commande

Le dashboard est une aide visuelle, mais k6 s'utilise normalement **dans un terminal**. k6 est déjà installé dans le conteneur du dashboard :

```bash
docker compose exec dashboard k6 run demo/1-smoke.js
```

Si tu as installé k6 sur ta machine (`winget install k6`, `brew install k6`…) :

```bash
k6 run demo/1-smoke.js
```

**Commandes utiles :**

```bash
k6 run --vus 10 --duration 30s script.js       # surcharger les options du script
k6 run -e BASE_URL=http://autre:3333 script.js # passer une variable d'environnement
k6 run --summary-export=resume.json script.js  # exporter le résumé en JSON
k6 run --out json=resultats.json script.js     # exporter toutes les mesures (c'est ce que fait le dashboard)
k6 new mon-test.js                             # générer un script d'exemple
```

**Le dashboard intégré à k6 :** k6 a aussi son propre tableau de bord web :

```bash
k6 run --out web-dashboard demo/2-load.js   # puis ouvrir http://localhost:5665 pendant le test
```

---

## 9. Dépannage

| Problème | Solution |
|---|---|
| `Cannot connect to the Docker daemon` / `error during connect` | Docker Desktop n'est pas lancé : démarre-le et attends qu'il soit prêt. |
| `port is already allocated` (4000 ou 3333) | Un autre programme utilise le port. Dans `docker-compose.yaml`, remplace par exemple `"4000:4000"` par `"4001:4000"`, puis ouvre `localhost:4001`. |
| La page s'affiche mais **sans courbes** | Chart.js est chargé depuis internet : vérifie ta connexion. |
| « Serveur injoignable… » | `docker compose ps` pour vérifier que `dashboard` tourne, puis `docker compose logs dashboard`. |
| Tous les tests échouent, même le smoke | QuickPizza n'est pas prête : ouvre <http://localhost:3333>, puis `docker compose restart quickpizza`. |
| J'ai modifié `dashboard/` et rien ne change | Ce dossier est copié dans l'image : relance `docker compose up -d --build`. |
| Le spike rend mon PC très lent | Normal, ta machine simule 300 utilisateurs ! Réduis `target` dans `demo/4-spike.js`. |

---

## 10. Pour aller plus loin

- **Scénarios et executors** : `constant-arrival-rate`, `ramping-arrival-rate`, plusieurs scénarios en parallèle ([doc](https://grafana.com/docs/k6/latest/using-k6/scenarios/)).
- **Organiser ses scripts** : `group()`, tags, fonctions `setup()` / `teardown()`, données avec `SharedArray`.
- **Métriques personnalisées** : `Counter`, `Trend`, `Rate`, `Gauge` ([doc](https://grafana.com/docs/k6/latest/using-k6/metrics/create-custom-metrics/)).
- **Tests navigateur** avec le module `k6/browser`.
- **Grafana + Prometheus** : envoyer les métriques k6 dans une vraie stack d'observabilité (`k6 run -o experimental-prometheus-rw`).
- **CI/CD** : [`grafana/setup-k6-action`](https://github.com/grafana/setup-k6-action) et [`grafana/run-k6-action`](https://github.com/grafana/run-k6-action).

**Documentation :** [k6](https://grafana.com/docs/k6/latest/) · [Types de tests](https://grafana.com/docs/k6/latest/testing-guides/test-types/) · [Thresholds](https://grafana.com/docs/k6/latest/using-k6/thresholds/) · [Métriques intégrées](https://grafana.com/docs/k6/latest/using-k6/metrics/reference/) · [QuickPizza](https://github.com/grafana/quickpizza)

---

## Structure du dépôt

```
.
├── docker-compose.yaml        # QuickPizza + dashboard : tout démarre avec une commande
├── demo/                      # les scripts k6 (1 fichier = 1 bouton)
│   ├── 1-smoke.js
│   ├── 2-load.js
│   ├── 3-stress.js
│   └── 4-spike.js
├── docs/dashboard.png         # capture d'écran du dashboard
├── dashboard/                 # la page de démo (aucune dépendance npm)
│   ├── Dockerfile             # Node.js + binaire k6
│   ├── server.js              # lance k6 et envoie les métriques en direct
│   └── index.html             # le dashboard (Chart.js)
└── .github/workflows/k6.yaml  # smoke test k6 à chaque push
```
