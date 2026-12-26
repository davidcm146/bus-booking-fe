"use client";

import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { SelectedSeat, Passenger } from "@/types/booking";

interface PassengerStepProps {
  readonly seats: readonly SelectedSeat[];
  readonly passengers: readonly Passenger[];
  readonly userEmail?: string;
  readonly phone: string;
  readonly submitting: boolean;
  readonly onPassengersChange: (passengers: Passenger[]) => void;
  readonly onPhoneChange: (phone: string) => void;
  readonly onBack: () => void;
  readonly onContinue: () => void;
}

export function PassengerStep({
  seats,
  passengers,
  userEmail,
  phone,
  submitting,
  onPassengersChange,
  onPhoneChange,
  onBack,
  onContinue,
}: PassengerStepProps) {
  function updatePassenger(index: number, field: keyof Passenger, value: string) {
    const updated: Passenger[] = [...passengers];
    updated[index] = { ...updated[index], [field]: value };
    onPassengersChange(updated);
  }

  const allNamesFilled = passengers.every((p) => p.name.trim().length > 0);
  // Same rule as the backend.
  const phoneValid = /^\+?[0-9]{10,11}$/.test(phone);

  return (
    <div className="space-y-4">
      <div className="space-y-4">
        {seats.map((seat, index) => (
          <Card key={seat.label}>
            <CardHeader>
              <CardTitle className="text-lg font-extrabold tracking-tight">
                Passenger for seat {seat.label}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-2">
                <Label htmlFor={`name-${index}`}>Full name</Label>
                <Input
                  id={`name-${index}`}
                  type="text"
                  value={passengers[index]?.name ?? ""}
                  onChange={(e) => updatePassenger(index, "name", e.target.value)}
                  placeholder="Nguyen Minh Anh"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor={`email-${index}`}>Email (optional)</Label>
                <Input
                  id={`email-${index}`}
                  type="email"
                  value={passengers[index]?.email ?? ""}
                  onChange={(e) => updatePassenger(index, "email", e.target.value)}
                  placeholder={userEmail ? `Same as account (${userEmail})` : "you@example.com"}
                />
              </div>
            </CardContent>
          </Card>
        ))}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg font-extrabold tracking-tight">Contact</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <Label htmlFor="contact-phone">Phone number</Label>
            <Input
              id="contact-phone"
              type="tel"
              autoComplete="tel"
              value={phone}
              onChange={(e) => onPhoneChange(e.target.value.replace(/[^\d+]/g, ""))}
              placeholder="0901234567"
              required
            />
            {phone && !phoneValid && (
              <p className="text-xs text-destructive">Enter 10 or 11 digits, with or without +</p>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="flex gap-3">
        <Button variant="outline" onClick={onBack} size="icon" aria-label="Back" className="size-10">
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <Button
          onClick={onContinue}
          size="lg"
          className="flex-1"
          disabled={!allNamesFilled || !phoneValid || submitting}
        >
          {submitting ? "Holding your seats..." : "Continue to payment"}
        </Button>
      </div>
    </div>
  );
}
