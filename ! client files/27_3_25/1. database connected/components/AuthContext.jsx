// Modified AuthContext.jsx to work with simplified FastAPI
import React, { createContext, useState, useContext, useEffect } from 'react';
import { jwtDecode } from 'jwt-decode';

// Create an authentication context
const AuthContext = createContext(null);

// API URL - change this to your FastAPI server address
const API_URL = 'http://localhost:8000';

export const AuthProvider = ({ children }) => {
  const [currentUser, setCurrentUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Check if user is logged in from localStorage on initial load
  useEffect(() => {
    const checkAuth = async () => {
      const savedUser = localStorage.getItem('currentUser');
      if (savedUser) {
        try {
          const userData = JSON.parse(savedUser);
          setCurrentUser(userData);
        } catch (error) {
          console.error("Error parsing saved user:", error);
          localStorage.removeItem('currentUser');
        }
      }
      setLoading(false);
    };
    
    checkAuth();
  }, []);

  // Sign up function
  const signup = async (email, password, userName = '') => {
    try {
      const response = await fetch(`${API_URL}/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          email,
          user_name: userName || email.split('@')[0], // Use part of email as default username
          password
        })
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || 'Registration failed');
      }
      
      const data = await response.json();
      console.log("Registration successful:", data);
      
      // Save user data to localStorage and state
      setCurrentUser(data.user);
      localStorage.setItem('currentUser', JSON.stringify(data.user));
      
      return data.user;
    } catch (error) {
      console.error("Signup error:", error);
      throw error;
    }
  };

  // Login function - simplified for demo
  const login = async (email, password) => {
    try {
      // This is a simplified login for demo purposes
      // In a real app, you would validate credentials with the backend
      const response = await fetch(`${API_URL}/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          email,
          password
        })
      });
      
      if (!response.ok) {
        // For this demo, we'll handle "User already exists" as a successful login
        if (response.status === 400) {
          const errorData = await response.json();
          if (errorData.detail === "User with this email already exists") {
            // Fetch user data
            const userResponse = await fetch(`${API_URL}/debug-log`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json'
              },
              body: JSON.stringify({ action: "login_attempt", email })
            });
            
            // In a real app, you would validate credentials
            // For this demo, we're just setting the user based on email
            const userData = { 
              email,
              user_name: email.split('@')[0],
              tokens: 50
            };
            
            setCurrentUser(userData);
            localStorage.setItem('currentUser', JSON.stringify(userData));
            return userData;
          }
        }
        
        throw new Error('Login failed');
      }
      
      const data = await response.json();
      setCurrentUser(data.user);
      localStorage.setItem('currentUser', JSON.stringify(data.user));
      return data.user;
    } catch (error) {
      console.error("Login error:", error);
      throw error;
    }
  };

  // Google login function
  const googleLogin = async (credential) => {
    try {
      // Decode the Google JWT
      const decodedUser = jwtDecode(credential);
      
      // Debug logging
      console.log("Google credential received:", credential.substring(0, 20) + "...");
      console.log("Decoded user data:", decodedUser);
      
      // Extract relevant fields
      const { email, name, picture, email_verified } = decodedUser;
      
      // Send to backend
      const response = await fetch(`${API_URL}/google-auth`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          email,
          name,
          picture,
          email_verified
        })
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || 'Google authentication failed');
      }
      
      const data = await response.json();
      console.log("Google auth response:", data);
      
      // Create user object
      const userData = {
        ...data.user,
        isGoogleUser: true
      };
      
      // Save to state and localStorage
      setCurrentUser(userData);
      localStorage.setItem('currentUser', JSON.stringify(userData));
      localStorage.setItem('googleToken', credential);
      
      return userData;
    } catch (error) {
      console.error("Google login error:", error);
      
      // Send error to debug endpoint
      try {
        await fetch(`${API_URL}/debug-log`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ 
            error: error.message,
            action: "google_login_error"
          })
        });
      } catch (e) {
        console.error("Failed to log error:", e);
      }
      
      throw error;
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