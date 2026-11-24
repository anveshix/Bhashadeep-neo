import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, onAuthStateChanged } from 'firebase/auth';
import { 
  getFirestore, 
  collection, 
  addDoc as rawAddDoc, 
  query, 
  where, 
  orderBy, 
  onSnapshot, 
  limit, 
  serverTimestamp, 
  doc, 
  setDoc as rawSetDoc, 
  deleteDoc as rawDeleteDoc 
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import { securitySandbox } from './lib/securitySandbox';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, (firebaseConfig as any).firestoreDatabaseId);
export const googleProvider = new GoogleAuthProvider();

// Google Workspace scopes for Notebook import (readonly) and Teacher Registry & Approvals Google Sheets sync
export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/documents.readonly',
  'https://www.googleapis.com/auth/spreadsheets.readonly',
];

export const workspaceGoogleProvider = new GoogleAuthProvider();
WORKSPACE_SCOPES.forEach(scope => workspaceGoogleProvider.addScope(scope));
workspaceGoogleProvider.setCustomParameters({
  prompt: 'consent',
  include_granted_scopes: 'true'
});

// In-memory cache ONLY for Google Workspace OAuth access token (never persisted to localStorage/sessionStorage)
let cachedWorkspaceAccessToken: string | null = null;
let cachedWorkspaceTokenExpiry = 0;

onAuthStateChanged(auth, (user) => {
  if (!user) {
    cachedWorkspaceAccessToken = null;
    cachedWorkspaceTokenExpiry = 0;
  }
});

export const loginWithGoogle = async () => {
  const result = await signInWithPopup(auth, googleProvider);
  return result;
};

export const connectGoogleWorkspace = async (): Promise<{ user: any; accessToken: string }> => {
  const result = await signInWithPopup(auth, workspaceGoogleProvider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error('Could not obtain Google Workspace access token. Please allow Drive/Docs/Sheets read permissions.');
  }
  cachedWorkspaceAccessToken = credential.accessToken;
  cachedWorkspaceTokenExpiry = Date.now() + 50 * 60 * 1000; // ~50 mins safe lifetime
  return { user: result.user, accessToken: cachedWorkspaceAccessToken };
};

export const getWorkspaceAccessToken = (): string | null => {
  if (!cachedWorkspaceAccessToken) return null;
  if (cachedWorkspaceTokenExpiry > 0 && Date.now() > cachedWorkspaceTokenExpiry) {
    cachedWorkspaceAccessToken = null;
    cachedWorkspaceTokenExpiry = 0;
    return null;
  }
  return cachedWorkspaceAccessToken;
};

export const hasWorkspaceAccessToken = (): boolean => {
  return Boolean(getWorkspaceAccessToken());
};

export const clearWorkspaceAccessToken = () => {
  cachedWorkspaceAccessToken = null;
  cachedWorkspaceTokenExpiry = 0;
};

export const logoutUser = () => {
  clearWorkspaceAccessToken();
  return auth.signOut();
};

/**
 * Generates a SHA-256 idempotency key based on core data payload.
 * Excludes timestamp so rapid retries of the same data resolve to the same ID.
 */
export async function generateIdempotencyKey(data: any, prefix: string = 'doc'): Promise<string> {
  const coreData = { ...data };
  // Remove fields that change on every attempt
  delete coreData.timestamp; 
  delete coreData.created_at;
  delete coreData.updated_at;
  
  const str = JSON.stringify(coreData);
  const msgBuffer = new TextEncoder().encode(str);
  const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('').substring(0, 20);
  return `${prefix}_${hashHex}`;
}

/**
 * Sandboxed Security Guards for Writes
 */
function assertMutationAllowed(operation: string, path: string, data?: any) {
  if (securitySandbox.isInReadOnlyMode()) {
    const details = securitySandbox.getLockdownDetails();
    throw new Error(`SECURITY FAIL-SAFE LOCKDOWN ACTIVE: System is in strict Read-Only mode (${details.reason || 'quarantined'}). Mutation [${operation}] on [${path}] is blocked.`);
  }

  // Inspect data for injection vectors
  if (data && typeof data === 'object') {
    for (const [key, val] of Object.entries(data)) {
      if (typeof val === 'string') {
        const check = securitySandbox.inspectInput(val, `Firestore:${path}:${key}`);
        if (!check.safe) {
          throw new Error(`SECURITY THREAT INTERCEPTED: Payload contains dangerous pattern (${check.threat}). Operation blocked.`);
        }
      }
    }
  }
}

/**
 * Production-grade Idempotency for Firestore Writes with Sandboxed Fail-Safe protection
 */
export const addDocIdempotent = async (
  collectionRef: any,
  data: any
) => {
  if (!db) throw new Error("Firestore not initialized");
  const path = collectionRef.path; // e.g. "translations"
  assertMutationAllowed('addDocIdempotent', path, data);

  const ik = await generateIdempotencyKey(data, path.split('/').pop());
  const docRef = doc(collectionRef.firestore, path, ik);
  
  await rawSetDoc(docRef, data);
  return docRef;
};

export const addDoc = async (collectionRef: any, data: any) => {
  assertMutationAllowed('addDoc', collectionRef.path || 'collection', data);
  return rawAddDoc(collectionRef, data);
};

export const setDoc = async (docRef: any, data: any, options?: any) => {
  assertMutationAllowed('setDoc', docRef.path || 'document', data);
  return rawSetDoc(docRef, data, options);
};

export const deleteDoc = async (docRef: any) => {
  assertMutationAllowed('deleteDoc', docRef.path || 'document');
  return rawDeleteDoc(docRef);
};

export { 
  collection, 
  query, 
  where, 
  orderBy, 
  onSnapshot, 
  limit, 
  serverTimestamp, 
  doc 
};
