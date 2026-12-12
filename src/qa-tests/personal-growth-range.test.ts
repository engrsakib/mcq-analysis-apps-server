import { describe, expect, it } from "vitest";
import { parsePersonalGrowthDateRange } from "../modules/exam-attempt/personal-growth-range";

describe("personal growth date ranges", () => {
  it("creates an inclusive 30-calendar-day window for last30", () => {
    const result = parsePersonalGrowthDateRange("last30");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const startDay = Date.UTC(
      result.startDate.getFullYear(),
      result.startDate.getMonth(),
      result.startDate.getDate()
    );
    const endDay = Date.UTC(
      result.endDate.getFullYear(),
      result.endDate.getMonth(),
      result.endDate.getDate()
    );
    expect((endDay - startDay) / 86_400_000 + 1).toBe(30);
    expect(result.startDate.getHours()).toBe(0);
    expect(result.endDate.getHours()).toBe(23);
    expect(result.endDate.getMinutes()).toBe(59);
  });

  it("rejects incomplete custom boundaries", () => {
    expect(parsePersonalGrowthDateRange("custom", "2026-01-01")).toEqual({
      ok: false,
      message: "Custom range requires start and end query parameters",
    });
  });

  it("closes a custom range at the end of the requested end date", () => {
    const result = parsePersonalGrowthDateRange(
      "custom",
      "2026-01-01",
      "2026-01-08"
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.startDate.toISOString().startsWith("2026-01-01")).toBe(true);
    expect(result.endDate.toISOString().startsWith("2026-01-08")).toBe(true);
    expect(result.endDate.getHours()).toBe(23);
  });
});
