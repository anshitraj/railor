export function ServiceNotice({ prices = false }: { prices?: boolean }) {
  return (
    <section role="status" className="mx-auto w-full max-w-lg rounded-3xl border border-[var(--color-line)] bg-white p-6 text-left text-[var(--color-ink)] shadow-sm">
      <h2 className="text-xl font-semibold">{prices ? "Live prices are temporarily unavailable" : "This service is temporarily unavailable"}</h2>
      <p className="mt-2 text-sm leading-relaxed">
        {prices ? "We can’t confirm current fees or payouts. Check directly with the provider before sending." : "Please try again later. You can still browse our guides and provider directory."}
      </p>
      <div className="mt-4 flex flex-wrap gap-3 text-sm font-semibold">
        <a className="inline-flex min-h-11 items-center rounded-full bg-[var(--color-ink)] px-5 text-white" href="/providers">Browse providers</a>
        <a className="inline-flex min-h-11 items-center px-2 underline" href="/guides">Read guides</a>
      </div>
    </section>
  );
}
