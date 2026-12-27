export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

export function getFirebaseConfig(): FirebaseWebConfig | null {
  const apiKey = (import.meta.env.VITE_FIREBASE_API_KEY ?? '').trim();
  const projectId = (import.meta.env.VITE_FIREBASE_PROJECT_ID ?? '').trim();
  const appId = (import.meta.env.VITE_FIREBASE_APP_ID ?? '').trim();
  if (!apiKey || !projectId || !appId) return null;
  return {
    apiKey,
    authDomain: (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ?? `${projectId}.firebaseapp.com`).trim(),
    projectId,
    storageBucket: (import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ?? `${projectId}.appspot.com`).trim(),
    messagingSenderId: (import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? '').trim(),
    appId,
  };
}

export function hasFirebaseEnv(): boolean {
  return getFirebaseConfig() !== null;
}

let appPromise: Promise<import('firebase/app').FirebaseApp> | null = null;
let authCtxPromise: Promise<{
  auth: import('firebase/auth').Auth;
  fa: typeof import('firebase/auth');
}> | null = null;
let dbCtxPromise: Promise<{
  db: import('firebase/firestore').Firestore;
  fs: typeof import('firebase/firestore');
}> | null = null;

export async function getFirebaseApp(): Promise<import('firebase/app').FirebaseApp> {
  if (appPromise) return appPromise;
  appPromise = (async () => {
    const config = getFirebaseConfig();
    if (!config) throw new Error('Firebase پیکربندی نشده است.');
    const { initializeApp, getApps } = await import('firebase/app');
    return getApps().length > 0 ? getApps()[0] : initializeApp(config);
  })();
  return appPromise;
}

export async function getFirebaseAuthCtx() {
  if (authCtxPromise) return authCtxPromise;
  authCtxPromise = (async () => {
    const [app, fa] = await Promise.all([getFirebaseApp(), import('firebase/auth')]);
    const auth = fa.getAuth(app);
    try {
      await fa.setPersistence(auth, fa.browserLocalPersistence);
    } catch {
      // Fallback to Firebase default persistence if restricted
    }
    return { auth, fa };
  })();
  return authCtxPromise;
}

export async function getFirestoreCtx() {
  if (dbCtxPromise) return dbCtxPromise;
  dbCtxPromise = (async () => {
    const [app, fs] = await Promise.all([getFirebaseApp(), import('firebase/firestore')]);
    let db: import('firebase/firestore').Firestore;
    try {
      db = fs.initializeFirestore(app, {
        localCache: fs.persistentLocalCache({
          tabManager: fs.persistentMultipleTabManager(),
        }),
      });
    } catch {
      db = fs.getFirestore(app);
    }
    return { db, fs };
  })();
  return dbCtxPromise;
}
