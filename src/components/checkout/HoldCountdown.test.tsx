import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HoldCountdown } from "./HoldCountdown";

describe("HoldCountdown", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("counts down and reports the end once", () => {
    const onExpire = vi.fn();
    render(<HoldCountdown deadline={Date.now() + 65_000} onExpire={onExpire} />);
    expect(screen.getByRole("timer").textContent).toBe("01:05");

    act(() => void vi.advanceTimersByTime(60_000));
    expect(screen.getByRole("timer").textContent).toBe("00:05");
    expect(onExpire).not.toHaveBeenCalled();

    act(() => void vi.advanceTimersByTime(10_000));
    expect(screen.getByRole("timer").textContent).toBe("00:00");
    expect(onExpire).toHaveBeenCalledTimes(1);
  });

  it("is right after the tab slept past the deadline", () => {
    const onExpire = vi.fn();
    render(<HoldCountdown deadline={Date.now() + 600_000} onExpire={onExpire} />);

    vi.setSystemTime(Date.now() + 700_000);
    act(() => void vi.advanceTimersByTime(1000));

    expect(onExpire).toHaveBeenCalledTimes(1);
  });
});
