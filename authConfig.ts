
import * as AuthSession from "expo-auth-session";
import * as SecureStore from "expo-secure-store";

export const COGNITO_CONFIG = {
  clientId: "29c7b8ji1ja43b7jt4opregn1g",
  issuer:
    "https://cognito-idp.ap-south-1.amazonaws.com/ap-south-1_ODJBNDtG8",
  domain:
    "https://ap-south-1odjbndtg8.auth.ap-south-1.amazoncognito.com",
  scopes: ["openid", "email"],
};

export const redirectUri = AuthSession.makeRedirectUri({
  scheme: "keptword",
});

const TOKEN_KEY = "keptword_auth_tokens";

export type AuthTokens = {
  accessToken: string;
  idToken: string;
  refreshToken?: string;
  expiresAt: number;
};

export async function saveTokens(tokens: AuthTokens) {
  await SecureStore.setItemAsync(TOKEN_KEY, JSON.stringify(tokens));
}

export async function getTokens(): Promise<AuthTokens | null> {
  const stored = await SecureStore.getItemAsync(TOKEN_KEY);

  if (!stored) {
    return null;
  }

  try {
    return JSON.parse(stored) as AuthTokens;
  } catch {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    return null;
  }
}

export async function clearTokens() {
  await SecureStore.deleteItemAsync(TOKEN_KEY);
}
