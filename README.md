README.md (Updated)
PGR2 - The AI-Native Image Editor
Our Mission & Motto

Our mission is to build the fastest, most intuitive AI-powered image editor on the market.

Our motto is: "Drastic Results, Effortless Control."

We are a 100% AI-native platform designed for content creators, marketers, and enthusiasts who need professional-quality results without a steep learning curve. We focus on transformative editing and restoration—the tasks where AI provides a 10x improvement over traditional tools. Every feature is an API call to a state-of-the-art AI model; every click is a powerful command.

Current Status & Project Accomplishments

The project has achieved its core foundational goals, establishing a complete end-to-end application.

A Complete, Database-Driven Authentication System: A robust, two-phase login flow has been implemented, supporting both traditional credentials and official Google OAuth 2.0 sign-in. The entire system is powered by a Next.js backend connected to a Neon PostgreSQL database, providing a secure and professional user onboarding experience.

All Core Editing Tools Are Fully Functional: This includes "Create", "Colorize", "Enhance", and the "Magic Fill" tool.

We now have a complete application with a secure, persistent entry point, a dynamic user interface, and a fully-wired backend API capable of generating and editing images via eight distinct AI models.

Key Accomplished Features:
Secure, Multi-Factor Authentication (MFA) with Full Validation:

Backend Persistence: All user data is securely managed in a Neon PostgreSQL database. User accounts are persistent, and passwords for credential-based sign-ups are securely hashed using bcrypt.

Phase 1 (Identity):

Credential-based: Users can sign up with a username, email, and password. The backend API validates the data, checks for existing users, and creates a new record in the User table.

Google OAuth 2.0: Users can sign in with real Google Sign-In via @react-oauth/google. The backend API finds or creates a user record based on their Google email, flagging the account as a Google user by setting password_hash to 'G'.

Intelligent Phase 2 (Verification):

New Users: All login paths for new users converge on a mandatory phone number verification step to complete the sign-in process.

Existing Users: If a returning user has already verified their phone number, the OTP step is automatically and securely skipped, providing a frictionless login experience.

Client & Server Validation: The authentication flow is validated client-side with zod and react-hook-form for instant feedback, with final, authoritative validation occurring on the Next.js server before any database operations.

Live Multi-Model API Integration & Professional UI:

API Integration: The application is connected to eight different Replicate models across four fully functional tools.

Unified Secure Proxy: To protect API keys, all AI interactions are handled by custom Next.js API routes.

UI & Workflow: A professional, resizable three-panel layout with a multi-tab document interface and full canvas support (zoom/pan/download).

Authentication & Data Flow

The application enforces a secure, validated, and intelligent authentication flow.

Conditional Rendering: The root page (/) checks the user's authentication state via AuthContext. If unauthenticated, it renders the login flow.

Phase 1: Identity Verification

The LoginSignUpForm captures user input or triggers the Google OAuth flow.

A POST request is sent to the backend (/api/auth/register or /api/auth/login).

The backend performs database operations and returns a JSON response containing username, email, and a crucial phone_verified boolean flag.

Conditional Logic Branch:

Path A (Verified User): If the API returns phone_verified: true, the frontend knows to skip the OTP step. It makes a second, quick POST request to /api/auth/complete-verification (with phoneNumber: null) to securely fetch the full user object.

Path B (New User): If the API returns phone_verified: false, the frontend proceeds to the OtpForm. The user enters their phone number and a (mock) OTP. A POST request is sent to /api/auth/complete-verification with the phone number, which updates the user's record in the database.

Session Creation & Access

In both paths, the /api/auth/complete-verification endpoint returns the complete, authenticated User object.

The client-side AuthContext is updated with this User object.

The user is now fully authenticated, and the EditorInterface is rendered.

Database Schema

The core user data is stored in a single User table in our Neon PostgreSQL database, using conventional snake_case naming to prevent errors.

Generated sql
-- The definitive schema for the User table
CREATE TABLE "User" (
    id SERIAL PRIMARY KEY,
    user_name TEXT,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT,
    tokens INTEGER DEFAULT 50,
    created_at TIMESTAMPTZ DEFAULT NOW(), -- Automatically records the creation date and time
    last_seen TIMESTAMPTZ,
    email_verified BOOLEAN DEFAULT FALSE,
    phone_verified BOOLEAN DEFAULT FALSE,
    phone_number VARCHAR(30) UNIQUE
);

File Structure

The project follows a standard Next.js structure with clear separation of concerns.

app/: Application Core

layout.tsx: Root layout, wrapping all providers.

page.tsx: Main page controller, orchestrating the authentication flow.

api/: Backend API Routes

auth/: Handles all user authentication (register, login, complete-verification).

Other routes proxy requests to AI model APIs.

components/: Custom React Components

EditorInterface.tsx: The main application UI.

auth/: Contains LoginSignUpForm.tsx and otp-form.tsx.

contexts/: Global State Management

auth-context.tsx: Manages the global user object and isAuthenticated state.

lib/: Core Logic & Utilities

db.ts: Configures the database client for Neon.

definitions.ts: Defines shared TypeScript types (User, AuthApiResponse).

password.ts: Utilities for bcrypt password hashing.

schemas.ts: All zod validation schemas for forms.

Next Steps

With a secure, validated authentication system and all core editing tools implemented, the focus shifts to refinement and advanced capabilities.

Evolve 'Magic Fill' to True Inpainting: Implement a canvas masking tool to allow users to paint over specific areas for the AI to modify.

Refine Error Handling: Implement more user-friendly server-side error notifications (e.g., using toasts/snackbars) instead of alert().

Real OTP Verification: Integrate a service like Twilio to send real SMS OTPs for phone verification.

Manage API Costs & Credits: Integrate the "Credits" display with the tokens column in the User table. Create API routes to deduct tokens for each AI operation and a payment flow to purchase more.