"use client";

import { useState, useMemo, useEffect } from "react";
import { useRouter } from "next/navigation";
import { SlidersHorizontal, ArrowLeft, MapPin, Check, ArrowRight } from "lucide-react";
import { cn } from "cnfast";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCities } from "@/hooks/useCities";
import { searchTrips } from "@/lib/services/searchService";
import { operators as defaultOperators } from "@/lib/fixtures/operators";
import { searchTripPage } from "@/lib/api/tripApi";
import { VehicleTypePill } from "@/components/common/VehicleTypePill";
import { ResultsList } from "./ResultsList";
import { FilterPanel, type Filters } from "./FilterPanel";
import { PriceCalendar } from "./PriceCalendar";
import type { TripSearchQuery, Trip, Operator, VehicleType } from "@/types";
import { formatVND, getCityName, formatDuration } from "@/lib/format";
import { type SortOption, SORT_LABELS, EMPTY_FILTERS, TIME_SLOTS, TIME_SLOT_HOURS } from "@/lib/constants";
import { useLocale } from "@/contexts/LocaleContext";

interface ResultsPageShellProps {
  readonly query: TripSearchQuery;
  readonly initialTrips?: Awaited<ReturnType<typeof searchTrips>> | null;
  readonly initialOperators?: Operator[];
}

type TripPhase = "outbound" | "return";

export function ResultsPageShell({ query, initialTrips, initialOperators }: ResultsPageShellProps) {
  const router = useRouter();
  const { locale, t } = useLocale();
  const isRoundTrip = query.tripType === "round-trip";
  const [results, setResults] = useState(initialTrips);
  const [error, setError] = useState(initialTrips === null);
  const [page, setPage] = useState(1);
  const [response, setResponse] = useState<{
    request: typeof request;
    result?: Awaited<ReturnType<typeof searchTripPage>>;
  }>();
  const { cities } = useCities();
  const operators = initialOperators ?? defaultOperators;
  const [filters, updateFilters] = useState<Filters>(EMPTY_FILTERS);
  const [sort, setSort] = useState<SortOption>("departure-asc");
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  // Round-trip selection state
  const [selectedOutbound, setSelectedOutbound] = useState<Trip | null>(null);
  const [selectedReturn, setSelectedReturn] = useState<Trip | null>(null);
  const [phase, updatePhase] = useState<TripPhase>("outbound");

  useEffect(() => {
    if (initialTrips !== undefined) return;
    let mounted = true;
    searchTrips(query)
      .then((data) => { if (mounted) setResults(data); })
      .catch(() => { if (mounted) setError(true); });
    return () => { mounted = false; };
  }, [query, initialTrips]);

  function setFilters(next: Filters) {
    setPage(1);
    updateFilters(next);
  }

  function setPhase(next: TripPhase) {
    setFilters(EMPTY_FILTERS);
    setSelectedReturn(null);
    if (sort === "duration-asc" || sort === "rating-desc") setSort("departure-asc");
    updatePhase(next);
  }

  const leg = results?.legs[phase];
  const facets = leg?.facets;
  const request = useMemo(() => {
    if (!leg?.route || (filters === EMPTY_FILTERS && sort === "departure-asc" && page === 1)) return null;
    return { route: leg.route, filters, sort, page };
  }, [leg, filters, sort, page]);

  useEffect(() => {
    if (!request) return;
    let active = true;
    const timer = setTimeout(() => {
      searchTripPage(request.route, request.filters, request.sort, request.page)
        .then((result) => { if (active) setResponse({ request, result }); })
        .catch(() => { if (active) setResponse({ request }); });
    }, 200);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [request]);

  const loading = !results || (request && response?.request !== request);
  const current = request ? (response?.request === request ? response.result : undefined) : leg;

  function handleDateChange(date: string) {
    if (date === query.departureDate || phase !== "outbound") return;
    const params = new URLSearchParams({
      origin: query.originId,
      destination: query.destinationId,
      date,
      tripType: query.tripType,
    });
    if (query.returnDate) params.set("returnDate", query.returnDate);
    router.replace(`/results?${params.toString()}`);
  }

  const originCity = cities.find((c) => c.id === query.originId);
  const destinationCity = cities.find((c) => c.id === query.destinationId);

  const filterOperators = facets?.operators.map(({ id, name }) => ({
    id: String(id), name: name[locale] ?? name.vi ?? name.en ?? String(id),
    logoColor: "#64748b", rating: 0, totalReviews: 0,
  })) ?? operators;

  const filteredTrips = useMemo(() => {
    if (leg?.route) {
      const originId = phase === "outbound" ? query.originId : query.destinationId;
      const destinationId = phase === "outbound" ? query.destinationId : query.originId;
      return current?.trips.map((trip) => ({ ...trip, originId, destinationId })) ?? [];
    }
    const activeTrips = leg?.trips ?? [];
    const selectedOperators = new Set(filters.operators);
    const selectedBusTypes = new Set(filters.busTypes);
    const selectedVehicleTypes = new Set(filters.vehicleTypes ?? []);
    const selectedAmenities = filters.amenities ?? [];
    let result = [...activeTrips];

    // Filter by vehicle type (Limousine / Sleeper / Seat)
    if (selectedVehicleTypes.size > 0) {
      result = result.filter((trip) => {
        const vType =
          trip.vehicleType ??
          (trip.busType === "double-decker" ? "sleeper" : trip.busType === "premium" ? "limousine" : "seat");
        return selectedVehicleTypes.has(vType);
      });
    }

    // Filter by 24h departure time slots
    if (filters.timeOfDay.length > 0) {
      result = result.filter((trip) => {
        const hour = parseInt(trip.departureTime.split(":")[0]);
        return filters.timeOfDay.some((slot) => {
          const hours = TIME_SLOT_HOURS[slot];
          if (!hours) return false;
          const [start, end] = hours;
          return start < end ? hour >= start && hour < end : hour >= start || hour < end;
        });
      });
    }

    // Filter by max price
    if (filters.maxPrice !== null) {
      const maxPrice = filters.maxPrice;
      result = result.filter((trip) => trip.price <= maxPrice);
    }

    // Filter by operators
    if (filters.operators.length > 0) {
      result = result.filter((trip) => selectedOperators.has(trip.operatorId));
    }

    // Legacy bus types filter fallback
    if (filters.busTypes.length > 0) {
      result = result.filter((trip) => selectedBusTypes.has(trip.busType));
    }

    // Filter by amenities
    if (selectedAmenities.length > 0) {
      result = result.filter((trip) =>
        selectedAmenities.every((a) => trip.amenities.includes(a))
      );
    }

    // Filter by seat availability
    if (filters.onlyAvailable) {
      result = result.filter((trip) => trip.availableSeats > 0);
    }

    // Sorting
    switch (sort) {
      case "price-asc":
        result.sort((a, b) => a.price - b.price);
        break;
      case "price-desc":
        result.sort((a, b) => b.price - a.price);
        break;
      case "departure-asc":
        result.sort((a, b) => a.departureTime.localeCompare(b.departureTime));
        break;
      case "departure-desc":
        result.sort((a, b) => b.departureTime.localeCompare(a.departureTime));
        break;
      case "duration-asc":
        result.sort((a, b) => a.durationMinutes - b.durationMinutes);
        break;
      case "rating-desc": {
        const opRatingMap = new Map(operators.map((o) => [o.id, o.rating]));
        result.sort((a, b) => (opRatingMap.get(b.operatorId) ?? 0) - (opRatingMap.get(a.operatorId) ?? 0));
        break;
      }
    }

    return result;
  }, [filters, leg, current, sort, operators, phase, query]);

  const total = leg?.route ? current?.total ?? 0 : filteredTrips.length;
  const pageCount = current?.limit ? Math.ceil(total / current.limit) : 0;

  const filterPanel = !leg || (facets && !facets.price) ? null : leg.route && !facets ? (
    <p role="alert">{locale === "vi" ? "Không tải được bộ lọc." : "Could not load filters."}</p>
  ) : (
    <FilterPanel
      facets={facets}
      operators={filterOperators}
      filters={filters}
      onFiltersChange={setFilters}
      resultCount={total}
    />
  );

  function handleTripSelect(trip: Trip) {
    if (phase === "outbound") {
      setSelectedOutbound(trip);
      if (isRoundTrip) {
        setPhase("return");
      } else {
        router.push(`/trips/${trip.id}/seats`);
      }
    } else {
      setSelectedReturn(trip);
    }
  }

  function handleContinueToSeats() {
    if (selectedOutbound) {
      const params = new URLSearchParams();
      params.set("outboundTripId", selectedOutbound.id);
      if (isRoundTrip && selectedReturn) {
        params.set("returnTripId", selectedReturn.id);
      }
      router.push(`/trips/${selectedOutbound.id}/seats?${params.toString()}`);
    }
  }

  const canContinue = isRoundTrip ? (selectedOutbound && selectedReturn) : selectedOutbound;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      {/* Route header */}
      <div className="mb-6 rounded-3xl bg-muted/65 p-5 ring-1 ring-border sm:p-6">
        <Link
          href="/"
          className="mb-4 inline-flex min-h-9 items-center gap-2 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {t("results.newSearch")}
        </Link>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h1 className="flex flex-wrap items-center gap-2 text-2xl font-extrabold tracking-[-0.035em] sm:text-3xl">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary-light text-primary">
                <MapPin className="h-5 w-5" />
              </span>
              {phase === "outbound" ? (
                <>
                  {originCity?.name ?? query.originId}
                  <span className="text-muted-foreground">{isRoundTrip ? "⇄" : "→"}</span>
                  {destinationCity?.name ?? query.destinationId}
                </>
              ) : (
                <>
                  {destinationCity?.name ?? query.destinationId}
                  <span className="text-muted-foreground">←</span>
                  {originCity?.name ?? query.originId}
                </>
              )}
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {isRoundTrip ? t("results.roundTrip") : t("results.oneWay")} · {total} {t("results.coachesFound")}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Sheet open={mobileFiltersOpen} onOpenChange={setMobileFiltersOpen}>
              <SheetTrigger asChild>
                <Button variant="outline" size="lg" className="h-9 gap-1.5 rounded-xl px-3 text-[0.8125rem] font-medium lg:hidden">
                  <SlidersHorizontal className="mr-1 h-4 w-4" />
                  {t("results.filterTitle")}
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-80 overflow-y-auto">
                <SheetHeader>
                  <SheetTitle>{t("results.filterTitle")}</SheetTitle>
                </SheetHeader>
                <div className="mt-4">{filterPanel}</div>
              </SheetContent>
            </Sheet>
            <Select value={sort} onValueChange={(val) => { setPage(1); setSort(val as SortOption); }}>
              <SelectTrigger variant="outline" size="lg" className="h-9 w-fit gap-1.5 rounded-xl px-3 text-[0.8125rem] font-medium">
                <span className="text-muted-foreground mr-1">{t("results.sortBy")}</span>
                <SelectValue placeholder={SORT_LABELS[sort]}>{SORT_LABELS[sort]}</SelectValue>
              </SelectTrigger>
              <SelectContent align="end">
                {(Object.keys(SORT_LABELS) as SortOption[]).filter((option) => !leg?.route || (option !== "duration-asc" && option !== "rating-desc")).map((option) => (
                  <SelectItem key={option} value={option}>
                    {SORT_LABELS[option]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Active Filter Chips Bar */}
        {(filters.timeOfDay.length > 0 ||
          filters.maxPrice !== null ||
          filters.operators.length > 0 ||
          (filters.vehicleTypes && filters.vehicleTypes.length > 0) ||
          (filters.amenities && filters.amenities.length > 0) ||
          filters.onlyAvailable) && (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border/60 pt-3">
            <span className="text-[11px] font-bold text-muted-foreground">{t("results.filtering")}</span>

            {/* Vehicle types chips */}
            {filters.vehicleTypes?.map((vt) => (
              <button
                key={vt}
                type="button"
                onClick={() =>
                  setFilters({
                    ...filters,
                    vehicleTypes: filters.vehicleTypes.filter((v) => v !== vt),
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-2.5 py-1 text-xs font-semibold text-foreground shadow-2xs transition-transform duration-150 ease-out active:scale-[0.96] hover:border-destructive hover:text-destructive"
              >
                <span>{vt === "limousine" ? t("vehicle.limousine") : vt === "sleeper" ? t("vehicle.sleeper") : t("vehicle.seat")}</span>
                <span className="text-muted-foreground hover:text-destructive">×</span>
              </button>
            ))}

            {/* Time of day chips */}
            {filters.timeOfDay.map((slot) => {
              const info = TIME_SLOTS.find((s) => s.value === slot);
              const slotLabel = locale === "en" ? info?.label ?? slot : info?.labelVi ?? slot;
              return (
                <button
                  key={slot}
                  type="button"
                  onClick={() =>
                    setFilters({
                      ...filters,
                      timeOfDay: filters.timeOfDay.filter((s) => s !== slot),
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-2.5 py-1 text-xs font-semibold text-foreground shadow-2xs transition-transform duration-150 ease-out active:scale-[0.96] hover:border-destructive hover:text-destructive"
                >
                  <span>{slotLabel}</span>
                  <span className="text-muted-foreground hover:text-destructive">×</span>
                </button>
              );
            })}

            {/* Max price chip */}
            {filters.maxPrice !== null && (
              <button
                type="button"
                onClick={() => setFilters({ ...filters, maxPrice: null })}
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-2.5 py-1 text-xs font-semibold text-foreground shadow-2xs transition-transform duration-150 ease-out active:scale-[0.96] hover:border-destructive hover:text-destructive"
              >
                <span>{t("results.maxPriceChip")} {formatVND(filters.maxPrice)}</span>
                <span className="text-muted-foreground hover:text-destructive">×</span>
              </button>
            )}

            {/* Operator chips */}
            {filters.operators.map((opId) => {
              const op = filterOperators.find((o) => o.id === opId);
              return (
                <button
                  key={opId}
                  type="button"
                  onClick={() =>
                    setFilters({
                      ...filters,
                      operators: filters.operators.filter((o) => o !== opId),
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-2.5 py-1 text-xs font-semibold text-foreground shadow-2xs transition-transform duration-150 ease-out active:scale-[0.96] hover:border-destructive hover:text-destructive"
                >
                  <span>{op?.name ?? opId}</span>
                  <span className="text-muted-foreground hover:text-destructive">×</span>
                </button>
              );
            })}

            {/* Amenity chips */}
            {filters.amenities?.map((amenity) => (
              <button
                key={amenity}
                type="button"
                onClick={() =>
                  setFilters({
                    ...filters,
                    amenities: filters.amenities.filter((a) => a !== amenity),
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-2.5 py-1 text-xs font-semibold text-foreground shadow-2xs transition-transform duration-150 ease-out active:scale-[0.96] hover:border-destructive hover:text-destructive"
              >
                <span className="capitalize">{amenity}</span>
                <span className="text-muted-foreground hover:text-destructive">×</span>
              </button>
            ))}

            {/* Only available chip */}
            {filters.onlyAvailable && (
              <button
                type="button"
                onClick={() => setFilters({ ...filters, onlyAvailable: false })}
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-2.5 py-1 text-xs font-semibold text-foreground shadow-2xs transition-transform duration-150 ease-out active:scale-[0.96] hover:border-destructive hover:text-destructive"
              >
                <span>{t("results.onlyAvailableChip")}</span>
                <span className="text-muted-foreground hover:text-destructive">×</span>
              </button>
            )}

            <Button
              variant="ghost"
              size="xs"
              onClick={() => setFilters(EMPTY_FILTERS)}
              className="text-xs text-muted-foreground hover:text-destructive"
            >
              {t("results.clearAll")}
            </Button>
          </div>
        )}
      </div>

      {/* Round-trip step indicator */}
      {isRoundTrip && (
        <div className="mb-6 flex flex-col gap-4 rounded-2xl bg-surface p-5 shadow-card ring-1 ring-border sm:flex-row sm:items-center">
          {/* Step 1: Outbound */}
          <div className="flex flex-1 items-center gap-3">
            <div className={cn(
              "flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold transition-colors duration-200",
              selectedOutbound
                ? "bg-primary text-primary-foreground"
                : phase === "outbound"
                ? "border-2 border-primary text-primary"
                : "border-2 border-border text-muted-foreground"
            )}>
              {selectedOutbound ? <Check className="h-4 w-4" /> : "1"}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] uppercase tracking-wide text-text-subtle">
                Outbound · {originCity?.name ?? query.originId} → {destinationCity?.name ?? query.destinationId}
              </p>
              {selectedOutbound ? (
                <p className="truncate text-sm font-semibold">
                  {selectedOutbound.departureTime} · {formatVND(selectedOutbound.price)}
                </p>
              ) : (
                <p className="text-sm text-muted-foreground">
                  {phase === "outbound" ? "Select your outbound bus" : "Pending"}
                </p>
              )}
            </div>
            {selectedOutbound && phase === "return" && (
              <Button
                onClick={() => setPhase("outbound")}
                variant="link"
                size="sm"
                className="shrink-0 text-xs"
              >
                Change
              </Button>
            )}
          </div>

          {/* Divider */}
          <div className="hidden h-8 w-px bg-border sm:block" />

          {/* Step 2: Return */}
          <div className="flex flex-1 items-center gap-3">
            <div className={cn(
              "flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold transition-colors duration-200",
              selectedReturn
                ? "bg-primary text-primary-foreground"
                : phase === "return"
                ? "border-2 border-primary text-primary"
                : "border-2 border-border text-muted-foreground"
            )}>
              {selectedReturn ? <Check className="h-4 w-4" /> : "2"}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] uppercase tracking-wide text-text-subtle">
                Return · {destinationCity?.name ?? query.destinationId} → {originCity?.name ?? query.originId}
              </p>
              {selectedReturn ? (
                <p className="truncate text-sm font-semibold">
                  {selectedReturn.departureTime} · {formatVND(selectedReturn.price)}
                </p>
              ) : (
                <p className="text-sm text-muted-foreground">
                  {phase === "return" ? "Select your return bus" : "After outbound"}
                </p>
              )}
            </div>
          </div>

          {/* Continue button */}
          {canContinue && (
            <Button onClick={handleContinueToSeats} className="shrink-0">
              Continue
              <ArrowRight className="ml-1 h-4 w-4" />
            </Button>
          )}
        </div>
      )}

      {/* Price calendar — only in outbound phase */}
      {phase === "outbound" && (
        <div className="mb-6">
          <PriceCalendar
            currentDate={query.departureDate}
            onDateChange={handleDateChange}
          />
        </div>
      )}

      {/* Error state */}
      {error && (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-muted/40 p-12 text-center" role="alert">
          <p className="text-sm text-muted-foreground">
            Something went wrong loading results. Try your search again.
          </p>
          <Button variant="outline" className="mt-4" onClick={() => window.location.reload()}>
            Retry
          </Button>
        </div>
      )}

      {/* Results */}
      {!error && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[260px_1fr]">
          <aside className="hidden lg:block">
            <div className="sticky top-24">{filterPanel}</div>
          </aside>
          <div>
            {loading ? (
              <p role="status">{locale === "vi" ? "Đang tải…" : "Loading…"}</p>
            ) : request && !current ? (
              <div role="alert">
                <p>{locale === "vi" ? "Không tải được chuyến xe." : "Could not load trips."}</p>
                <Button onClick={() => updateFilters({ ...filters })}>
                  {locale === "vi" ? "Thử lại" : "Retry"}
                </Button>
              </div>
            ) : isRoundTrip ? (
              <div key={phase} className="space-y-3">
                {filteredTrips.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border p-16 text-center">
                    <p className="text-lg font-semibold">No {phase} buses found</p>
                    <p className="mt-2 text-sm text-muted-foreground">
                      {phase === "return"
                        ? "Try changing your return date or pick a different outbound trip."
                        : "Try a different date using the calendar above."}
                    </p>
                    {phase === "return" && (
                      <Button
                        variant="outline"
                        className="mt-4"
                        onClick={() => setPhase("outbound")}
                      >
                        Back to outbound
                      </Button>
                    )}
                  </div>
                ) : (
                  filteredTrips.map((trip) => {
                    const isSelected = (phase === "outbound" ? selectedOutbound : selectedReturn)?.id === trip.id;
                    return (
                      <SelectableTripCard
                        key={trip.id}
                        trip={trip}
                        operator={operators.find((op) => op.id === trip.operatorId)}
                        selected={isSelected}
                        onSelect={() => handleTripSelect(trip)}
                      />
                    );
                  })
                )}
              </div>
            ) : (
              <ResultsList trips={filteredTrips} operators={operators} />
            )}
            {!loading && pageCount > 1 && (
              <nav className="mt-4 flex items-center justify-center gap-4">
                <Button disabled={page <= 1} onClick={() => setPage(page - 1)}>
                  {locale === "vi" ? "Trang trước" : "Previous"}
                </Button>
                {page} / {pageCount}
                <Button disabled={page >= pageCount} onClick={() => setPage(page + 1)}>
                  {locale === "vi" ? "Trang sau" : "Next"}
                </Button>
              </nav>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/** Trip card with select button for round-trip flow */
function SelectableTripCard({
  trip,
  operator,
  selected,
  onSelect,
}: {
  trip: Trip;
  operator: Operator | undefined;
  selected: boolean;
  onSelect: () => void;
}) {
  const { t } = useLocale();
  const seatsLow = trip.availableSeats <= 5 && trip.availableSeats > 0;
  const hasStops = trip.stops.length > 2;
  const opName = trip.operatorName ?? operator?.name ?? t("hotTrips.operator");

  const vehicleType: VehicleType =
    trip.vehicleType ??
    (trip.busType === "double-decker" ? "sleeper" : trip.busType === "premium" ? "limousine" : "seat");

  return (
    <Card
      role="button"
      tabIndex={0}
      aria-label={`Select ${getCityName(trip.originId)} to ${getCityName(trip.destinationId)} at ${trip.departureTime}`}
      className={cn(
        "rounded-2xl border-2 p-4 sm:p-5 lg:p-6 transition-[border-color,box-shadow,background-color,transform] duration-150 ease-out cursor-pointer active:scale-[0.98] ring-0",
        selected
          ? "border-primary bg-primary/5 shadow-card-hover"
          : "border-border bg-surface hover:border-primary/30 hover:shadow-card-hover"
      )}
      onClick={onSelect}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onSelect();
        }
      }}
    >
      {/* Mobile Layout (< lg) */}
      <div className="flex flex-col gap-3 lg:hidden">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white text-xs font-bold shadow-2xs"
              style={{ backgroundColor: operator?.logoColor ?? "#64748b" }}
            >
              {opName.charAt(0) ?? "B"}
            </div>
            <p className="truncate text-xs font-bold text-foreground">
              {opName}
            </p>
          </div>
          <div className="shrink-0">
            <VehicleTypePill type={vehicleType} />
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 rounded-xl bg-muted/40 px-3.5 py-2.5 border border-border/40">
          <div className="text-left">
            <p className="text-lg font-black tracking-tight tabular-nums text-foreground">{trip.departureTime}</p>
            <p className="text-[11px] font-semibold text-muted-foreground truncate max-w-[85px] sm:max-w-none">{getCityName(trip.originId)}</p>
          </div>

          <div className="flex flex-1 flex-col items-center px-2">
            <span className="text-[11px] font-medium text-muted-foreground">{formatDuration(trip.durationMinutes)}</span>
            <div className="relative my-1 w-full flex items-center justify-center">
              <div className="h-px w-full bg-border" />
              <span className="absolute size-1.5 rounded-full bg-primary" />
            </div>
            <span className="text-[10px] text-muted-foreground/80">
              {hasStops ? `${trip.stops.length - 2} ${t("hotTrips.stops")}` : t("results.direct")}
            </span>
          </div>

          <div className="text-right">
            <p className="text-lg font-black tracking-tight tabular-nums text-foreground">{trip.arrivalTime}</p>
            <p className="text-[11px] font-semibold text-muted-foreground truncate max-w-[85px] sm:max-w-none">{getCityName(trip.destinationId)}</p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 pt-0.5">
          <div>
            <span className="text-lg font-black text-foreground tabular-nums tracking-tight">
              {formatVND(trip.price)}
            </span>
            <div className="mt-0.5 flex items-center gap-1.5">
              {seatsLow ? (
                <span className="text-[11px] font-semibold text-destructive">
                  {t("results.onlySeatsLeft", { count: trip.availableSeats })}
                </span>
              ) : (
                <span className="text-[11px] text-muted-foreground font-medium">
                  {t("results.seatsLeft", { count: trip.availableSeats })}
                </span>
              )}
            </div>
          </div>

          <Button
            size="lg"
            variant={selected ? "default" : "outline"}
            className="h-9 px-4 rounded-xl text-xs font-bold shrink-0 transition-transform active:scale-95"
            onClick={(e) => {
              e.stopPropagation();
              onSelect();
            }}
          >
            {selected ? (
              <>
                <Check className="mr-1 h-3.5 w-3.5" />
                {t("results.selected")}
              </>
            ) : (
              t("results.selectCoach")
            )}
          </Button>
        </div>
      </div>

      {/* Desktop Layout (>= lg) */}
      <div className="hidden lg:flex lg:items-center lg:justify-between gap-4">
        {/* Left: Operator + times */}
        <div className="flex items-center gap-5">
          <div className="flex flex-col items-center gap-1.5">
            <div
              className="flex h-12 w-12 items-center justify-center rounded-xl text-white shadow-sm"
              style={{ backgroundColor: operator?.logoColor ?? "#64748b" }}
            >
              <span className="text-lg font-bold">{opName.charAt(0) ?? "B"}</span>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-center">
              <p className="text-2xl font-bold tabular-nums">{trip.departureTime}</p>
              <p className="text-xs text-muted-foreground">{getCityName(trip.originId)}</p>
            </div>
            <div className="flex flex-col items-center">
              <div className="flex items-center gap-1 text-xs text-muted-foreground">
                {formatDuration(trip.durationMinutes)}
              </div>
              <div className="relative mt-1 h-px w-20 bg-border">
                <div className="absolute -top-1 left-0 h-2 w-2 rounded-full border-2 border-border bg-background" />
                <div className="absolute -top-1 right-0 h-2 w-2 rounded-full border-2 border-primary bg-background" />
              </div>
              <p className="mt-1 text-muted-foreground text-[11px]">
                {hasStops ? `${trip.stops.length - 2} ${t("hotTrips.stops")}` : t("results.direct")}
              </p>
            </div>
            <div className="text-center">
              <p className="text-2xl font-bold tabular-nums">{trip.arrivalTime}</p>
              <p className="text-xs text-muted-foreground">{getCityName(trip.destinationId)}</p>
            </div>
          </div>
        </div>

        {/* Right: Price + select button */}
        <div className="flex items-center justify-between gap-4 lg:flex-col lg:items-end lg:gap-1.5">
          <div className="flex flex-col gap-1 lg:items-end">
            <VehicleTypePill type={vehicleType} />
            <span className="text-2xl font-bold text-foreground tabular-nums">
              {formatVND(trip.price)}
            </span>
            {seatsLow && (
              <span className="text-xs font-semibold text-destructive">
                {t("results.onlySeatsLeft", { count: trip.availableSeats })}
              </span>
            )}
          </div>
          <Button
            size="lg"
            variant={selected ? "default" : "outline"}
            className="w-full h-9 rounded-xl font-bold"
            onClick={(e) => {
              e.stopPropagation();
              onSelect();
            }}
          >
            {selected ? (
              <>
                <Check className="mr-1 h-3.5 w-3.5" />
                {t("results.selected")}
              </>
            ) : (
              t("results.selectCoach")
            )}
          </Button>
        </div>
      </div>
    </Card>
  );
}
