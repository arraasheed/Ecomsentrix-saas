import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { FirebaseApp, getApp, getApps, initializeApp } from 'firebase/app';
import {
  Auth,
  GoogleAuthProvider,
  User,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import {
  CollectionReference,
  DocumentData,
  Firestore,
  QueryConstraint,
  Unsubscribe,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import firebaseConfig from '../../../../firebase-applet-config.json';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export const SUPER_ADMIN_EMAIL = 'shopnohinbalokbd@gmail.com';
export const SUPER_ADMIN_EMAILS: readonly string[] = [
  'shopnohinbalokbd@gmail.com',
  'ahmedbijoybd@gmail.com',
];

@Injectable({
  providedIn: 'root',
})
export class FirebaseService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  readonly app: FirebaseApp = getApps().length ? getApp() : initializeApp(firebaseConfig);
  readonly db: Firestore = getFirestore(this.app, firebaseConfig.firestoreDatabaseId);
  readonly auth: Auth = getAuth(this.app);

  readonly currentUser = signal<User | null>(null);
  readonly authReady = signal<boolean>(false);
  readonly connectionOk = signal<boolean>(true);
  readonly lastAuthError = signal<string | null>(null);

  readonly isSignedIn = computed(() => this.currentUser() !== null);
  readonly isSuperAdmin = computed(() => {
    const u = this.currentUser();
    return Boolean(u && u.emailVerified && u.email && SUPER_ADMIN_EMAILS.includes(u.email));
  });

  constructor() {
    if (this.isBrowser) {
      onAuthStateChanged(this.auth, (user) => {
        this.currentUser.set(user);
        this.authReady.set(true);
      });
      void this.testConnection();
    } else {
      this.authReady.set(true);
    }
  }

  async testConnection(): Promise<void> {
    if (!this.isBrowser) return;
    try {
      await getDocFromServer(doc(this.db, 'test', 'connection'));
      this.connectionOk.set(true);
    } catch (error) {
      if (error instanceof Error && error.message.includes('the client is offline')) {
        this.connectionOk.set(false);
        console.error('Please check your Firebase configuration.');
      }
    }
  }

  async signInWithGoogle(): Promise<User | null> {
    if (!this.isBrowser) return null;
    this.lastAuthError.set(null);
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    try {
      const cred = await signInWithPopup(this.auth, provider);
      return cred.user;
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Google Sign-In failed';
      this.lastAuthError.set(msg);
      throw error;
    }
  }

  formatAuthError(error: unknown): string {
    const code =
      typeof error === 'object' && error !== null && 'code' in error && typeof (error as { code?: unknown }).code === 'string'
        ? (error as { code: string }).code
        : '';
    const message = error instanceof Error && error.message ? error.message : String(error ?? '');

    if (code === 'auth/popup-blocked' || message.includes('auth/popup-blocked')) {
      return 'Popup was blocked by your browser (auth/popup-blocked). Please allow popups or open the app preview in a new tab and try again.';
    }
    return message || 'Google Sign-In failed.';
  }

  async signOut(): Promise<void> {
    if (!this.isBrowser) return;
    await firebaseSignOut(this.auth);
  }

  handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
    const u = this.auth.currentUser;
    const errInfo: FirestoreErrorInfo = {
      error: error instanceof Error ? error.message : String(error),
      authInfo: {
        userId: u?.uid ?? null,
        email: u?.email ?? null,
        emailVerified: u?.emailVerified ?? null,
        isAnonymous: u?.isAnonymous ?? null,
        tenantId: u?.tenantId ?? null,
        providerInfo:
          u?.providerData?.map((provider) => ({
            providerId: provider.providerId,
            email: provider.email,
          })) ?? [],
      },
      operationType,
      path,
    };
    console.error('Firestore Error: ', JSON.stringify(errInfo));
    throw new Error(JSON.stringify(errInfo));
  }

  serverTime(): ReturnType<typeof serverTimestamp> {
    return serverTimestamp();
  }

  async getDocData<T>(path: string, id: string): Promise<T | null> {
    const fullPath = `${path}/${id}`;
    try {
      const snap = await getDoc(doc(this.db, path, id));
      return snap.exists() ? (snap.data() as T) : null;
    } catch (error) {
      this.handleFirestoreError(error, OperationType.GET, fullPath);
    }
  }

  async listDocs<T>(path: string, ...constraints: QueryConstraint[]): Promise<T[]> {
    try {
      const colRef = collection(this.db, path) as CollectionReference<DocumentData>;
      const q = constraints.length ? query(colRef, ...constraints) : colRef;
      const snap = await getDocs(q);
      return snap.docs.map((d) => d.data() as T);
    } catch (error) {
      this.handleFirestoreError(error, OperationType.LIST, path);
    }
  }

  async setDocData(path: string, id: string, data: Record<string, unknown>, operation = OperationType.WRITE): Promise<void> {
    const fullPath = `${path}/${id}`;
    try {
      await setDoc(doc(this.db, path, id), data);
    } catch (error) {
      this.handleFirestoreError(error, operation, fullPath);
    }
  }

  async updateDocData(path: string, id: string, data: Record<string, unknown>): Promise<void> {
    const fullPath = `${path}/${id}`;
    try {
      await updateDoc(doc(this.db, path, id), data);
    } catch (error) {
      this.handleFirestoreError(error, OperationType.UPDATE, fullPath);
    }
  }

  async deleteDocData(path: string, id: string): Promise<void> {
    const fullPath = `${path}/${id}`;
    try {
      await deleteDoc(doc(this.db, path, id));
    } catch (error) {
      this.handleFirestoreError(error, OperationType.DELETE, fullPath);
    }
  }

  subscribeCollection<T>(
    path: string,
    constraints: QueryConstraint[],
    onData: (items: T[]) => void,
    onErr?: (err: unknown) => void,
  ): Unsubscribe {
    const colRef = collection(this.db, path) as CollectionReference<DocumentData>;
    const q = constraints.length ? query(colRef, ...constraints) : colRef;
    return onSnapshot(
      q,
      (snapshot) => {
        onData(snapshot.docs.map((d) => d.data() as T));
      },
      (error) => {
        if (onErr) {
          onErr(error);
        }
        this.handleFirestoreError(error, OperationType.LIST, path);
      },
    );
  }
}
