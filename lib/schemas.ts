import { z } from 'zod';
import { isPossiblePhoneNumber } from 'react-phone-number-input';

// A single, unified schema for the authentication form.
export const authSchema = z.object({
  // We include a 'mode' field to let the validator know the context.
  mode: z.enum(['signIn', 'signUp']),
  username: z
    .string()
    .min(3, { message: "Username must be at least 3 characters." }),
  // Email is optional at the base level.
  email: z
    .string()
    .email({ message: "Please enter a valid email address." })
    .optional()
    .or(z.literal('')), // Allow empty string
  password: z
    .string()
    .min(8, { message: "Password must be at least 8 characters." }),
}).superRefine((data, ctx) => {
  // If we are in 'signUp' mode, then the 'email' field becomes required.
  if (data.mode === 'signUp' && !data.email) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['email'],
      message: 'Email is required for sign up.',
    });
  }
});

// Type inference from the single schema.
export type AuthFormValues = z.infer<typeof authSchema>;

// Schema for the Phone Number step.
export const phoneSchema = z.object({
    phoneNumber: z
      .string()
      .refine(isPossiblePhoneNumber, { message: "Please enter a valid phone number." }),
});

// Schema for the OTP step.
export const otpSchema = z.object({
    otpValue: z
      .string()
      .length(6, { message: "The code must be 6 digits." }),
});

export type PhoneFormValues = z.infer<typeof phoneSchema>;
export type OtpFormValues = z.infer<typeof otpSchema>;