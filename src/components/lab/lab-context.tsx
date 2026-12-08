"use client";

import { createContext, useContext } from "react";
import type { Lab, RunMode, UiEvent } from "@/lib/lab/schema";

export type LabContextValue = {
  lab: Lab | null;
  events: UiEvent[];
  running: boolean;
  loading: boolean;
  error: string | null;
  logOpen: boolean;
  setLogOpen: (open: boolean) => void;
  refresh: () => Promise<void>;
  run: (mode: RunMode, prompt?: string) => Promise<void>;
  cancel: () => Promise<void>;
  rename: (title: string) => Promise<void>;
};

export const LabContext = createContext<LabContextValue | null>(null);

export function useLab(): LabContextValue {
  const value = useContext(LabContext);
  if (!value) throw new Error("useLab must be used inside a lab route.");
  return value;
}
