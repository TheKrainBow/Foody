export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
  }
}

/** Calls the backend on the same origin; the session is an HttpOnly cookie the browser sends itself. */
export async function api<T>(method: 'GET' | 'POST' | 'DELETE', path: string, body?: object): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/v1${path}`, {
      method,
      headers: body && { 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'network');
  }
  // nginx answers in HTML when it limits requests or when the backend is down.
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const code = response.status === 429 ? 'rate_limited' : (data?.error?.code ?? 'server');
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
  no_household: "Tu n'as plus de foyer. Relance l'application.",
  popup_blocked: 'Le navigateur a bloqué la fenêtre Google. Autorise-la, puis réessaie.',
  domain_not_allowed: "La connexion Google n'est pas encore autorisée pour cette adresse.",
};

export const errorMessage = (error: unknown) =>
  (error instanceof ApiError && messages[error.code]) || "Quelque chose n'a pas marché. Réessaie.";
