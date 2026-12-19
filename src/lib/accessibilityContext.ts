import { createContext, useContext } from 'react';

export type CBMode = 'off' | 'protanopia' | 'deuteranopia' | 'tritanopia';

type Ctx = {
  cbMode: CBMode;
  setCbMode: (m: CBMode) => void;
  cbEnabled: boolean;
};

export const AccessibilityContext = createContext<Ctx | null>(null);

export function useAccessibility() {
  const ctx = useContext(AccessibilityContext);
  if (!ctx) throw new Error('useAccessibility must be used within AccessibilityProvider');
  return ctx;
}
