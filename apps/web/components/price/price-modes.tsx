"use client";

import dynamic from "next/dynamic";

// Keep gateway fee schedules and stablecoin networks out of the bank calculator bundle.
export const GatewayCompare = dynamic(() => import("./gateway-compare").then(m => m.GatewayCompare));
export const GatewayLocked = dynamic(() => import("./gateway-compare").then(m => m.GatewayLocked));
export const StablecoinQuote = dynamic(() => import("./stablecoin-quote").then(m => m.StablecoinQuote));
