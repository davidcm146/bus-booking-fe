import { describe, it, expect, beforeEach, vi } from "vitest";
import { getBookings, getBookingById, holdSeats, payBooking, releaseHold } from "./bookingService";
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

const realTrip: Trip = { ...mockTrip, id: "be-7" };

function reply(status: number, body: unknown) {
  return { ok: status < 400, status, json: async () => body } as unknown as Response;
}

const held = {
  success: true,
  data: { id: 99, bookingCode: "BB-LIVE01", totalAmount: 480000, remainingSeconds: 1200, createdAt: "2026-11-01T10:00:00Z" },
};

describe("bookingService", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it("keeps demo trips local and never calls the backend", async () => {
    const fetchMock = vi.spyOn(global, "fetch");

    const hold = await holdSeats(mockTrip, mockSeats, mockPassengers, "0901234567");
    const booking = await payBooking(mockTrip, mockSeats, mockPassengers, hold);

    expect(hold).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(booking.totalPaid).toBe(500000);
    expect(getBookings()).toHaveLength(1);
    expect(getBookingById(booking.id)).toEqual(booking);
    expect(getBookingById(booking.bookingRef)).toEqual(booking);
  });

  it("holds real seats with the fields the backend expects", async () => {
    const fetchMock = vi.spyOn(global, "fetch").mockResolvedValue(reply(200, held));
    const before = Date.now();

    const hold = await holdSeats(realTrip, mockSeats, mockPassengers, "0901234567");

    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toMatch(/\/api\/v1\/bookings$/);
    expect(JSON.parse(String(init?.body))).toEqual({
      tripId: 7,
      seats: [{ seatNo: "A1", floor: 1 }, { seatNo: "A2", floor: 1 }],
      contactInfo: { name: "Nguyen Van A", email: "a@example.com", phone: "0901234567" },
    });
    expect(hold).toMatchObject({ bookingId: 99, total: 480000 });
    expect(hold!.deadline).toBeGreaterThanOrEqual(before + 1200_000);
    expect(getBookings()).toHaveLength(0);
  });

  it("shows no ticket when the backend refuses the hold or the payment", async () => {
    vi.spyOn(global, "fetch").mockResolvedValue(reply(409, { success: false, error: { message: "Seat taken" } }));

    await expect(holdSeats(realTrip, mockSeats, mockPassengers, "0901234567")).rejects.toThrow("Seat taken");
    await expect(
      payBooking(realTrip, mockSeats, mockPassengers, { bookingId: 99, total: 1, deadline: 0 })
    ).rejects.toThrow("Seat taken");
    await expect(payBooking(realTrip, mockSeats, mockPassengers, null)).rejects.toThrow();
    expect(getBookings()).toHaveLength(0);
  });

  it("saves the ticket after payment and has nothing left to cancel", async () => {
    const fetchMock = vi.spyOn(global, "fetch").mockResolvedValue(reply(200, held));
    const hold = await holdSeats(realTrip, mockSeats, mockPassengers, "0901234567");

    const booking = await payBooking(realTrip, mockSeats, mockPassengers, hold);
    fetchMock.mockClear();
    await releaseHold();

    expect(booking).toMatchObject({ id: "99", bookingRef: "BB-LIVE01", totalPaid: 480000 });
    expect(getBookings()).toHaveLength(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("cancels the hold once, and a failed cancel is not an error", async () => {
    const fetchMock = vi.spyOn(global, "fetch").mockResolvedValue(reply(200, held));
    await holdSeats(realTrip, mockSeats, mockPassengers, "0901234567");
    fetchMock.mockClear();
    fetchMock.mockRejectedValue(new Error("offline"));

    await releaseHold();
    await releaseHold();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/bookings\/99\/cancel$/);
  });
});
