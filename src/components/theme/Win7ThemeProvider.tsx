"use client";

import { useEffect } from "react";
import { applyWin7Theme, getStoredWin7Theme } from "@/lib/win7-themes";

export function Win7ThemeProvider() {
  useEffect(() => {
    const stored = getStoredWin7Theme();
    applyWin7Theme(stored);
  }, []);

  return null;
}
