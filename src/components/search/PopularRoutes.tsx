"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, TrendingUp, Clock3, Armchair, BadgeCheck, Ticket, Sparkles, Flame, ShieldAlert, Bus } from "lucide-react";
import { formatDuration, formatVND, getCityName, todayISO } from "@/lib/format";
import { POPULAR_ROUTES, type PopularRoute } from "@/lib/constants";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { VehicleTypePill } from "@/components/common/VehicleTypePill";
import { useLocale } from "@/contexts/LocaleContext";
import { getHotTrips, getOperators } from "@/lib/services/searchService";
import type { Trip, Operator } from "@/types";
import { cn } from "cnfast";

export function PopularRoutes() {
  const router = useRouter();
  const { t } = useLocale();
  const [hotTrips, setHotTrips] = useState<Trip[]>([]);
  const [operators, setOperators] = useState<Operator[]>([]);
  const [loadingHot, setLoadingHot] = useState(true);

  useEffect(() => {
    let mounted = true;
    Promise.all([getHotTrips(3), getOperators()])
      .then(([trips, ops]) => {
        if (mounted) {
          setHotTrips(trips);
          setOperators(ops);
          setLoadingHot(false);
        }
      })
      .catch(() => {
        if (mounted) setLoadingHot(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  function searchRoute(route: PopularRoute) {
    const params = new URLSearchParams({
      origin: route.fromId,
      destination: route.toId,
      date: todayISO(),
      tripType: "one-way",
    });
    router.push(`/results?${params.toString()}`);
  }

  return (
    <section className="mx-auto max-w-7xl px-4 pb-12 pt-16 sm:px-6 sm:pb-16 sm:pt-20 lg:px-8">
      {/* ── Top 3 Hot Trips (Backend Live Data) ── */}
      <div className="mb-14">
        <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-xs font-bold text-primary">
              <Flame className="h-3.5 w-3.5 text-primary animate-pulse" />
              <span>{t("hotTrips.tag")}</span>
            </div>
            <h2 className="mt-2 text-2xl font-extrabold tracking-[-0.035em] text-foreground sm:text-3xl">
              {t("hotTrips.title")}
            </h2>
          </div>
          <p className="max-w-md text-xs sm:text-sm text-muted-foreground">
            {t("hotTrips.subtitle")}
          </p>
        </div>

        {/* Hot trips cards */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {loadingHot && hotTrips.length === 0 ? (
            // Skeleton loaders
            [1, 2, 3].map((i) => (
              <div key={i} className="h-44 rounded-2xl border border-border bg-muted/40 animate-pulse" />
            ))
          ) : (
            hotTrips.map((trip, idx) => {
              const operator = operators.find((o) => o.id === trip.operatorId);
              const opName = trip.operatorName ?? operator?.name ?? t("hotTrips.operator");
              const isSeatsLow = trip.availableSeats <= 5 && trip.availableSeats > 0;

              return (
                <Card
                  key={trip.id}
                  onClick={() => router.push(`/trips/${trip.id}/seats`)}
                  className="group relative cursor-pointer overflow-hidden rounded-2xl border border-border bg-card p-5 transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-1 hover:border-primary/40 hover:shadow-card-hover"
                >
                  {/* Top bar with rank badge & vehicle type */}
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <div className="flex items-center gap-2">
                      <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-primary text-primary-foreground text-xs font-black shadow-2xs">
                        #{idx + 1}
                      </span>
                      <span className="text-xs font-bold text-muted-foreground truncate max-w-[120px]">
                        {opName}
                      </span>
                    </div>
                    {trip.vehicleType && <VehicleTypePill type={trip.vehicleType} />}
                  </div>

                  {/* Route & Times */}
                  <div className="space-y-1.5">
                    <div className="flex items-baseline justify-between text-base font-extrabold text-foreground">
                      <span className="truncate">{getCityName(trip.originId)}</span>
                      <span className="text-primary px-1.5">→</span>
                      <span className="truncate text-right">{getCityName(trip.destinationId)}</span>
                    </div>

                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span className="font-bold tabular-nums text-foreground">{trip.departureTime}</span>
                      <span className="inline-flex items-center gap-1 text-[11px]">
                        <Clock3 className="h-3 w-3" />
                        {formatDuration(trip.durationMinutes)}
                      </span>
                      <span className="font-bold tabular-nums text-foreground">{trip.arrivalTime}</span>
                    </div>
                  </div>

                  {/* Price & Seats remaining */}
                  <div className="mt-4 flex items-end justify-between border-t border-border/70 pt-3">
                    <div>
                      <span className="text-base font-black text-primary tabular-nums">
                        {formatVND(trip.price)}
                      </span>
                      <div className="mt-0.5 text-[11px] font-semibold">
                        {isSeatsLow ? (
                          <span className="text-destructive font-bold">
                            {t("hotTrips.onlySeats", { count: trip.availableSeats })}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">
                            {t("hotTrips.seatsAvailable", { count: trip.availableSeats })}
                          </span>
                        )}
                      </div>
                    </div>

                    <Button
                      size="sm"
                      className="rounded-xl px-3 text-xs font-bold transition-transform duration-150 active:scale-95"
                    >
                      <span>{t("hotTrips.bookNow")}</span>
                      <ArrowRight className="ml-1 h-3.5 w-3.5" />
                    </Button>
                  </div>
                </Card>
              );
            })
          )}
        </div>
      </div>

      {/* ── Popular Routes Grid ── */}
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-t border-border pt-12">
        <div>
          <p className="flex items-center gap-2 text-sm font-bold text-primary">
            <TrendingUp className="h-4 w-4" />
            {t("hotTrips.popularTitle")}
          </p>
          <h2 className="mt-2 text-balance text-2xl font-extrabold tracking-[-0.035em] sm:text-3xl">
            {t("hotTrips.popularTitle")}
          </h2>
        </div>
        <p className="max-w-md text-xs sm:text-sm leading-6 text-muted-foreground">
          {t("hotTrips.popularSubtitle")}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
        {POPULAR_ROUTES.map((route, index) => (
          <Button
            key={`${route.fromId}-${route.toId}`}
            type="button"
            variant="ghost"
            aria-label={`Search buses from ${route.from} to ${route.to}`}
            style={{ "--stagger-index": Math.min(index, 5) } as React.CSSProperties}
            className={cn(
              "stagger-item hover-lift group relative flex flex-col items-stretch justify-between min-h-48 whitespace-normal overflow-hidden rounded-2xl border p-5 text-left transition-[box-shadow,border-color,background-color] duration-200 hover:border-primary/40 hover:shadow-card-hover active:scale-[0.98] h-auto font-normal shadow-none",
              index === 0 ? "border-primary/20 bg-primary-light/80 hover:bg-primary-light" : "border-border bg-card hover:bg-card/90"
            )}
            onClick={() => searchRoute(route)}
          >
            <div className="absolute -right-4 -top-6 select-none text-[5rem] font-black tracking-[-0.08em] text-foreground/[0.035]" aria-hidden="true">
              {route.code.slice(-3)}
            </div>
            <div className="relative flex h-full flex-col justify-between gap-8">
              <div>
                <p className="text-xs font-bold tracking-[0.06em] text-muted-foreground">{route.code}</p>
                <div className="mt-4 flex items-center gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-lg font-extrabold tracking-tight">{route.from}</p>
                    <p className="mt-1 truncate text-lg font-extrabold tracking-tight">{route.to}</p>
                  </div>
                  <div className="relative ml-auto h-12 w-12 shrink-0 rounded-full border border-primary/30 bg-surface/70">
                    <span className="absolute left-1/2 top-2 h-2 w-2 -translate-x-1/2 rounded-full bg-primary" />
                    <span className="absolute bottom-2 left-1/2 h-2 w-2 -translate-x-1/2 rounded-full border-2 border-primary bg-surface" />
                    <span className="absolute bottom-3.5 left-1/2 top-3.5 w-px -translate-x-1/2 bg-primary/45" />
                  </div>
                </div>
              </div>
              <div className="flex items-end justify-between gap-4 border-t border-border/70 pt-4">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                  <Clock3 className="h-3.5 w-3.5" />
                  {route.duration} · {route.direct ? t("hotTrips.direct") : t("hotTrips.withStops")}
                </span>
                <span className="text-right">
                  <span className="block text-xs text-muted-foreground">{t("hotTrips.from")}</span>
                  <span className="font-extrabold tabular-nums text-primary">{formatVND(route.fromPrice)}</span>
                </span>
              </div>
            </div>
            <ArrowRight className="absolute right-5 top-5 h-4 w-4 text-primary opacity-0 transition-[opacity,transform] group-hover:translate-x-1 group-hover:opacity-100" />
          </Button>
        ))}
      </div>

      {/* ── 3 Value Cards ── */}
      <div className="mt-12 grid overflow-hidden rounded-2xl border border-border bg-muted/60 sm:grid-cols-3">
        <div className="flex gap-4 p-5 sm:p-6">
          <BadgeCheck className="h-5 w-5 shrink-0 text-success" />
          <div>
            <p className="text-sm font-bold">{t("value.compareTitle")}</p>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">{t("value.compareDesc")}</p>
          </div>
        </div>
        <div className="flex gap-4 border-t border-border p-5 sm:border-l sm:border-t-0 sm:p-6">
          <Armchair className="h-5 w-5 shrink-0 text-primary" />
          <div>
            <p className="text-sm font-bold">{t("value.seatsTitle")}</p>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">{t("value.seatsDesc")}</p>
          </div>
        </div>
        <div className="flex gap-4 border-t border-border p-5 sm:border-l sm:border-t-0 sm:p-6">
          <Ticket className="h-5 w-5 shrink-0 text-primary" />
          <div>
            <p className="text-sm font-bold">{t("value.ticketTitle")}</p>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">{t("value.ticketDesc")}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
