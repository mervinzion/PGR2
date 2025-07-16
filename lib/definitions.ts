export type User = {
  id: number;
  username: string;
  email: string | null;
  tokens: number;
  phone_verified: boolean;
};

// ADD THIS NEW EXPORTED TYPE
// This will be our single source of truth for the login API's success response.
export type AuthApiResponse = {
  username: string;
  email: string | null;
  phone_verified: boolean;
};