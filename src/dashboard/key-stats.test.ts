import { describe, it, expect, beforeEach } from "vitest";
import { createKeyStats } from "../../dashboard/src/key-stats.js";

describe("KeyStats", () => {
  let stats;

  beforeEach(() => {
    stats = createKeyStats();
  });

  it("should start empty", () => {
    expect(stats.size).toBe(0);
    expect(stats.getAll()).toEqual([]);
  });

  it("should record key usage", () => {
    stats.record("sk-...abcd", 100, 50, "2026-01-01T00:00:00Z");

    const all = stats.getAll();
    expect(all.length).toBe(1);
    expect(all[0][0]).toBe("sk-...abcd");
    expect(all[0][1].count).toBe(1);
    expect(all[0][1].totalTokens).toBe(150);
  });

  it("should aggregate multiple requests for same key", () => {
    stats.record("sk-...abcd", 100, 50, "2026-01-01T00:00:00Z");
    stats.record("sk-...abcd", 200, 100, "2026-01-01T00:01:00Z");

    const all = stats.getAll();
    expect(all.length).toBe(1);
    expect(all[0][1].count).toBe(2);
    expect(all[0][1].totalTokens).toBe(450);
    expect(all[0][1].lastUsed).toBe("2026-01-01T00:01:00Z");
  });

  it("should track multiple keys separately", () => {
    stats.record("sk-...abcd", 100, 50, "2026-01-01T00:00:00Z");
    stats.record("sk-...efgh", 200, 100, "2026-01-01T00:00:00Z");

    expect(stats.size).toBe(2);
  });

  it("should sort by request count descending", () => {
    stats.record("sk-...abcd", 100, 50, "2026-01-01T00:00:00Z");
    stats.record("sk-...efgh", 200, 100, "2026-01-01T00:00:00Z");
    stats.record("sk-...efgh", 200, 100, "2026-01-01T00:01:00Z");

    const all = stats.getAll();
    expect(all[0][0]).toBe("sk-...efgh");
    expect(all[1][0]).toBe("sk-...abcd");
  });

  it("should ignore null/undefined key", () => {
    stats.record(null, 100, 50, "2026-01-01T00:00:00Z");
    stats.record(undefined, 100, 50, "2026-01-01T00:00:00Z");

    expect(stats.size).toBe(0);
  });

  it("should handle missing token counts", () => {
    stats.record("sk-...abcd", undefined, undefined, "2026-01-01T00:00:00Z");

    const all = stats.getAll();
    expect(all[0][1].totalTokens).toBe(0);
  });

  it("should update lastUsed timestamp", () => {
    stats.record("sk-...abcd", 100, 50, "2026-01-01T00:00:00Z");
    stats.record("sk-...abcd", 100, 50, "2026-01-01T12:00:00Z");

    const all = stats.getAll();
    expect(all[0][1].lastUsed).toBe("2026-01-01T12:00:00Z");
  });

  it("should clear all stats", () => {
    stats.record("sk-...abcd", 100, 50, "2026-01-01T00:00:00Z");
    stats.clear();

    expect(stats.size).toBe(0);
  });
});
