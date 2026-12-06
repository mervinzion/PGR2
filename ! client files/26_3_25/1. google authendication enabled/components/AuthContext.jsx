// AuthContext.jsx
import React, { createContext, useState, useContext, useEffect } from 'react';
import { jwtDecode } from 'jwt-decode';

// Create an authentication context
const AuthContext = createContext(null);

// Dummy credentials for testing
const DUMMY_USERS = [
  { email: 'test@example.com', password: 'password123' },
  { email: 'user@example.com', password: 'user123' }
];

export const AuthProvider = ({ children }) => {
  const [currentUser, setCurrentUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Check if user is logged in from localStorage on initial load
  useEffect(() => {
    const user = localStorage.getItem('currentUser');
    if (user) {
      setCurrentUser(JSON.parse(user));
    }
    setLoading(false);
  }, []);

  // Sign up function
  const signup = (email, password) => {
    // Check if user already exists
    if (DUMMY_USERS.some(user => user.email === email)) {
      throw new Error('User already exists');
    }
    
    // Add new user to dummy users (this would be a server call in a real app)
    DUMMY_USERS.push({ email, password });
    
    // Log in the user after signup
    return login(email, password);
  };

  // Login function
  const login = (email, password) => {
    // Find user in dummy database
    const user = DUMMY_USERS.find(user => 
      user.email === email && user.password === password
    );
    
    if (!user) {
      throw new Error('Invalid email or password');
    }
    
    // Set current user (excluding password)
    const userData = { email: user.email };
    setCurrentUser(userData);
    localStorage.setItem('currentUser', JSON.stringify(userData));
    return userData;
  };

  // Google login function
  const googleLogin = (credential) => {
    try {
      // Decode the JWT token from Google
      const decodedUser = jwtDecode(credential);
      
      // Create a user object based on Google profile
      const userData = { 
        email: decodedUser.email,
        name: decodedUser.name,
        picture: decodedUser.picture,
        googleId: decodedUser.sub,
        isGoogleUser: true
      };
      
      // Save the user to localStorage
      setCurrentUser(userData);
      localStorage.setItem('currentUser', JSON.stringify(userData));
      localStorage.setItem('googleToken', credential); // Store the Google token
      
      return userData;
    } catch (error) {
      console.error("Error during Google login:", error);
      throw new Error("Failed to process Google login");
    }
  };

  // Logout function
  const logout = () => {
    setCurrentUser(null);
    localStorage.removeItem('currentUser');
    localStorage.removeItem('googleToken');
  };

  const value = {
    currentUser,
    signup,
    login,
    googleLogin,
    logout,
    loading
  };

  return (
    <AuthContext.Provider value={value}>
      {!loading && children}
    </AuthContext.Provider>
  );
};

// Custom hook to use the auth context
export const useAuth = () => {
  return useContext(AuthContext);
};