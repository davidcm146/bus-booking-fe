"use client";

import { useCallback, useRef, useState } from "react";
import { useRouter, redirect } from "next/navigation";
import { CheckoutStepper } from "@/components/checkout/CheckoutStepper";
import { ReviewStep } from "@/components/checkout/ReviewStep";
import { PassengerStep } from "@/components/checkout/PassengerStep";
import { PaymentStep } from "@/components/checkout/PaymentStep";
import { OrderSummary } from "@/components/checkout/OrderSummary";
import { HoldCountdown } from "@/components/checkout/HoldCountdown";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { useBooking } from "@/hooks/useBooking";
import { getOperator } from "@/lib/services/searchService";
import { holdSeats, payBooking, releaseHold } from "@/lib/services/bookingService";
import type { Passenger, SeatHold } from "@/types/booking";
import { STEPS } from "@/lib/constants";

export default function CheckoutPage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const { selectedTrip, selectedSeats, getTotal } = useBooking();
  const [currentStep, setCurrentStep] = useState(0);
  const [passengers, setPassengers] = useState<Passenger[]>(() =>
    selectedSeats.map((seat) => ({
      seatLabel: seat.label,
      name: "",
      email: "",
    }))
  );

  const [phone, setPhone] = useState("");
  const [holding, setHolding] = useState(false);
  const [hold, setHold] = useState<SeatHold | null>(null);
  const [expired, setExpired] = useState(false);
  const paying = useRef(false);

  async function handleContinueToPayment() {
    if (!selectedTrip) return;
    setHolding(true);
    try {
      setHold(await holdSeats(selectedTrip, selectedSeats, passengers, phone));
      setExpired(false);
      setCurrentStep(2);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not hold your seats");
    } finally {
      setHolding(false);
    }
  }

  function handleBackFromPayment() {
    void releaseHold();
    setHold(null);
    setCurrentStep(1);
  }

  const handleExpire = useCallback(() => {
    // A payment already on its way decides for itself whether it was in time.
    if (paying.current) return;
    void releaseHold();
    setExpired(true);
  }, []);

  async function handlePay() {
    if (!selectedTrip) return;
    paying.current = true;
    try {
      const booking = await payBooking(selectedTrip, selectedSeats, passengers, hold);
      router.push(`/confirmation/${booking.id}`);
    } catch (err) {
      paying.current = false;
      if (hold && Date.now() >= hold.deadline) {
        handleExpire();
        return;
      }
      const missing = (err as { status?: number }).status === 404;
      toast.error(missing ? "Online payment is not available yet" : err instanceof Error ? err.message : "Payment failed");
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <p className="text-muted-foreground">Loading...</p>
      </div>
    );
  }

  if (!user) redirect("/login?redirect=/checkout");

  if (!selectedTrip || selectedSeats.length === 0) redirect("/");

  const operator = getOperator(selectedTrip.operatorId);
  const total = hold?.total ?? getTotal();

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <div className="mb-8">
        <p className="text-sm font-bold text-primary">Secure checkout</p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-[-0.04em] sm:text-4xl">Finish your booking</h1>
        <p className="mt-2 text-sm text-muted-foreground">Review the route, add passenger names, then confirm payment.</p>
      </div>
      <CheckoutStepper currentStep={currentStep} steps={STEPS} />

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1fr_340px]">
        {/* Main step content — re-mounts on step change for fade-in */}
        <div key={currentStep} className="animate-fade-in">
          {currentStep === 0 && (
            <ReviewStep
              trip={selectedTrip}
              seats={selectedSeats}
              operator={operator}
              onContinue={() => setCurrentStep(1)}
            />
          )}

          {currentStep === 1 && (
            <PassengerStep
              seats={selectedSeats}
              passengers={passengers}
              userEmail={user.email}
              phone={phone}
              submitting={holding}
              onPassengersChange={setPassengers}
              onPhoneChange={setPhone}
              onBack={() => setCurrentStep(0)}
              onContinue={handleContinueToPayment}
            />
          )}

          {currentStep === 2 && expired && (
            <div role="alert" className="flex flex-col items-center gap-4 rounded-3xl border border-border p-10 text-center">
              <p className="text-xl font-extrabold tracking-tight">Your hold has ended</p>
              <p className="text-sm text-muted-foreground">Your seats are back on sale. No payment was taken.</p>
              <Button onClick={() => router.push(`/trips/${selectedTrip.id}/seats`)}>Choose seats again</Button>
            </div>
          )}

          {currentStep === 2 && !expired && (
            <div className="space-y-4">
              {hold && <HoldCountdown deadline={hold.deadline} onExpire={handleExpire} />}
              <PaymentStep total={total} onBack={handleBackFromPayment} onPay={handlePay} />
            </div>
          )}

          {/* Mobile order summary — below the step content */}
          <div className="mt-6 lg:hidden">
            <OrderSummary
              trip={selectedTrip}
              seats={selectedSeats}
              operator={operator}
              total={total}
            />
          </div>
        </div>

        {/* Desktop order summary sidebar */}
        <aside className="hidden lg:block">
          <div className="sticky top-24">
            <OrderSummary
              trip={selectedTrip}
              seats={selectedSeats}
              operator={operator}
              total={total}
            />
          </div>
        </aside>
      </div>
    </div>
  );
}
