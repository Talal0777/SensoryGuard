import {
  deleteUser,
  EmailAuthProvider,
  getAuth,
  GoogleAuthProvider,
  reauthenticateWithCredential,
} from '@react-native-firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  getFirestore,
} from '@react-native-firebase/firestore';
import {
  GoogleSignin,
  isSuccessResponse,
} from '@react-native-google-signin/google-signin';
import { removeChild } from '../pairing/familyRepository';
import { configureGoogleSignIn } from './authService';

/** How the signed-in parent proves it is them before deleting the account. */
export type SignInMethod = 'password' | 'google';

export function currentSignInMethod(): SignInMethod {
  const user = getAuth().currentUser;
  const google = user?.providerData?.some(
    info => info.providerId === 'google.com',
  );
  return google ? 'google' : 'password';
}

/**
 * Confirms the parent's identity again (Firebase requires a recent sign-in
 * to delete an account). Returns false if the Google picker was cancelled.
 */
export async function confirmIdentity(password?: string): Promise<boolean> {
  const user = getAuth().currentUser;
  if (!user) {
    throw Object.assign(new Error('Not signed in.'), {
      code: 'auth/no-current-user',
    });
  }

  if (currentSignInMethod() === 'google') {
    configureGoogleSignIn();
    const response = await GoogleSignin.signIn();
    if (!isSuccessResponse(response) || !response.data.idToken) {
      return false;
    }
    await reauthenticateWithCredential(
      user,
      GoogleAuthProvider.credential(response.data.idToken),
    );
    return true;
  }

  await reauthenticateWithCredential(
    user,
    EmailAuthProvider.credential(user.email ?? '', password ?? ''),
  );
  return true;
}

/**
 * Deletes everything the parent owns, then the account itself:
 * every child (with history and phone link), the family, the sign-in.
 * Call confirmIdentity() first.
 */
export async function deleteAccount(): Promise<void> {
  const user = getAuth().currentUser;
  if (!user) {
    throw Object.assign(new Error('Not signed in.'), {
      code: 'auth/no-current-user',
    });
  }
  const db = getFirestore();
  const children = await getDocs(
    collection(db, 'families', user.uid, 'children'),
  );
  for (const child of children.docs) {
    const data = child.data() as { deviceId?: unknown };
    await removeChild(user.uid, {
      id: child.id,
      deviceId: typeof data.deviceId === 'string' ? data.deviceId : null,
    });
  }
  await deleteDoc(doc(db, 'families', user.uid));
  await deleteUser(user);
  try {
    await GoogleSignin.signOut();
  } catch {
    // Not signed in with Google: nothing to clear.
  }
}
