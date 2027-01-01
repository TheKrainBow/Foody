export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
  }
}

/**
 * Calls the backend on the same origin; the session is an HttpOnly cookie the browser sends itself.
 * The body is sent as JSON, except a Blob (photo) which is sent as is.
 */
export async function api<T>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: object): Promise<T> {
  const photo = body instanceof Blob;
  let response: Response;
  try {
    response = await fetch(`/api/v1${path}`, {
      method,
      headers: body && !photo ? { 'Content-Type': 'application/json' } : undefined,
      body: photo ? body : body && JSON.stringify(body),
      // In a shop, a request can hang for minutes. A photo can really take that long.
      signal: photo ? undefined : AbortSignal.timeout(30_000),
    });
  } catch {
    throw new ApiError(0, 'network');
  }
  // nginx answers in HTML when it limits requests or when the backend is down.
  const data = await response.json().catch(() => null);
  // Cut on the way.
  if (response.ok && response.status !== 204 && data === null) throw new ApiError(0, 'network');
  if (!response.ok) {
    const code = data?.error?.code ?? { 413: 'photo_too_big', 429: 'rate_limited' }[response.status] ?? 'server';
    throw new ApiError(response.status, code);
  }
  return data as T;
}

const messages: Record<string, string> = {
  network: 'Impossible de joindre Foody. Vérifie ta connexion.',
  rate_limited: 'Trop de tentatives. Réessaie dans une minute.',
  accounts_unavailable: 'Les comptes Planit ne répondent pas. Réessaie dans un instant.',
  invalid_credentials: 'E-mail ou mot de passe incorrect.',
  email_taken: 'Un compte Planit existe déjà avec cet e-mail. Connecte-toi.',
  username_taken: "Ce nom d'utilisateur est déjà pris.",
  invalid_input: 'Vérifie les informations saisies.',
  not_friends: "Cette personne n'est plus dans tes amis Planit.",
  already_in_household: 'Cette personne a déjà un foyer.',
  invitation_not_found: "Cette invitation n'existe plus.",
  member_not_found: 'Cette personne ne fait plus partie du foyer.',
  no_household: "Tu n'as plus de foyer. Relance l'application.",
  recipe_not_found: "Cette recette n'existe plus.",
  recipe_in_use: 'Cette recette est prévue pour un repas à venir : remplace-la d’abord dans Semaine.',
  week_over: 'Cette semaine est terminée.',
  invalid_photo: "Cette photo n'est pas lisible. Choisis-en une autre.",
  photo_too_big: 'Cette photo est trop lourde (20 Mo au maximum).',
  popup_blocked: 'Le navigateur a bloqué la fenêtre Google. Autorise-la, puis réessaie.',
  domain_not_allowed: "La connexion Google n'est pas encore autorisée pour cette adresse.",
};

export const errorMessage = (error: unknown) =>
  (error instanceof ApiError && messages[error.code]) || "Quelque chose n'a pas marché. Réessaie.";
