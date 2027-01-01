import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { searchTrips } from "@/lib/services/searchService";
import { ResultsPageShell } from "./ResultsPageShell";

vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("@/contexts/LocaleContext", () => ({ useLocale: () => ({ locale: "en", t: (key: string) => key }) }));
vi.mock("./PriceCalendar", () => ({ PriceCalendar: () => null }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("uses route facets, then resets pagination when filtering by numeric operator ID", async () => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  const query = { originId: "ha-noi", destinationId: "hai-phong", departureDate: "2026-10-12", tripType: "one-way" } as const;
  const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const url = new URL(String(input));
    if (url.pathname.endsWith("/filters")) {
      return Response.json({ success: true, data: {
        operators: [{ id: 42, name: { en: "Test Coach" }, count: 4 }],
        departureSlots: [{ value: "night", fromHour: 23, toHour: 6, count: 3 }],
        amenities: [], vehicleTypes: [], price: { min: 50000, max: 250000 },
      } });
    }
    const page = Number(url.searchParams.get("page"));
    const total = url.searchParams.has("operatorId") ? 0 : 51;
    return Response.json({ success: true, data: [], meta: { page, total, limit: 50 } });
  });
  render(<ResultsPageShell query={query} initialTrips={await searchTrips(query)} />);
  expect(screen.getByText("Night (3)")).toBeVisible();
  expect(screen.queryByText(/Morning/)).toBeNull();
  fireEvent.click(screen.getByText("Next"));
  await screen.findByText("2 / 2");
  fireEvent.click(screen.getByText("Test Coach (4)"));
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(4));
  const params = new URL(String(fetchMock.mock.calls[3][0])).searchParams;
  expect(params.get("operatorId")).toBe("42");
  expect(params.get("page")).toBe("1");
  expect(screen.queryByText("Next")).toBeNull();
});
