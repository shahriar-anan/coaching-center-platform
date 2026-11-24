"use client";

import { useSyncExternalStore } from "react";
import type { LmsStaffRole } from "@/lib/api/lms/types";

/**
 * The preview bar's two switches (stage U): which student state the course pages show, and which staff role the staff course
 * pages act as. Kept in local storage, so a reload keeps them. Dev only: nothing reads this outside the preview.
 */
export type PreviewScenario =
  | "VISITOR"
  | "SIGNED_IN"
  | "PAID"
  | "INSTALMENT_OK"
  | "DUE_SOON"
  | "GRACE"
  | "LOCKED"
  | "ENDED";

export const PREVIEW_SCENARIOS: PreviewScenario[] = [
  "VISITOR",
  "SIGNED_IN",
  "PAID",
  "INSTALMENT_OK",
  "DUE_SOON",
  "GRACE",
  "LOCKED",
  "ENDED",
];

export const PREVIEW_ROLES: LmsStaffRole[] = ["MASTER_ADMIN", "SYSTEM_ADMIN", "INSTRUCTOR"];

export type PreviewState = { scenario: PreviewScenario; role: LmsStaffRole };

const KEY = "lms-preview-state";
const DEFAULT_STATE: PreviewState = { scenario: "INSTALMENT_OK", role: "MASTER_ADMIN" };

let memory: PreviewState | null = null;
const listeners = new Set<() => void>();

function read(): PreviewState {
  if (memory) return memory;
  if (typeof window === "undefined") return DEFAULT_STATE;
  try {
    const parsed = JSON.parse(window.localStorage.getItem(KEY) ?? "null") as Partial<PreviewState> | null;
    memory = {
      scenario: PREVIEW_SCENARIOS.includes(parsed?.scenario as PreviewScenario) ? (parsed!.scenario as PreviewScenario) : DEFAULT_STATE.scenario,
      role: PREVIEW_ROLES.includes(parsed?.role as LmsStaffRole) ? (parsed!.role as LmsStaffRole) : DEFAULT_STATE.role,
    };
  } catch {
    memory = DEFAULT_STATE;
  }
  return memory;
}

export function previewState(): PreviewState {
  return read();
}

export function setPreviewState(next: Partial<PreviewState>): void {
  memory = { ...read(), ...next };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(memory));
  } catch {
    /* storage blocked: the choice holds for this visit */
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function usePreviewState(): PreviewState {
  return useSyncExternalStore(subscribe, read, () => DEFAULT_STATE);
}
