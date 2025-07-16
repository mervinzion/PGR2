"use client";

import React, { createContext, useContext, useState, ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { type User } from '@/lib/definitions'; // <-- IMPORT the correct User type

// REMOVE the local User type definition.

// Define the context's type using the imported User
type AuthContextType = {
  isAuthenticated: boolean;
  user: User | null;
  login: (userData: User) => void;
  logout: () => void;
};

// Create the context with a default value that matches the type
const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  // The state now correctly uses the imported User type
  const [user, setUser] = useState<User | null>(null);
  const router = useRouter();

  // The login function now correctly accepts the imported User type
  const login = (userData: User) => {
    setUser(userData);
  };

  const logout = () => {
    setUser(null);
    router.push('/');
  };

  const value = {
    isAuthenticated: !!user,
    user,
    login,
    logout
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}