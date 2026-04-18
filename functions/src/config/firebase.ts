import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

// If running the emulator with production Auth, we must unset the auth emulator port 
// otherwise verifyIdToken will fail to connect locally to port 9099 and return 401.
delete process.env.FIREBASE_AUTH_EMULATOR_HOST;

const app = initializeApp();
const db = getFirestore(app);
const auth = getAuth(app);

export { app, auth, db };
