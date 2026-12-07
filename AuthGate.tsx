import React, { useEffect, useRef, useState } from "react";
import {
    useSafeAreaInsets,
    SafeAreaProvider,
} from "react-native-safe-area-context";
import {
  ActivityIndicator,
  AppState,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import * as AuthSession from "expo-auth-session";
import * as WebBrowser from "expo-web-browser";

import {
  COGNITO_CONFIG,
  redirectUri,
  saveTokens,
  getTokens,
  clearTokens,
} from "./authConfig";

WebBrowser.maybeCompleteAuthSession();

type Props = {
  children: React.ReactNode;
};

export default function AuthGate({ children }: Props) {
  const discovery = AuthSession.useAutoDiscovery(
    COGNITO_CONFIG.issuer
  );

  const [request, response, promptAsync] =
    AuthSession.useAuthRequest(
      {
        clientId: COGNITO_CONFIG.clientId,
        redirectUri,
        responseType: AuthSession.ResponseType.Code,
        scopes: COGNITO_CONFIG.scopes,
        usePKCE: true,
      },
      discovery
    );

  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

  const handledCode = useRef<string | null>(null);
  const refreshInProgress = useRef(false);
  const insets = useSafeAreaInsets();

  // Refresh the access token using the saved Cognito refresh token.
  async function refreshSession() {
    if (!discovery || refreshInProgress.current) return;

    refreshInProgress.current = true;

    try {
      const tokens = await getTokens();

      if (!tokens?.refreshToken) {
        throw new Error("No refresh token is available.");
      }

      const refreshed = await AuthSession.refreshAsync(
        {
          clientId: COGNITO_CONFIG.clientId,
          refreshToken: tokens.refreshToken,
        },
        discovery
      );

      if (!refreshed.accessToken) {
        throw new Error("Cognito did not return a new access token.");
      }

      await saveTokens({
        accessToken: refreshed.accessToken,
        idToken: refreshed.idToken ?? tokens.idToken,
        refreshToken: refreshed.refreshToken ?? tokens.refreshToken,
        expiresAt:
          Date.now() + (refreshed.expiresIn ?? 3600) * 1000,
      });

      setErrorMessage("");
      setIsAuthenticated(true);
      return true;
    } catch (error) {
      console.warn("Session refresh could not be completed:", error);

      // Keep the local session during temporary network problems.
      // Do not delete tokens just because refreshing failed.
      setIsAuthenticated(true);
      setErrorMessage(
        "Your session needs refreshing. Check your internet connection."
      );

      return false;
    } finally {
      refreshInProgress.current = false;
    }
  }

  // Restore the saved session when the app starts.
  useEffect(() => {
    let mounted = true;

    async function restoreSession() {
      try {
        const tokens = await getTokens();

        if (!tokens) {
          return;
        }

        if (tokens.expiresAt > Date.now() + 2 * 60 * 1000) {
          if (mounted) setIsAuthenticated(true);
          return;
        }

        if (tokens.refreshToken && discovery) {
          await refreshSession();
        } else if (mounted) {
          // Keep the local session if the network or discovery
          // service is not ready yet.
          setIsAuthenticated(true);
        }
      } catch (error) {
        console.warn("Could not restore session:", error);
        if (mounted) {
          setErrorMessage("Could not check your saved session.");
        }
      } finally {
        if (mounted) setIsLoading(false);
      }
    }

    if (discovery) {
      restoreSession();
    }

    return () => {
      mounted = false;
    };
  }, [discovery]);

  // Check the session whenever the app returns to the foreground.
  useEffect(() => {
    const subscription = AppState.addEventListener(
      "change",
      async (nextState) => {
        if (nextState !== "active" || !discovery) return;

        const tokens = await getTokens();

        if (!tokens) return;

        if (tokens.expiresAt <= Date.now() + 2 * 60 * 1000) {
          await refreshSession();
        }
      }
    );

    return () => subscription.remove();
  }, [discovery]);

  // Exchange the authorization code for Cognito tokens.
  useEffect(() => {
    if (
      response?.type !== "success" ||
      !request ||
      !discovery
    ) {
      return;
    }

    const code = response.params.code;

    if (!code || handledCode.current === code) return;

    handledCode.current = code;

    async function exchangeCode() {
      try {
        setIsLoading(true);
        setErrorMessage("");

        if (!request?.codeVerifier) {
          throw new Error("PKCE verifier is unavailable.");
        }
        if (!discovery?.tokenEndpoint) {
            throw new Error("Cognito token endpoint is unavailable.");
        }
        const tokenResponse =
          await AuthSession.exchangeCodeAsync(
            {
              clientId: COGNITO_CONFIG.clientId,
              code,
              redirectUri,
              extraParams: {
                code_verifier: request.codeVerifier,
              },
            },
            discovery
          );

        if (!tokenResponse.accessToken || !tokenResponse.idToken) {
          throw new Error("Cognito did not return the required tokens.");
        }

        await saveTokens({
          accessToken: tokenResponse.accessToken,
          idToken: tokenResponse.idToken,
          refreshToken: tokenResponse.refreshToken,
          expiresAt:
            Date.now() + (tokenResponse.expiresIn ?? 3600) * 1000,
        });

        setIsAuthenticated(true);
      } catch (error) {
        console.error("Cognito token exchange failed:", error);
        setErrorMessage(
          "Sign-in could not be completed. Please try again."
        );
        handledCode.current = null;
      } finally {
        setIsLoading(false);
      }
    }

    exchangeCode();
  }, [response, request, discovery]);

  async function signIn() {
    try {
      setErrorMessage("");
      await promptAsync();
    } catch (error) {
      console.error("Cognito sign-in error:", error);
      setErrorMessage("Could not open the sign-in page.");
    }
  }

  async function signOut() {
    await clearTokens();
    setIsAuthenticated(false);
    setErrorMessage("");
  }

  if (isLoading) {
    return (
      <View style={styles.container}>
        <ActivityIndicator size="large" color="#0D9488" />
        <Text style={styles.subtitle}>Checking your session...</Text>
      </View>
    );
  }

  if (isAuthenticated) {
    return (
      <View style={{ flex: 1 }}>
        {children}

        <Pressable
            style={[
                styles.logoutButton,
                { top: insets.top + 8 },
            ]}
            onPress={signOut}
        >
            <Text style={styles.logoutText}>Sign out</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.logo}>
        <Text style={styles.logoText}>K</Text>
      </View>

      <Text style={styles.title}>Welcome to KeptWord</Text>

      <Text style={styles.subtitle}>
        Sign in to keep track of every conversation and commitment.
      </Text>

      <Pressable
        disabled={!request || !discovery}
        style={[
          styles.loginButton,
          (!request || !discovery) && { opacity: 0.5 },
        ]}
        onPress={signIn}
      >
        <Text style={styles.loginText}>Sign in with email</Text>
      </Pressable>

      {!!errorMessage && (
        <Text style={styles.error}>{errorMessage}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F5F7FA",
    justifyContent: "center",
    alignItems: "center",
    padding: 28,
  },
  logo: {
    width: 64,
    height: 64,
    borderRadius: 18,
    backgroundColor: "#0D9488",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 22,
  },
  logoText: {
    color: "#FFFFFF",
    fontSize: 34,
    fontWeight: "800",
  },
  title: {
    color: "#172B4D",
    fontSize: 25,
    fontWeight: "800",
    marginBottom: 10,
  },
  subtitle: {
    color: "#718096",
    fontSize: 14,
    textAlign: "center",
    lineHeight: 22,
    marginBottom: 28,
  },
  loginButton: {
    backgroundColor: "#0D9488",
    paddingVertical: 16,
    paddingHorizontal: 35,
    borderRadius: 13,
    width: "100%",
    alignItems: "center",
  },
  loginText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
  logoutButton: {
    position: "absolute",
    right: 12,
    backgroundColor: "#FFFFFF",
    padding: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#E5EAF0",
  },
  logoutText: {
    color: "#172B4D",
    fontSize: 12,
    fontWeight: "700",
  },
  error: {
    color: "#DC2626",
    fontSize: 13,
    textAlign: "center",
    marginTop: 18,
  },
});
