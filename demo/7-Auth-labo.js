// @title Labo : 100 % d'erreurs avec 1 seul utilisateur
// @desc Commander une pizza échoue à chaque fois. Ce n'est pas la charge : trouve le réglage oublié.
//
// 🕵️ EXERCICE
// 1. Lance ce test : le taux d'erreurs monte à 100 % dès la première seconde.
// 2. Il n'y a qu'UN utilisateur virtuel. Le serveur n'est donc pas surchargé :
//    le problème vient de la requête elle-même.
// 3. Regarde la « Sortie de k6 » : le script affiche le statut HTTP reçu.
//    Que signifie ce code ? (cherche « HTTP <code> » si besoin)
// 4. Compare cette requête avec celle de 4-spike.js, qui commande aussi une pizza.
//    Qu'est-ce qui manque ici ? Corrige le script pour obtenir ✅.
import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3333';

export const options = {
  vus: 1,
  duration: '10s',
  thresholds: {
    http_req_failed: ['rate<0.01'],   // moins de 1 % d'erreurs
    http_req_duration: ['p(95)<500'], // 95 % des requêtes sous 500 ms
  },
};

const params = {
  headers: {
    'Content-Type': 'application/json',
  },
};

export default function () {
  const res = http.post(`${BASE_URL}/api/pizza`, JSON.stringify({
    maxCaloriesPerSlice: 1000,
    mustBeVegetarian: false,
    excludedIngredients: [],
    excludedTools: [],
    maxNumberOfToppings: 5,
    minNumberOfToppings: 2,
  }), params);

  console.log(`statut reçu : ${res.status}`); // outil de diagnostic : affiche le code HTTP
  check(res, { 'pizza 200': (r) => r.status === 200 });
  sleep(1);
}
