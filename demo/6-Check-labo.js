// @title Labo : 0 % d'erreurs… et pourtant ❌
// @desc Le serveur répond bien, mais le test échoue. Qui a tort : l'appli ou le test ?
//
// 🕵️ EXERCICE
// 1. Lance ce test et regarde le dashboard : le taux d'erreurs reste à 0 %.
// 2. Pourtant, le verdict final est ❌ Échec. Lis la section THRESHOLDS
//    dans la « Sortie de k6 » : quel critère est en ✗ ?
// 3. Ce critère dépend d'un check. Que vérifie ce check ? Est-ce cohérent
//    avec une simple visite de la page d'accueil ?
// 4. Corrige UNE ligne pour que le test passe au ✅.
//
// 💡 Indice : http_req_failed = « le serveur a-t-il répondu sans erreur ? »
//            checks           = « la réponse est-elle celle que J'ATTENDAIS ? »
import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3333';

export const options = {
  vus: 1,
  duration: '10s',
  thresholds: {
    http_req_failed: ['rate<0.01'],   // moins de 1 % d'erreurs
    http_req_duration: ['p(95)<500'], // 95 % des requêtes sous 500 ms
    checks: ['rate>0.99'],            // au moins 99 % des checks doivent réussir
  },
};

export default function () {
  const res = http.get(BASE_URL); // on visite la page d'accueil
  check(res, { 'statut 201': (r) => r.status === 201 });
  sleep(1);
}
