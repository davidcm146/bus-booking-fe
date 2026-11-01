import type { Booking, Passenger, SelectedSeat } from "@/types/booking";
import type { Trip } from "@/types";
import { apiGet, apiPost } from "./client";

export interface BeBookingSeat {
  seatLabel: string;
  deck?: string;
  price: number;
  name?: string;
  email?: string;
}

export interface BeBookingItem {
  id: number;
  bookingCode: string;
  tripId: number;
  seats: BeBookingSeat[];
  contactInfo: {
    name: string;
    phone: string;
    email: string;
  };
  totalAmount: number;
  bookedSeatsCount: number;
  status: string;
  paymentStatus: string;
  createdAt: string;
}

export function parseTripId(tripId: string): number {
  if (tripId.startsWith("be-")) {
    const n = Number(tripId.slice(3));
    if (!Number.isNaN(n) && n > 0) return n;
  }
  const direct = Number(tripId.replace(/\D/g, ""));
  return Number.isNaN(direct) || direct === 0 ? 1 : direct;
}

export async function createBeBooking(
  trip: Trip,
  seats: SelectedSeat[],
  passengers: Passenger[],
  token?: string
): Promise<Booking> {
  const tripNumericId = parseTripId(trip.id);
  const leadPassenger = passengers[0] || { name: "Guest", email: "" };

  const payload = {
    tripId: tripNumericId,
    seats: seats.map((seat, index) => {
      const p = passengers[index];
      return {
        seatLabel: seat.label,
        deck: seat.deck,
        price: seat.price,
        name: p?.name || leadPassenger.name,
        email: p?.email || leadPassenger.email,
      };
    }),
    contactInfo: {
      name: leadPassenger.name,
      email: leadPassenger.email,
      phone: "",
    },
    paymentMethod: "momo",
  };

  const beBooking = await apiPost<BeBookingItem>("/api/v1/bookings", payload, token);

  return {
    id: String(beBooking.id),
    bookingRef: beBooking.bookingCode,
    tripId: trip.id,
    trip,
    seats,
    passengers,
    totalPaid: beBooking.totalAmount,
    status: "confirmed",
    createdAt: beBooking.createdAt,
  };
}

export async function fetchBeBooking(identifier: string, token?: string): Promise<BeBookingItem> {
  return apiGet<BeBookingItem>(`/api/v1/bookings/${identifier}`, token);
}

export async function fetchMyBeBookings(token: string): Promise<BeBookingItem[]> {
  return apiGet<BeBookingItem[]>("/api/v1/bookings/my", token);
}
