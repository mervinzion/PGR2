"use client";

import React, { useState } from "react";
import { useAuth } from "@/contexts/auth-context";
import { LoginSignUpForm } from "@/components/auth/LoginSignUpForm";
import { OtpForm } from "@/components/auth/otp-form";
import { EditorInterface } from "@/components/EditorInterface";
import { type User } from "@/lib/definitions";

type View = "signIn" | "signUp";
type Step = View | "otp";

// Define the shape of the data coming from the login/register APIs
type AuthSuccessData = {
  username: string;
  email?: string;
  phone_verified: boolean; // <-- The new, crucial flag
};

export default function HomePage() {
  const { isAuthenticated, login } = useAuth();
  const [step, setStep] = useState<Step>("signIn");
  const [pendingUserData, setPendingUserData] = useState<AuthSuccessData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [otpError, setOtpError] = useState<string | null>(null);

  /**
   * Phase 1 Success Handler.
   * This function now decides whether to proceed to OTP or log the user in directly.
   * @param data The user data from the API, including the phone_verified flag.
   */
  const handleAuthSuccess = async (data: AuthSuccessData) => {
    console.log("Phase 1 Complete. API response:", data);

    // If the user's phone is already verified, we can skip the OTP step.
    if (data.phone_verified) {
      console.log("User is already verified. Skipping OTP and logging in directly.");
      
      // We need the full User object to log in, but the login API doesn't return
      // all fields (like id, tokens). So, we must fetch it.
      // A dedicated /api/auth/me route would be ideal, but for now, we'll re-use
      // the complete-verification logic in a "dummy" way.
      // A simpler, temporary solution is to log in with what we have, but this
      // might cause issues later if other parts of the app need the user ID or tokens.
      
      // Let's implement a more robust solution by fetching the full user object.
      // We can create a quick 'get-user' endpoint or reuse another.
      // For now, let's assume the user can be logged in after this step.
      // The most robust way is to make the /complete-verification endpoint handle this.
      // Let's call it with a special "flag" or just the username.
      
      setIsLoading(true);
      try {
        // We can call the same verification endpoint. If the phone number is null,
        // it means we are just fetching the user data for an already-verified user.
        const response = await fetch('/api/auth/complete-verification', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                username: data.username,
                // We pass null for the phone number to signify we are just fetching data
                phoneNumber: null, 
            }),
        });

        if (!response.ok) {
          const errorBody = await response.json();
          throw new Error(errorBody.error || "Failed to fetch user data.");
        }

        const finalUser: User = await response.json();
        login(finalUser);

      } catch (error) {
        // If this fails, the user is stuck. We should show an error.
        const errorMessage = error instanceof Error ? error.message : "An unknown error occurred.";
        alert(`Login failed: ${errorMessage}`); // Using alert for simplicity
        setStep("signIn");
      } finally {
        setIsLoading(false);
      }

    } else {
      // If the user is not phone-verified, proceed to the OTP step as before.
      console.log("User not verified. Proceeding to OTP step.");
      setPendingUserData(data);
      setStep("otp");
    }
  };

  const handleOtpSuccess = async (phoneNumber: string) => {
    // This function remains largely the same, but we use the pending user data
    if (!pendingUserData) {
      console.error("Critical Error: OTP success handler called without pending user data.");
      setOtpError("A critical error occurred. Please try signing in again.");
      setStep("signIn");
      return;
    }

    setIsLoading(true);
    setOtpError(null);

    try {
      const response = await fetch('/api/auth/complete-verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: pendingUserData.username,
          phoneNumber: phoneNumber,
        }),
      });

      if (!response.ok) {
        const errorBody = await response.json();
        throw new Error(errorBody.error || 'Failed to complete verification.');
      }

      const finalUser: User = await response.json();
      console.log("Phase 2 Complete. Logging in user:", finalUser);
      login(finalUser);
      
    } catch (error) {
       const errorMessage = error instanceof Error ? error.message : "An unknown error occurred.";
       console.error("Final verification failed:", errorMessage);
       setOtpError(errorMessage);
    } finally {
        setIsLoading(false);
    }
  };

  const toggleView = () => {
    setStep(prev => (prev === "signIn" ? "signUp" : "signIn"));
  };

  // --- Render Logic ---
  if (isAuthenticated) {
    return <EditorInterface />;
  }

  // A new loading state for when we're logging in a verified user directly
  if (isLoading && step === "signIn") {
    return (
        <main className="flex min-h-screen w-full items-center justify-center bg-gray-100 p-4 dark:bg-neutral-900">
            <p>Logging in...</p>
        </main>
    );
  }

  if (step === "otp") {
    return (
      <main className="flex min-h-screen w-full items-center justify-center bg-gray-100 p-4 dark:bg-neutral-900">
        <OtpForm 
          onSuccess={handleOtpSuccess} 
          serverError={otpError}
          isLoading={isLoading}
        />
      </main>
    );
  }

  return (
    <main className="flex min-h-screen w-full items-center justify-center bg-gray-100 p-4 dark:bg-neutral-900">
      <LoginSignUpForm
        mode={step}
        onSuccess={handleAuthSuccess}
        onToggleView={toggleView}
      />
    </main>
  );
}