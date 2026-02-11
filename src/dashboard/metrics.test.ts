import { describe, it, expect, beforeEach } from "vitest";
import { createMetricsStore } from "../../dashboard/src/metrics.js";

describe("MetricsStore", () => {
  let store;

  beforeEach(() => {
    store = createMetricsStore();
  });

  it("should start with zero metrics", () => {
    const m = store.getMetrics();
    expect(m.totalRequests).toBe(0);
    expect(m.successRate).toBe(0);
    expect(m.avgLatency).toBe(0);
    expect(m.errorRate).toBe(0);
  });

  it("should count total requests", () => {
    store.record(200, 100);
    store.record(200, 200);
    store.record(500, 50);

    expect(store.getMetrics().totalRequests).toBe(3);
  });

  it("should calculate success rate correctly", () => {
    store.record(200, 100);
    store.record(201, 100);
    store.record(500, 100);
    store.record(404, 100);

    // 2 out of 4 = 50%
    expect(store.getMetrics().successRate).toBe(50);
  });

  it("should calculate average latency", () => {
    store.record(200, 100);
    store.record(200, 200);
    store.record(200, 300);

    // (100 + 200 + 300) / 3 = 200
    expect(store.getMetrics().avgLatency).toBe(200);
  });

  it("should calculate error rate correctly", () => {
    store.record(200, 100);
    store.record(500, 100);
    store.record(502, 100);
    store.record(200, 100);

    // 2 out of 4 = 50%
    expect(store.getMetrics().errorRate).toBe(50);
  });

  it("should treat 4xx as errors", () => {
    store.record(400, 100);
    store.record(404, 100);

    expect(store.getMetrics().errorRate).toBe(100);
    expect(store.getMetrics().successRate).toBe(0);
  });

  it("should reset all metrics", () => {
    store.record(200, 100);
    store.record(500, 200);
    store.reset();

    const m = store.getMetrics();
    expect(m.totalRequests).toBe(0);
    expect(m.successRate).toBe(0);
    expect(m.avgLatency).toBe(0);
    expect(m.errorRate).toBe(0);
  });

  it("should round average latency to integer", () => {
    store.record(200, 100);
    store.record(200, 101);

    // (100 + 101) / 2 = 100.5 -> 101
    expect(store.getMetrics().avgLatency).toBe(101);
  });
});
