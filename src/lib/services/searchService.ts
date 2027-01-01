import type { Trip, TripSearchQuery, City, Operator } from "@/types";
import { cities } from "@/lib/fixtures/cities";
import { operators } from "@/lib/fixtures/operators";
import { trips, getTripsByRoute } from "@/lib/fixtures/trips";
import { CITY_AREA_ID, fetchBeTrip, fetchTripFilters, searchBeTrips, searchTripPage } from "@/lib/api/tripApi";

// Backend trips by FE id (populates on search; lets the seats page resolve without refetch).
const beTripCache = new Map<string, Trip>();

async function searchLeg(originId: string, destinationId: string, departureDate: string) {
  const originAreaId = CITY_AREA_ID[originId];
  const destinationAreaId = CITY_AREA_ID[destinationId];
  if (originAreaId && destinationAreaId && originAreaId !== destinationAreaId) {
    const route = { originAreaId, destinationAreaId, departureDate };
    try {
      const [result, facets] = await Promise.all([
        searchTripPage(route),
        fetchTripFilters(route).catch(() => null),
      ]);
      for (const trip of result.trips) beTripCache.set(trip.id, trip);
      return { ...result, route, facets };
    } catch (error) {
      if (error instanceof Error && "status" in error) throw error;
    }
  }
  const trips = getTripsByRoute(originId, destinationId, departureDate);
  return { trips, total: trips.length, page: 1, limit: trips.length, route: null, facets: null };
}

export async function searchTrips(query: TripSearchQuery) {
  const [outbound, inbound] = await Promise.all([
    searchLeg(query.originId, query.destinationId, query.departureDate),
    query.tripType === "round-trip" && query.returnDate
      ? searchLeg(query.destinationId, query.originId, query.returnDate)
      : undefined,
  ]);
  return { outbound: outbound.trips, return: inbound?.trips, legs: { outbound, return: inbound } };
}

export async function getCities(): Promise<City[]> {
  return cities;
}

export async function getOperators(): Promise<Operator[]> {
  return operators;
}

export function getOperator(id: string): Operator | undefined {
  return operators.find((op) => op.id === id);
}

export function getTripById(id: string): Trip | undefined {
  if (id === "trip-1" || id === "sample-trip" || id === "demo") return trips[0];
  return beTripCache.get(id) ?? trips.find((t) => t.id === id || t.id.includes(id));
}

// Fetch hot / trending trips from the backend, falling back to distinct popular fixture trips.
export async function getHotTrips(limit = 3): Promise<Trip[]> {
  try {
    const found = await searchBeTrips({ limit });
    if (found.length > 0) {
      for (const t of found) beTripCache.set(t.id, t);
      return found;
    }
  } catch {
    // Backend unreachable — fall through to fixtures
  }
  const selected: Trip[] = [];
  const seenRoutes = new Set<string>();
  for (const t of trips) {
    const key = `${t.originId}-${t.destinationId}`;
    if (!seenRoutes.has(key)) {
      seenRoutes.add(key);
      selected.push(t);
      if (selected.length >= limit) break;
    }
  }
  return selected.length > 0 ? selected : trips.slice(0, limit);
}

// Async variant for direct loads (refresh/deep link): cache, fixtures, then backend detail.
export async function getTripDetail(id: string): Promise<Trip | undefined> {
  const cached = getTripById(id);
  if (cached) return cached;
  if (!id.startsWith("be-")) {
    if (id.startsWith("trip-")) return trips[0];
    return undefined;
  }
  const numId = Number(id.slice("be-".length));
  if (!Number.isInteger(numId)) return undefined;
  try {
    const trip = await fetchBeTrip(numId);
    beTripCache.set(trip.id, trip);
    return trip;
  } catch {
    return trips[0];
  }
}
