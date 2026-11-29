"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { auth } from "~/lib/firebase/firebase";
import { onIdTokenChanged } from "firebase/auth";
import { syncIdTokenCookie } from "~/lib/idTokenCookie";
import { type AuthStatus, type AuthUser } from "~/types/auth";
import { resolveRole } from "~/lib/roles";

const AuthContext = createContext<AuthStatus>({
  user: null,
  loading: true,
  error: null,
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authStatus, setAuthStatus] = useState<AuthStatus>({
    user: null,
    loading: true,
    error: null,
  });

  useEffect(() => {
    const unsubscribe = onIdTokenChanged(
      auth,
      (firebaseUser) =>
        void (async () => {
          try {
            if (firebaseUser) {
              // Get the ID token with claims
              const tokenResult = await firebaseUser.getIdTokenResult();
              syncIdTokenCookie(tokenResult.token);

              const authUser: AuthUser = {
                uid: firebaseUser.uid,
                email: firebaseUser.email,
                displayName: firebaseUser.displayName,
                photoURL: firebaseUser.photoURL,
                role: resolveRole(tokenResult.claims),
                permissions: (tokenResult.claims.permissions as string[]) ?? [],
              };

              setAuthStatus({
                user: authUser,
                loading: false,
                error: null,
              });
            } else {
              syncIdTokenCookie(null);
              setAuthStatus({
                user: null,
                loading: false,
                error: null,
              });
            }
          } catch (error) {
            setAuthStatus({
              user: null,
              loading: false,
              error: error as Error,
            });
          }
        })(),
      (error) => {
        setAuthStatus({
          user: null,
          loading: false,
          error: error,
        });
      },
    );

    return () => unsubscribe();
  }, []);

  return (
    <AuthContext.Provider value={authStatus}>{children}</AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
