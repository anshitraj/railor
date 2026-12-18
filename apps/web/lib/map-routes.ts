import type { GlobalRoute, RouteMapProvider } from "@railor/core/route-map";

type MapData = {
  providers: RouteMapProvider[];
  routes: (Omit<GlobalRoute, "providers"> & { providers: number[] })[];
};

// Routes are immutable products of the shared capability graph. Retain the
// encoded version only for the lifetime of that graph, never a separate TTL.
const payloads = new WeakMap<GlobalRoute[], string>();

export function encodeMapRoutes(routes: GlobalRoute[]): string {
  const previous = payloads.get(routes);
  if (previous) return previous;
  const ids = new Map<string, number>();
  const providers: RouteMapProvider[] = [];
  function providerId(provider: RouteMapProvider) {
    // A slug alone is insufficient. Fees and eligibility vary by corridor.
    const key = JSON.stringify(provider);
    const id = ids.get(key);
    if (id !== undefined) return id;
    ids.set(key, providers.length);
    return providers.push(provider) - 1;
  }
  const data: MapData = {
    providers,
    routes: routes.map(route => ({ ...route, providers: route.providers.map(providerId) })),
  };
  const payload = JSON.stringify(data);
  payloads.set(routes, payload);
  return payload;
}

export function decodeMapRoutes(payload: string): GlobalRoute[] {
  const { routes, providers } = JSON.parse(payload) as MapData;
  return routes.map(route => ({ ...route, providers: route.providers.map(id => providers[id]!) }));
}
