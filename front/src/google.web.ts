import { FirebaseError, initializeApp } from 'firebase/app';
import { browserPopupRedirectResolver, GoogleAuthProvider, inMemoryPersistence, initializeAuth, signInWithPopup, signOut } from 'firebase/auth';

import { ApiError } from '@/api';

// Planit's Firebase project, shared by the ecosystem. These values are public by design.
const app = initializeApp({
  apiKey: 'AIzaSyBVnaN3SxOahmQivF2mFvZdQVurquJ11uY',
  authDomain: 'planit-1981c.firebaseapp.com',
  projectId: 'planit-1981c',
});
// In memory: Firebase is only a bridge to our own session, nothing is kept in the browser.
const auth = initializeAuth(app, { persistence: inMemoryPersistence, popupRedirectResolver: browserPopupRedirectResolver });

/** Google ID token from Planit's Firebase project, null when cancelled. */
export async function googleIdToken(): Promise<string | null> {
  try {
    const provider = new GoogleAuthProvider().setCustomParameters({ prompt: 'select_account' });
    const { user } = await signInWithPopup(auth, provider);
    const token = await user.getIdToken();
    await signOut(auth);
    return token;
  } catch (error) {
    const code = error instanceof FirebaseError ? error.code : '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return null;
    if (code === 'auth/popup-blocked') throw new ApiError(0, 'popup_blocked');
    if (code === 'auth/unauthorized-domain') throw new ApiError(0, 'domain_not_allowed');
    if (code === 'auth/network-request-failed') throw new ApiError(0, 'network');
    throw error;
  }
}
