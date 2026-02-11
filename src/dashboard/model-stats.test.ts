import { describe, it, expect, beforeEach } from "vitest";
import { createModelStats } from "../../dashboard/src/model-stats.js";

describe("ModelStats", () => {
  let stats;

  beforeEach(() => {
    stats = createModelStats();
  });

  it("should start empty", () => {
    expect(stats.size).toBe(0);
    expect(stats.getAll()).toEqual([]);
  });

  it("should record model usage", () => {
    stats.record("gpt-4", 100, 50, 1000);

    const all = stats.getAll();
    expect(all.length).toBe(1);
    expect(all[0][0]).toBe("gpt-4");
    expect(all[0][1].count).toBe(1);
    expect(all[0][1].inputTokens).toBe(100);
    expect(all[0][1].outputTokens).toBe(50);
  });

  it("should aggregate multiple requests for same model", () => {
    stats.record("gpt-4", 100, 50, 1000);
    stats.record("gpt-4", 200, 100, 2000);

    const all = stats.getAll();
    expect(all.length).toBe(1);
    expect(all[0][1].count).toBe(2);
    expect(all[0][1].inputTokens).toBe(300);
    expect(all[0][1].outputTokens).toBe(150);
    expect(all[0][1].totalLatency).toBe(3000);
  });

  it("should track multiple models separately", () => {
    stats.record("gpt-4", 100, 50, 1000);
    stats.record("claude-3-opus", 200, 100, 2000);

    expect(stats.size).toBe(2);
  });

  it("should sort by request count descending", () => {
    stats.record("gpt-4", 100, 50, 1000);
    stats.record("claude-3-opus", 200, 100, 2000);
    stats.record("claude-3-opus", 200, 100, 2000);

    const all = stats.getAll();
    expect(all[0][0]).toBe("claude-3-opus");
    expect(all[1][0]).toBe("gpt-4");
  });

  it("should ignore null/undefined model", () => {
    stats.record(null, 100, 50, 1000);
    stats.record(undefined, 100, 50, 1000);

    expect(stats.size).toBe(0);
  });

  it("should handle missing token counts", () => {
    stats.record("gpt-4", undefined, undefined, 1000);

    const all = stats.getAll();
    expect(all[0][1].inputTokens).toBe(0);
    expect(all[0][1].outputTokens).toBe(0);
  });

  it("should clear all stats", () => {
    stats.record("gpt-4", 100, 50, 1000);
    stats.clear();

    expect(stats.size).toBe(0);
  });
});
