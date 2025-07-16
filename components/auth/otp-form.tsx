"use client";

import React, { useState } from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { phoneSchema, otpSchema, type PhoneFormValues, type OtpFormValues } from "@/lib/schemas";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import PhoneInput from 'react-phone-number-input';
import { IconAlertCircle, IconLoader } from "@tabler/icons-react";

interface OtpFormProps {
  onSuccess: (phoneNumber: string) => void;
  // This is a new prop to handle errors from the parent (e.g., phone number already exists)
  serverError: string | null;
  isLoading: boolean;
}

// ... LabelInputContainer remains the same ...
const LabelInputContainer = ({ children, className }: { children: React.ReactNode; className?: string }) => {
  return (
    <div className={cn("flex w-full flex-col space-y-2", className)}>
      {children}
    </div>
  );
};

export function OtpForm({ onSuccess, serverError, isLoading }: OtpFormProps) {
  const [step, setStep] = useState<'enterNumber' | 'enterOtp'>('enterNumber');
  const [confirmedPhoneNumber, setConfirmedPhoneNumber] = useState<string>("");

  const { control: phoneControl, handleSubmit: handlePhoneSubmit, formState: { errors: phoneErrors } } = useForm<PhoneFormValues>({
    resolver: zodResolver(phoneSchema),
  });

  const { control: otpControl, handleSubmit: handleOtpSubmit, formState: { errors: otpErrors } } = useForm<OtpFormValues>({
    resolver: zodResolver(otpSchema),
  });

  // Mock sending code, in a real app this would be an API call
  const processPhoneNumber = (data: PhoneFormValues) => {
    setConfirmedPhoneNumber(data.phoneNumber);
    console.log(`"Sending" OTP to ${data.phoneNumber}`);
    setStep('enterOtp');
  };

  // The actual verification is now handled by the parent component (page.tsx)
  const processOtp = (data: OtpFormValues) => {
    console.log("OTP code entered:", data.otpValue);
    // In a real app you might verify the OTP code against a server first
    // For now, we assume it's correct and proceed to the final verification step
    onSuccess(confirmedPhoneNumber);
  };

  return (
    <div className="shadow-input mx-auto w-full max-w-md rounded-2xl bg-white p-4 dark:bg-black md:p-8">
      {step === 'enterNumber' ? (
        <>
          <h2 className="text-xl font-bold text-neutral-800 dark:text-neutral-200">
            Phone Verification
          </h2>
          <p className="mt-2 max-w-sm text-sm text-neutral-600 dark:text-neutral-300">
            Step 2: Please enter your phone number to receive a verification code.
          </p>
          <form className="my-8" onSubmit={handlePhoneSubmit(processPhoneNumber)}>
            <LabelInputContainer className="mb-4">
              <Label htmlFor="phone">Phone Number</Label>
              <Controller
                name="phoneNumber"
                control={phoneControl}
                render={({ field }) => (
                  <PhoneInput
                    {...field}
                    id="phone"
                    international
                    withCountryCallingCode
                    defaultCountry="US"
                    className="phone-input"
                    countrySelectProps={{ className: "country-select-list" }}
                  />
                )}
              />
              {phoneErrors.phoneNumber && (
                <p className="flex items-center gap-1 text-sm text-red-500 mt-2">
                  <IconAlertCircle size={16} /> {phoneErrors.phoneNumber.message}
                </p>
              )}
            </LabelInputContainer>
            <Button type="submit" className="w-full">
              Send Code
            </Button>
          </form>
        </>
      ) : (
        <>
          <h2 className="text-xl font-bold text-neutral-800 dark:text-neutral-200">
            Enter Verification Code
          </h2>
          <p className="mt-2 max-w-sm text-sm text-neutral-600 dark:text-neutral-300">
            A 6-digit code was sent to <span className="font-semibold">{confirmedPhoneNumber}</span>.
          </p>
          {serverError && (
              <div className="mt-4 flex items-center gap-2 rounded-md bg-red-500/10 p-3 text-sm text-red-500">
                  <IconAlertCircle size={16} /> {serverError}
              </div>
          )}
          <form onSubmit={handleOtpSubmit(processOtp)} className="my-8 flex flex-col items-center gap-4">
            <Controller
              name="otpValue"
              control={otpControl}
              render={({ field }) => (
                <InputOTP maxLength={6} {...field} disabled={isLoading}>
                  <InputOTPGroup>
                    <InputOTPSlot index={0} />
                    <InputOTPSlot index={1} />
                    <InputOTPSlot index={2} />
                    <InputOTPSlot index={3} />
                    <InputOTPSlot index={4} />
                    <InputOTPSlot index={5} />
                  </InputOTPGroup>
                </InputOTP>
              )}
            />
            {otpErrors.otpValue && (
              <p className="flex items-center gap-1 text-sm text-red-500">
                <IconAlertCircle size={16} /> {otpErrors.otpValue.message}
              </p>
            )}
            <Button type="submit" className="w-full mt-4" disabled={isLoading}>
              {isLoading ? <IconLoader className="mx-auto h-6 w-6 animate-spin" /> : 'Verify Account'}
            </Button>
          </form>
        </>
      )}
    </div>
  );
}