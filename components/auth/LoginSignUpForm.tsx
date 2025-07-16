"use client";
import React, { useState } from "react";
import { useForm } from "react-hook-form";
import axios from "axios";
import { IconBrandGoogle, IconAlertCircle, IconLoader } from "@tabler/icons-react";
import { useGoogleLogin } from "@react-oauth/google";
import { cn } from "@/lib/utils";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";

type User = {
  username: string;
  email?: string;
};

type AuthApiResponse = (User & { isVerified: true }) | { username: string; email?: string; isVerified: false };

type FormMode = "signIn" | "signUp";

interface LoginSignUpFormProps {
  mode: FormMode;
  onSuccess: (data: AuthApiResponse) => void;
  onToggleView: () => void;
}

const BottomGradient = () => (
  <>
    <span className="pointer-events-none absolute inset-x-0 -bottom-px block h-px w-full bg-gradient-to-r from-transparent via-cyan-500 to-transparent opacity-0 transition duration-500 group-hover/btn:opacity-100" />
    <span className="pointer-events-none absolute inset-x-10 -bottom-px mx-auto block h-px w-1/2 bg-gradient-to-r from-transparent via-indigo-500 to-transparent opacity-0 blur-sm transition duration-500 group-hover/btn:opacity-100" />
  </>
);

const LabelInputContainer = ({ children, className }: { children: React.ReactNode; className?: string }) => (
  <div className={cn("flex w-full flex-col space-y-2", className)}>{children}</div>
);

export function LoginSignUpForm({ mode, onSuccess, onToggleView }: LoginSignUpFormProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    defaultValues: { mode: mode, username: "", email: "", password: "" },
  });

  const processForm = async (data: any) => {
    setIsLoading(true);
    setServerError(null);
    const endpoint = mode === 'signUp' ? '/api/auth/register' : '/api/auth/login';
    const body = mode === 'signUp'
      ? { username: data.username, email: data.email, password: data.password }
      : { username: data.username, password: data.password };

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || 'An unexpected error occurred.');
      }

      if (mode === 'signUp') {
        result.isVerified = false;
      }
      onSuccess(result);
    } catch (error) {
      setServerError(error instanceof Error ? error.message : 'An unknown error occurred.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleSignIn = useGoogleLogin({
    onSuccess: async (tokenResponse) => {
      setIsLoading(true);
      setServerError(null);
      try {
        const userInfo = await axios.get('https://www.googleapis.com/oauth2/v3/userinfo', {
          headers: { Authorization: `Bearer ${tokenResponse.access_token}` },
        });

        const response = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            googleUser: {
              name: userInfo.data.name || userInfo.data.email,
              email: userInfo.data.email,
            },
          }),
        });

        const result = await response.json();
        if (!response.ok) {
          throw new Error(result.error || 'Google Sign-In failed.');
        }
        onSuccess(result);
      } catch (error) {
        console.error("Google Sign-In Error:", error);
        setServerError(error instanceof Error ? error.message : "An error occurred during Google sign-in.");
      } finally {
        setIsLoading(false);
      }
    },
    onError: (error) => {
      console.error('Google Login Failed:', error);
      setServerError("Google sign-in failed. Please try again.");
    },
  });

  return (
    <div className="shadow-input mx-auto w-full max-w-md rounded-2xl bg-white p-4 dark:bg-black md:p-8">
      <h2 className="text-xl font-bold text-neutral-800 dark:text-neutral-200">
        {mode === "signIn" ? "Welcome Back" : "Create an account"}
      </h2>
      <p className="mt-2 max-w-sm text-sm text-neutral-600 dark:text-neutral-300">
        {mode === "signIn" ? "Sign in to your account." : "Join PGR2 to start editing."}
      </p>
      {serverError && (
        <div className="mt-4 flex items-center gap-2 rounded-md bg-red-500/10 p-3 text-sm text-red-500">
          <IconAlertCircle size={16} /> {serverError}
        </div>
      )}
      <form className="my-8" onSubmit={handleSubmit(processForm)}>
        <input type="hidden" {...register("mode")} value={mode} />
        <LabelInputContainer className="mb-4">
          <Label htmlFor="username">Username</Label>
          <Input id="username" placeholder="tylerdurden" type="text" {...register("username")} disabled={isLoading} />
        </LabelInputContainer>
        {mode === 'signUp' && (
          <LabelInputContainer className="mb-4">
            <Label htmlFor="email">Email Address</Label>
            <Input id="email" placeholder="projectmayhem@fc.com" type="email" {...register("email")} disabled={isLoading} />
          </LabelInputContainer>
        )}
        <LabelInputContainer className="mb-4">
          <Label htmlFor="password">Password</Label>
          <Input id="password" placeholder="••••••••" type="password" {...register("password")} disabled={isLoading} />
        </LabelInputContainer>
        <button type="submit" disabled={isLoading} className="group/btn relative block h-10 w-full rounded-md bg-gradient-to-br from-black to-neutral-600 font-medium text-white shadow-[0px_1px_0px_0px_#ffffff40_inset,0px_-1px_0px_0px_#ffffff40_inset] disabled:opacity-50 dark:bg-zinc-800 dark:from-zinc-900 dark:to-zinc-900 dark:shadow-[0px_1px_0px_0px_#27272a_inset,0px_-1px_0px_0px_#27272a_inset]">
          {isLoading ? <IconLoader className="mx-auto h-6 w-6 animate-spin" /> : `${mode === "signIn" ? "Sign in" : "Sign up"} →`}
          <BottomGradient />
        </button>
        <div className="my-8 h-[1px] w-full bg-gradient-to-r from-transparent via-neutral-300 to-transparent dark:via-neutral-700" />

        <button type="button" onClick={() => handleGoogleSignIn()} disabled={isLoading} className="group/btn shadow-input relative flex h-10 w-full items-center justify-center space-x-2 rounded-md bg-gray-50 px-4 font-medium text-black disabled:opacity-50 dark:bg-zinc-900 dark:shadow-[0px_0px_1px_1px_#262626]">
          {isLoading ? <IconLoader className="h-4 w-4 animate-spin" /> : <IconBrandGoogle className="h-4 w-4 text-neutral-800 dark:text-neutral-300" />}
          <span className="text-sm text-neutral-700 dark:text-neutral-300">Sign in with Google</span>
          <BottomGradient />
        </button>
      </form>
      <div className="mt-4 text-center text-sm">
        {mode === "signIn" ? (
          <>No account yet? <button onClick={onToggleView} className="font-semibold text-blue-500 hover:underline">Sign up</button></>
        ) : (
          <>Already have an account? <button onClick={onToggleView} className="font-semibold text-blue-500 hover:underline">Sign in</button></>
        )}
      </div>
    </div>
  );
}
