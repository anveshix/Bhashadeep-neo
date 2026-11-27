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
 * Strict Frontend Read-Only Guard:
 * All database updates from the frontend are disabled.
 * Corpus, dictionary, and database updates are managed exclusively from the backend.
 */
function assertMutationAllowed(operation: string, path: string, _data?: any): never {
  if (securitySandbox.isInReadOnlyMode()) {
    const details = securitySandbox.getLockdownDetails();
    throw new Error(`SECURITY FAIL-SAFE LOCKDOWN ACTIVE: System is in strict Read-Only mode (${details.reason || 'quarantined'}). Mutation [${operation}] on [${path}] is blocked.`);
  }
  throw new Error(`FRONTEND_DB_READ_ONLY: Database updates from the frontend are disabled. Blocked [${operation}] on [${path}].`);
}

/**
 * Frontend Firestore write wrappers are permanently disabled (read-only frontend).
 */
export const addDocIdempotent = async (
  collectionRef: any,
  data: any
) => {
  const path = collectionRef?.path || 'collection';
  assertMutationAllowed('addDocIdempotent', path, data);
};

export const addDoc = async (collectionRef: any, data: any) => {
  assertMutationAllowed('addDoc', collectionRef?.path || 'collection', data);
};

export const setDoc = async (docRef: any, data: any, _options?: any) => {
  assertMutationAllowed('setDoc', docRef?.path || 'document', data);
};

export const deleteDoc = async (docRef: any) => {
  assertMutationAllowed('deleteDoc', docRef?.path || 'document');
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
