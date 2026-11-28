import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { FirebaseApp, getApp, getApps, initializeApp } from 'firebase/app';
import {
  Auth,
  GoogleAuthProvider,
  User,
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile,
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
  getDocsFromServer,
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

export interface AuthUserView {
  uid: string;
  email: string | null;
  displayName: string | null;
  emailVerified: boolean;
  phoneNumber?: string | null;
}

interface ServerAuthResponse {
  token: string;
  user: {
    uid: string;
    email: string;
    displayName: string;
    phoneNumber?: string;
    emailVerified: boolean;
    phoneVerified: boolean;
  };
  verification?: {
    emailVerified: boolean;
    phoneVerified: boolean;
    phoneVerificationEnabled: boolean;
    deliveryMode: 'EMAIL' | 'PREVIEW';
    previewOtp?: string;
  };
  error?: string;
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

  private readonly firebaseUser = signal<User | null>(null);
  private readonly serverSession = signal<{ token: string; user: AuthUserView } | null>(null);

  readonly authReady = signal<boolean>(false);
  readonly connectionOk = signal<boolean>(true);
  readonly lastAuthError = signal<string | null>(null);

  readonly otpDeliveryMode = signal<'EMAIL' | 'PREVIEW' | 'FIREBASE_LINK'>('PREVIEW');
  readonly pendingPreviewOtp = signal<string | null>(null);
  readonly firestorePermissionFallback = signal<boolean>(false);

  readonly isFirebaseNativeAuth = computed(
    () => this.firebaseUser() !== null && !this.firestorePermissionFallback(),
  );
  readonly authBearerToken = computed(() => this.serverSession()?.token ?? null);

  readonly currentUser = computed<AuthUserView | null>(() => {
    const fbUser = this.firebaseUser();
    if (fbUser) return this.serverSession()?.user ?? fbUser;
    return this.serverSession()?.user ?? null;
  });

  readonly isSignedIn = computed(() => this.currentUser() !== null);
  readonly isSuperAdmin = computed(() => {
    const u = this.firebaseUser();
    return Boolean(u && u.emailVerified && u.email && SUPER_ADMIN_EMAILS.includes(u.email));
  });

  constructor() {
    if (this.isBrowser) {
      let initialChecked = false;
      onAuthStateChanged(this.auth, (user) => {
        this.firebaseUser.set(user);
        if (user) {
          if (!this.firestorePermissionFallback()) {
            this.serverSession.set(null);
            this.pendingPreviewOtp.set(null);
          }
          initialChecked = true;
          this.authReady.set(true);
          return;
        }
        this.firestorePermissionFallback.set(false);
        if (!initialChecked) {
          initialChecked = true;
          void this.restoreServerSession().finally(() => {
            this.authReady.set(true);
          });
        } else {
          this.authReady.set(true);
        }
      });
      void this.testConnection();
    } else {
      this.authReady.set(true);
    }
  }

  async restoreServerSession(): Promise<AuthUserView | null> {
    if (!this.isBrowser || this.auth.currentUser) return null;
    try {
      const resp = await fetch('/api/v1/auth/session', {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
      });
      if (!resp.ok) return null;
      const data = (await resp.json()) as {
        authenticated?: boolean;
        token?: string;
        user?: AuthUserView | null;
      };
      if (data.authenticated && data.token && data.user) {
        this.serverSession.set({ token: data.token, user: data.user });
        return data.user;
      }
      return null;
    } catch {
      return null;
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
      this.firestorePermissionFallback.set(false);
      this.serverSession.set(null);
      this.pendingPreviewOtp.set(null);
      return cred.user;
    } catch (error) {
      const msg = this.formatAuthError(error);
      this.lastAuthError.set(msg);
      throw error;
    }
  }

  isPermissionDeniedError(error: unknown): boolean {
    const code =
      typeof error === 'object' && error !== null && 'code' in error && typeof (error as { code?: unknown }).code === 'string'
        ? (error as { code: string }).code
        : '';
    const message = error instanceof Error ? error.message : String(error ?? '');
    return (
      code === 'permission-denied' ||
      message.includes('Missing or insufficient permissions') ||
      message.includes('permission-denied') ||
      message.includes('PERMISSION_DENIED')
    );
  }

  async activateServerBridgeForFirebaseUser(): Promise<AuthUserView | null> {
    if (!this.isBrowser || !this.auth.currentUser) return this.serverSession()?.user ?? null;
    const existing = this.serverSession();
    if (existing && this.firestorePermissionFallback()) {
      return existing.user;
    }
    let idToken = await this.getFirebaseIdToken(false);
    if (!idToken) {
      idToken = await this.getFirebaseIdToken(true);
    }
    if (!idToken) return null;
    try {
      const resp = await fetch('/api/v1/auth/firebase-bridge', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ idToken }),
      });
      if (!resp.ok) return null;
      const data = (await resp.json()) as ServerAuthResponse;
      if (!data.token || !data.user) return null;
      this.serverSession.set({ token: data.token, user: data.user });
      this.firestorePermissionFallback.set(true);
      if (data.verification?.previewOtp) {
        this.otpDeliveryMode.set(data.verification.deliveryMode ?? 'PREVIEW');
        this.pendingPreviewOtp.set(data.verification.previewOtp);
      }
      return data.user;
    } catch {
      return null;
    }
  }

  private isOperationNotAllowed(error: unknown): boolean {
    const code =
      typeof error === 'object' && error !== null && 'code' in error && typeof (error as { code?: unknown }).code === 'string'
        ? (error as { code: string }).code
        : '';
    const message = error instanceof Error ? error.message : String(error ?? '');
    const fallbackCodes = [
      'auth/operation-not-allowed',
      'auth/admin-restricted-operation',
      'auth/configuration-not-found',
      'auth/unauthorized-domain',
    ];
    return fallbackCodes.some((c) => code === c || message.includes(c));
  }

  async signInWithEmail(email: string, password: string, rememberMe = true): Promise<AuthUserView | null> {
    if (!this.isBrowser) return null;
    this.lastAuthError.set(null);
    this.firestorePermissionFallback.set(false);
    try {
      await setPersistence(
        this.auth,
        rememberMe ? browserLocalPersistence : browserSessionPersistence,
      );
      const cred = await signInWithEmailAndPassword(this.auth, email.trim(), password);
      this.firebaseUser.set(cred.user);
      this.otpDeliveryMode.set('FIREBASE_LINK');
      this.pendingPreviewOtp.set(null);
      return cred.user;
    } catch (error) {
      if (!this.isOperationNotAllowed(error)) {
        const msg = this.formatAuthError(error);
        this.lastAuthError.set(msg);
        throw error;
      }

      // Automatic fallback to server-side scrypt Email/Password Auth + Email OTP
      const resp = await fetch('/api/v1/auth/signin', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password, rememberMe }),
      });
      const data = (await resp.json()) as ServerAuthResponse;
      if (!resp.ok) {
        const errMsg = data.error || 'Invalid email or password.';
        this.lastAuthError.set(errMsg);
        throw new Error(errMsg);
      }

      this.serverSession.set({ token: data.token, user: data.user });
      this.otpDeliveryMode.set(data.verification?.deliveryMode ?? 'PREVIEW');
      this.pendingPreviewOtp.set(data.verification?.previewOtp ?? null);
      return data.user;
    }
  }

  async signUpWithEmail(params: {
    firstName: string;
    lastName: string;
    email: string;
    mobile: string;
    password: string;
  }): Promise<AuthUserView | null> {
    if (!this.isBrowser) return null;
    this.lastAuthError.set(null);
    this.firestorePermissionFallback.set(false);
    const displayName = `${params.firstName} ${params.lastName}`.trim();
    try {
      await setPersistence(this.auth, browserLocalPersistence);
      const cred = await createUserWithEmailAndPassword(
        this.auth,
        params.email.trim(),
        params.password,
      );
      if (displayName) {
        await updateProfile(cred.user, { displayName });
      }
      try {
        await sendEmailVerification(cred.user);
      } catch {
        // Non-fatal if rate-limited
      }
      this.firebaseUser.set(cred.user);
      this.otpDeliveryMode.set('FIREBASE_LINK');
      this.pendingPreviewOtp.set(null);
      return cred.user;
    } catch (error) {
      if (!this.isOperationNotAllowed(error)) {
        const msg = this.formatAuthError(error);
        this.lastAuthError.set(msg);
        throw error;
      }

      // Automatic fallback to server-side scrypt Email/Password Auth + Email OTP
      const resp = await fetch('/api/v1/auth/signup', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          firstName: params.firstName.trim(),
          lastName: params.lastName.trim(),
          email: params.email.trim(),
          mobile: params.mobile.trim(),
          password: params.password,
        }),
      });
      const data = (await resp.json()) as ServerAuthResponse;
      if (!resp.ok) {
        const errMsg = data.error || 'Unable to create account.';
        this.lastAuthError.set(errMsg);
        throw new Error(errMsg);
      }

      this.serverSession.set({ token: data.token, user: data.user });
      this.otpDeliveryMode.set(data.verification?.deliveryMode ?? 'PREVIEW');
      this.pendingPreviewOtp.set(data.verification?.previewOtp ?? null);
      return data.user;
    }
  }

  async sendVerificationEmail(): Promise<void> {
    if (!this.isBrowser) return;
    if (this.auth.currentUser) {
      await sendEmailVerification(this.auth.currentUser);
      this.otpDeliveryMode.set('FIREBASE_LINK');
      return;
    }
    const token = this.authBearerToken();
    if (!token) return;
    const resp = await fetch('/api/v1/auth/send-email-otp', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });
    const data = (await resp.json()) as {
      deliveryMode?: 'EMAIL' | 'PREVIEW';
      previewOtp?: string;
      error?: string;
    };
    if (!resp.ok) {
      throw new Error(data.error || 'Unable to send verification code.');
    }
    this.otpDeliveryMode.set(data.deliveryMode ?? 'PREVIEW');
    this.pendingPreviewOtp.set(data.previewOtp ?? null);
  }

  async verifyEmailOtp(code: string): Promise<AuthUserView> {
    const token = this.authBearerToken();
    if (!token) {
      throw new Error('Please sign in first.');
    }
    const resp = await fetch('/api/v1/auth/verify-email-otp', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ code: code.trim() }),
    });
    const data = (await resp.json()) as { user?: AuthUserView; verified?: boolean; error?: string };
    if (!resp.ok || !data.user) {
      throw new Error(data.error || 'Verification failed. Please check the code.');
    }
    this.serverSession.set({ token, user: data.user });
    this.pendingPreviewOtp.set(null);
    return data.user;
  }

  async reloadCurrentUser(): Promise<AuthUserView | null> {
    if (!this.isBrowser) return null;
    if (this.auth.currentUser) {
      await this.auth.currentUser.reload();
      await this.auth.currentUser.getIdToken(true);
      const refreshed = this.auth.currentUser;
      this.firebaseUser.set(refreshed ? ({ ...refreshed } as User) : null);
      this.firebaseUser.set(this.auth.currentUser);
      return this.auth.currentUser;
    }
    return this.serverSession()?.user ?? null;
  }

  async getFirebaseIdToken(forceRefresh = false): Promise<string | null> {
    if (!this.isBrowser || !this.auth.currentUser) return null;
    try {
      return await this.auth.currentUser.getIdToken(forceRefresh);
    } catch {
      return null;
    }
  }

  async resetPassword(email: string): Promise<void> {
    if (!this.isBrowser) return;
    this.lastAuthError.set(null);
    try {
      await sendPasswordResetEmail(this.auth, email.trim());
    } catch (error) {
      if (!this.isOperationNotAllowed(error)) {
        const msg = this.formatAuthError(error);
        this.lastAuthError.set(msg);
        throw error;
      }
      const resp = await fetch('/api/v1/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });
      if (!resp.ok) {
        const data = (await resp.json()) as { error?: string };
        throw new Error(data.error || 'Unable to process password reset.');
      }
    }
  }

  formatAuthError(error: unknown): string {
    const code =
      typeof error === 'object' && error !== null && 'code' in error && typeof (error as { code?: unknown }).code === 'string'
        ? (error as { code: string }).code
        : '';
    const message = error instanceof Error && error.message ? error.message : String(error ?? '');

    if (code === 'auth/popup-blocked' || message.includes('auth/popup-blocked')) {
      return 'Popup was blocked by your browser. Please allow popups or open the app in a new tab and try again.';
    }
    if (
      code === 'auth/invalid-credential' ||
      code === 'auth/wrong-password' ||
      code === 'auth/user-not-found'
    ) {
      return 'Invalid email or password. Please check your credentials and try again.';
    }
    if (code === 'auth/email-already-in-use') {
      return 'An account with this email already exists. Please sign in instead.';
    }
    if (code === 'auth/weak-password') {
      return 'Password is too weak. Please use at least 8 characters with uppercase, number, and special character.';
    }
    if (code === 'auth/invalid-email') {
      return 'Please enter a valid email address.';
    }
    if (code === 'auth/too-many-requests') {
      return 'Too many attempts. Please wait a moment before trying again.';
    }
    return message || 'Authentication failed. Please try again.';
  }

  async signOut(): Promise<void> {
    if (!this.isBrowser) return;
    const token = this.authBearerToken();
    this.firestorePermissionFallback.set(false);
    this.serverSession.set(null);
    this.pendingPreviewOtp.set(null);
    this.lastAuthError.set(null);
    try {
      await fetch('/api/v1/auth/signout', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'X-Requested-With': 'XMLHttpRequest',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
    } catch {
      // Ignore offline signout error
    }
    if (this.auth.currentUser) {
      await firebaseSignOut(this.auth);
    }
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

  async getDocDataFromServer<T>(path: string, id: string): Promise<T | null> {
    const fullPath = `${path}/${id}`;
    const docRef = doc(this.db, path, id);
    try {
      const snap = await getDocFromServer(docRef);
      return snap.exists() ? (snap.data() as T) : null;
    } catch {
      try {
        const snap = await getDoc(docRef);
        return snap.exists() ? (snap.data() as T) : null;
      } catch (error) {
        this.handleFirestoreError(error, OperationType.GET, fullPath);
      }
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

  async listDocsFromServer<T>(path: string, ...constraints: QueryConstraint[]): Promise<T[]> {
    const colRef = collection(this.db, path) as CollectionReference<DocumentData>;
    const q = constraints.length ? query(colRef, ...constraints) : colRef;
    try {
      const snap = await getDocsFromServer(q);
      return snap.docs.map((d) => d.data() as T);
    } catch {
      try {
        const snap = await getDocs(q);
        return snap.docs.map((d) => d.data() as T);
      } catch (error) {
        this.handleFirestoreError(error, OperationType.LIST, path);
      }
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

  subscribeDoc<T>(
    path: string,
    id: string,
    onData: (item: T | null) => void,
    onErr?: (err: unknown) => void,
  ): Unsubscribe {
    const fullPath = `${path}/${id}`;
    return onSnapshot(
      doc(this.db, path, id),
      (snapshot) => {
        onData(snapshot.exists() ? (snapshot.data() as T) : null);
      },
      (error) => {
        if (onErr) {
          onErr(error);
          return;
        }
        this.handleFirestoreError(error, OperationType.GET, fullPath);
      },
    );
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
          return;
        }
        this.handleFirestoreError(error, OperationType.LIST, path);
      },
    );
  }
}
