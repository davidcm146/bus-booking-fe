import { describe, it, expect, beforeEach, vi } from "vitest";
import { createBooking, getBookings, getBookingById } from "./bookingService";
import type { Trip } from "@/types";
import type { SelectedSeat, Passenger } from "@/types/booking";

const mockTrip: Trip = {
  id: "trip-1",
  originId: "ha-noi",
  destinationId: "hai-phong",
  operatorId: "phuong-trang",
  busId: "bus-1",
  busType: "premium",
  departureTime: "08:00",
  arrivalTime: "10:30",
  durationMinutes: 150,
  price: 250000,
  availableSeats: 30,
  totalSeats: 40,
  date: "2026-11-02",
  amenities: ["wifi", "ac"],
  stops: [],
};

const mockSeats: SelectedSeat[] = [
  { label: "A1", row: 1, col: 1, price: 250000, deck: "lower" },
  { label: "A2", row: 1, col: 2, price: 250000, deck: "lower" },
];

const mockPassengers: Passenger[] = [
  { seatLabel: "A1", name: "Nguyen Van A", email: "a@example.com" },
  { seatLabel: "A2", name: "Tran Thi B", email: "b@example.com" },
];

describe("bookingService", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it("creates booking and persists to localStorage via fallback if BE is down", async () => {
    vi.spyOn(global, "fetch").mockRejectedValue(new Error("Network down"));

    const booking = await createBooking(mockTrip, mockSeats, mockPassengers);

    expect(booking).toBeDefined();
    expect(booking.tripId).toBe("trip-1");
    expect(booking.seats).toHaveLength(2);
    expect(booking.totalPaid).toBe(500000);
    expect(booking.status).toBe("confirmed");
    expect(booking.bookingRef).toMatch(/^BB-[A-Z0-9]{6}$/);

    const saved = getBookings();
    expect(saved).toHaveLength(1);
    expect(saved[0].id).toBe(booking.id);

    const foundById = getBookingById(booking.id);
    expect(foundById).toEqual(booking);

    const foundByRef = getBookingById(booking.bookingRef);
    expect(foundByRef).toEqual(booking);
  });

  it("creates booking via backend API when available", async () => {
    const mockBeResponse = {
      success: true,
      data: {
        id: 99,
        bookingCode: "BB-LIVE01",
        tripId: 1,
        totalAmount: 500000,
        bookedSeatsCount: 2,
        status: "confirmed",
        paymentStatus: "paid",
        createdAt: "2026-11-01T10:00:00Z",
      },
    };

    vi.spyOn(global, "fetch").mockResolvedValue({
      ok: true,
      json: async () => mockBeResponse,
    } as unknown as Response);

    const booking = await createBooking(mockTrip, mockSeats, mockPassengers);

    expect(booking.id).toBe("99");
    expect(booking.bookingRef).toBe("BB-LIVE01");
    expect(booking.totalPaid).toBe(500000);

    const saved = getBookings();
    expect(saved).toHaveLength(1);
    expect(saved[0].id).toBe("99");
  });
});
