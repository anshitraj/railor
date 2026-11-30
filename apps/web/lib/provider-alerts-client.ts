"use client";

import { useEffect, useState } from "react";
import type { ComplianceRule } from "@railor/core";

/**
 * Reviewed provider news alerts for the price pages, fetched once per page
 * load and shared by every row. Until they arrive (or if the request fails),
 * rows show the built-in compliance rules alone.
 */
let cache: ComplianceRule[] | null = null;
let pending: Promise<ComplianceRule[]> | null = null;
const listeners = new Set<(alerts: ComplianceRule[]) => void>();

function load(): Promise<ComplianceRule[]> {
  pending ??= fetch("/api/provider-alerts")
    .then((response) => (response.ok ? response.json() : { alerts: [] }))
    .then((body: { alerts?: ComplianceRule[] }) => (Array.isArray(body.alerts) ? body.alerts : []))
    .catch(() => [])
    .then((alerts) => {
      cache = alerts;
      listeners.forEach((listener) => listener(alerts));
      return alerts;
    });
  return pending;
}

const NONE: ComplianceRule[] = [];

export function useProviderAlerts(): ComplianceRule[] {
  const [alerts, setAlerts] = useState<ComplianceRule[]>(cache ?? NONE);
  useEffect(() => {
    if (cache) { setAlerts(cache); return; }
    listeners.add(setAlerts);
    void load();
    return () => { listeners.delete(setAlerts); };
  }, []);
  return alerts;
}
