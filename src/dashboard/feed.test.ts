import { describe, it, expect, beforeEach } from "vitest";
import { createRequestFeed, statusClass, formatTimestamp } from "../../dashboard/src/feed.js";

describe("RequestFeed", () => {
  let feed;

  beforeEach(() => {
    feed = createRequestFeed();
  });

  it("should start empty", () => {
    expect(feed.length).toBe(0);
    expect(feed.getAll()).toEqual([]);
  });

  it("should add requests in reverse chronological order", () => {
    feed.add({ id: "1", timestamp: "2026-01-01T00:00:00Z" });
    feed.add({ id: "2", timestamp: "2026-01-01T00:00:01Z" });

    const all = feed.getAll();
    expect(all[0].id).toBe("2");
    expect(all[1].id).toBe("1");
  });

  it("should limit to 100 requests", () => {
    for (let i = 0; i < 110; i++) {
      feed.add({ id: String(i) });
    }

    expect(feed.length).toBe(100);
    // Newest should be first
    expect(feed.getAll()[0].id).toBe("109");
  });

  it("should drop oldest when exceeding limit", () => {
    for (let i = 0; i < 101; i++) {
      feed.add({ id: String(i) });
    }

    const all = feed.getAll();
    // id "0" should have been dropped
    expect(all.find(r => r.id === "0")).toBeUndefined();
    expect(all[all.length - 1].id).toBe("1");
  });

  it("should clear all requests", () => {
    feed.add({ id: "1" });
    feed.add({ id: "2" });
    feed.clear();

    expect(feed.length).toBe(0);
  });
});

describe("statusClass", () => {
  it("should return 'success' for 2xx", () => {
    expect(statusClass(200)).toBe("success");
    expect(statusClass(201)).toBe("success");
    expect(statusClass(204)).toBe("success");
  });

  it("should return 'warning' for 4xx", () => {
    expect(statusClass(400)).toBe("warning");
    expect(statusClass(404)).toBe("warning");
    expect(statusClass(429)).toBe("warning");
  });

  it("should return 'error' for 5xx", () => {
    expect(statusClass(500)).toBe("error");
    expect(statusClass(502)).toBe("error");
    expect(statusClass(503)).toBe("error");
  });

  it("should return 'error' for other codes", () => {
    expect(statusClass(100)).toBe("error");
    expect(statusClass(301)).toBe("error");
  });
});

describe("formatTimestamp", () => {
  it("should format ISO string to HH:MM:SS", () => {
    const result = formatTimestamp("2026-01-15T14:30:45Z");
    // The exact output depends on timezone, but it should match HH:MM:SS pattern
    expect(result).toMatch(/^\d{2}:\d{2}:\d{2}$/);
  });
});
