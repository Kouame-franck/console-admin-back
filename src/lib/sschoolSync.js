export async function fetchRealEtablissements() {
  const url = `${process.env.SSCHOOL_SYNC_URL}/admin-sync/etablissements`;
  const res = await fetch(url, {
    headers: { "x-admin-sync-key": process.env.SSCHOOL_SYNC_API_KEY },
  });

  if (!res.ok) {
    throw new Error(`La synchronisation Sschool a échoué (${res.status}).`);
  }

  return res.json();
}

// Provisionne un établissement réellement utilisable dans Sschool (établissement + rôle
// Super_admin + compte admin + année scolaire active). Renvoie les identifiants générés
// (mot de passe en clair une seule fois) pour affichage immédiat côté console.
export async function createRealEtablissement({ nom, address, email, tel, responsable, login, password }) {
  const url = `${process.env.SSCHOOL_SYNC_URL}/admin-sync/etablissements`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-admin-sync-key": process.env.SSCHOOL_SYNC_API_KEY,
    },
    // `login`/`password` restent undefined pour un signup normal : sschool retombe alors sur
    // son comportement historique (email du responsable, mot de passe aléatoire). Réservé au
    // provisionnement du compte de démonstration, à identifiants mémorisables.
    body: JSON.stringify({ nom, address, email, tel, responsable, login, password }),
  });

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(data?.message || `La création dans Sschool a échoué (${res.status}).`);
  }
  return data;
}

// Vérifie la disponibilité d'un email AVANT d'initier un paiement (voir routes/publicPortal.js
// > GET /signup/email-disponible, POST /signup/initier) -- sans ça, createRealEtablissement ne
// détecte le doublon qu'au moment de provisionner, une fois le paiement déjà confirmé : le
// client payait avant de découvrir que son email était déjà pris (constaté en prod le
// 2026-09-04). "Initier le paiement doit signifier que le dossier du client est complet et
// valide" -- toute vérification qui peut se faire avant doit se faire avant.
export async function emailDisponibleSschool(email) {
  const url = `${process.env.SSCHOOL_SYNC_URL}/admin-sync/check-email?email=${encodeURIComponent(email)}`;
  const res = await fetch(url, {
    headers: { "x-admin-sync-key": process.env.SSCHOOL_SYNC_API_KEY },
  });

  if (!res.ok) {
    throw new Error(`La vérification de l'email a échoué (${res.status}).`);
  }

  const data = await res.json();
  return data.available;
}

// Supprime réellement et intégralement un établissement dans Sschool (établissement, users,
// étudiants, notes, cursus... — voir routes/adminSync.js côté sschool pour le détail complet
// de la cascade). Appelée par la console AVANT de retirer sa propre fiche de suivi, pour ne
// jamais désynchroniser la console d'une école qui existe toujours réellement.
export async function deleteRealEtablissement(sschoolId) {
  const url = `${process.env.SSCHOOL_SYNC_URL}/admin-sync/etablissements/${sschoolId}`;
  const res = await fetch(url, {
    method: "DELETE",
    headers: { "x-admin-sync-key": process.env.SSCHOOL_SYNC_API_KEY },
  });

  if (res.status === 404) return; // déjà absent côté sschool : rien à faire, on continue
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(data?.message || `La suppression dans Sschool a échoué (${res.status}).`);
  }
}

// Credite des SMS a un etablissement apres paiement d'une recharge. La console encaisse,
// s-school detient le solde et le consomme (voir back/routes/adminSync.js cote s-school).
// `reference` rend l'operation idempotente : rejouer la confirmation ne credite pas deux fois.
export async function crediterSmsEtablissement({ sschoolId, quantite, reference }) {
  const url = `${process.env.SSCHOOL_SYNC_URL}/admin-sync/etablissements/${sschoolId}/sms/crediter`;
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-admin-sync-key": process.env.SSCHOOL_SYNC_API_KEY,
    },
    body: JSON.stringify({ quantite, reference }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.message || `Sschool a répondu ${response.status}`);
  }
  return data;
}

// État de la surveillance des paiements en ligne des écoles (Money Fusion) côté sschool : contrôle
// des URL de retour/webhook, dernier rattrapage automatique, compteurs, paiements reçus à
// régulariser, refus Money Fusion par école. Voir utils/paiementsEnLigne.js côté sschool.
export async function fetchSurveillancePaiements() {
  const url = `${process.env.SSCHOOL_SYNC_URL}/admin-sync/paiements/surveillance`;
  const res = await fetch(url, {
    headers: { "x-admin-sync-key": process.env.SSCHOOL_SYNC_API_KEY },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    throw new Error(`Surveillance des paiements sschool indisponible (${res.status}).`);
  }
  return res.json();
}

// Accès personnel au compte de démonstration : login + mot de passe propres à une demande, valables
// 24 h à partir de la première connexion (voir utils/accesDemo.js côté sschool).
export async function creerAccesDemo(reference) {
  const res = await fetch(`${process.env.SSCHOOL_SYNC_URL}/admin-sync/demo/acces`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-admin-sync-key": process.env.SSCHOOL_SYNC_API_KEY },
    body: JSON.stringify({ reference: String(reference) }),
    signal: AbortSignal.timeout(8000),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.login) throw new Error(data?.message || `Accès démo : sschool a répondu ${res.status}.`);
  return data;
}

// Suivi des accès démo, par identifiant de demande : statut, première connexion, nombre de connexions.
export async function fetchAccesDemo(references) {
  if (references.length === 0) return [];
  const res = await fetch(`${process.env.SSCHOOL_SYNC_URL}/admin-sync/demo/acces?references=${references.join(",")}`, {
    headers: { "x-admin-sync-key": process.env.SSCHOOL_SYNC_API_KEY },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Suivi des accès démo indisponible (${res.status}).`);
  return res.json();
}
