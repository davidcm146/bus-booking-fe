import type { SelectedSeat } from "@/types/booking";
import { API_BASE, apiPost, languageHeaders } from "./client";

export interface BeBookingItem {
  id: number;
  bookingCode: string;
  tripId: number;
  seats: { seatNo: string; floor: number; price: number }[];
  contactInfo: BookingContact;
  totalAmount: number;
  bookedSeatsCount: number;
  status: string;
  paymentStatus: string;
  expiredAt: string | null;
  remainingSeconds: number;
  createdAt: string;
}

export interface BookingContact {
  name: string;
  phone: string;
  email: string;
}

/** Backend id of a "be-<id>" trip, or null for a demo trip. */
export function beTripId(tripId: string): number | null {
  const match = /^be-(\d+)$/.exec(tripId);
  return match ? Number(match[1]) : null;
}

/** Creates an unpaid booking, which holds the seats until it expires. */
export async function createBeBooking(
  tripId: number,
  seats: readonly SelectedSeat[],
  contactInfo: BookingContact,
  token?: string
): Promise<BeBookingItem> {
  return apiPost<BeBookingItem>(
    "/api/v1/bookings",
    {
      tripId,
      seats: seats.map((seat) => ({ seatNo: seat.label, floor: seat.deck === "upper" ? 2 : 1 })),
      contactInfo,
    },
    token
  );
}

/** Marks the booking as paid. The backend only offers this with PAYMENT_MOCK=true. */
export async function mockPayBeBooking(id: number, token?: string): Promise<BeBookingItem> {
  return apiPost<BeBookingItem>(`/api/v1/bookings/${id}/mock-payment`, {}, token);
}

export async function cancelBeBooking(id: number, token?: string): Promise<void> {
  await fetch(`${API_BASE}/api/v1/bookings/${id}/cancel`, {
    method: "POST",
    headers: { ...languageHeaders(), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    keepalive: true,
  });
}

