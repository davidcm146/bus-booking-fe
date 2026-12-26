import type { Trip } from "@/types";
import type { Booking, SeatHold, SelectedSeat, Passenger } from "@/types/booking";
import { delay } from "@/lib/delay";
import { beTripId, cancelBeBooking, createBeBooking, mockPayBeBooking } from "@/lib/api/bookingApi";
import { getSession } from "@/lib/auth/authService";

const BOOKINGS_KEY = "bus-booking:bookings";
const HOLD_KEY = "bus-booking:hold";

function generateBookingRef(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let ref = "";
  for (let i = 0; i < 6; i++) {
    ref += chars[Math.floor(Math.random() * chars.length)];
  }
  return `BB-${ref}`;
}

function getBookingsArray(): Booking[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(BOOKINGS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveBooking(booking: Booking): Booking {
  localStorage.setItem(BOOKINGS_KEY, JSON.stringify([...getBookingsArray(), booking]));
  return booking;
}

/** Holds the seats on the backend. Demo trips have nothing to hold and return null. */
export async function holdSeats(
  trip: Trip,
  seats: readonly SelectedSeat[],
  passengers: readonly Passenger[],
  phone: string
): Promise<SeatHold | null> {
  const tripId = beTripId(trip.id);
  if (tripId === null) return null;

  await releaseHold();
  const lead = passengers[0];
  const booking = await createBeBooking(
    tripId,
    seats,
    { name: lead?.name.trim() ?? "", email: lead?.email?.trim() ?? "", phone },
    getSession()?.token
  );
  sessionStorage.setItem(HOLD_KEY, String(booking.id));
  return {
    bookingId: booking.id,
    total: booking.totalAmount,
    // Measured from now, so a wrong clock on this device does not matter.
    deadline: Date.now() + booking.remainingSeconds * 1000,
  };
}

let releasing: Promise<void> = Promise.resolve();

/** Gives back the seats this tab still holds, even after a page reload. */
export function releaseHold(): Promise<void> {
  const id = Number(sessionStorage.getItem(HOLD_KEY));
  if (id) {
    sessionStorage.removeItem(HOLD_KEY);
    // A failed cancel is fine: the backend frees the seats when the hold expires.
    releasing = cancelBeBooking(id, getSession()?.token).catch(() => undefined);
  }
  return releasing;
}

/** Pays for the held seats. Throws if the backend refuses, so no fake ticket is shown. */
export async function payBooking(
  trip: Trip,
  seats: SelectedSeat[],
  passengers: Passenger[],
  hold: SeatHold | null
): Promise<Booking> {
  if (hold) {
    const paid = await mockPayBeBooking(hold.bookingId, getSession()?.token);
    sessionStorage.removeItem(HOLD_KEY);
    return saveBooking({
      id: String(paid.id),
      bookingRef: paid.bookingCode,
      tripId: trip.id,
      trip,
      seats,
      passengers,
      totalPaid: paid.totalAmount,
      status: "confirmed",
      createdAt: paid.createdAt,
    });
  }
  if (beTripId(trip.id) !== null) throw new Error("Your seats are no longer held");

  await delay(1200);
  return saveBooking({
    id: `booking-${Date.now()}`,
    bookingRef: generateBookingRef(),
    tripId: trip.id,
    trip,
    seats,
    passengers,
    totalPaid: seats.reduce((sum, s) => sum + s.price, 0),
    status: "confirmed",
    createdAt: new Date().toISOString(),
  });
}

export function getBookings(): Booking[] {
  return getBookingsArray();
}

export function getBookingById(id: string): Booking | undefined {
  return getBookingsArray().find((b) => b.id === id || b.bookingRef === id);
}
