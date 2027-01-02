"use client";

import { useEffect } from "react";
import { clearOfflineData } from "../offline-worker";

/**
 * On the sign-in page: no one is signed in here, so nothing kept for offline stays (the service worker wipes them
 * too when it sees this page).
 */
export function ForgetOfflineData() {
  useEffect(() => {
    void clearOfflineData();
  }, []);
  return null;
}
