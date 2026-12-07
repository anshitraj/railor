/** A payment provider refused or did not answer. The message is for logs, never for the browser. */
export class BillingProviderError extends Error {
  constructor(message: string, readonly status?: number) { super(message); }
}
