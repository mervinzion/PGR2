"use client"

import * as React from "react"
import { ThemeProvider as NextThemesProvider } from "next-themes"

// This is a simpler and more stable way to get the props type
type ThemeProviderProps = React.ComponentProps<typeof NextThemesProvider>

export function ThemeProvider({ children, ...props }: ThemeProviderProps) {
  return <NextThemesProvider {...props}>{children}</NextThemesProvider>
}