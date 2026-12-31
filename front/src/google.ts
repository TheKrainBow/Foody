/** Google ID token from Planit's Firebase project, null when cancelled. Web only for now: see google.web.ts. */
export async function googleIdToken(): Promise<string | null> {
  throw new Error('Google sign-in is only available on web');
}
