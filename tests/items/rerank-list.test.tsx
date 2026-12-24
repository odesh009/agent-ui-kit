import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { RerankList, type RerankQuery } from "../../src/components/rerank-list";

const queries: RerankQuery[] = [{ id: "q", query: "Q", chunks: [{ id: "a", title: "A", similarity: 0.9, relevance: 0.1 }, { id: "b", title: "B", similarity: 0.5, relevance: 0.8 }, { id: "c", title: "C", similarity: 0.4, relevance: NaN }] }];
afterEach(() => vi.useRealTimers());

it("shows the result without playing and walks by rank", () => {
  render(<RerankList queries={queries} topK={1} autoPlay={false} />);
  const b = screen.getByLabelText("B, relevance 0.80, rank 1, goes into the prompt");
  expect(b.tabIndex).toBe(0);
  act(() => b.focus());
  fireEvent.keyDown(b, { key: "ArrowDown" });
  expect(document.activeElement?.getAttribute("aria-label")).toBe("A, relevance 0.10, rank 2, left out");
  expect(screen.getByRole("status").textContent).toBe("Into the prompt: B");
});

it("scores in search order, then ranks", () => {
  vi.useFakeTimers();
  render(<RerankList queries={queries} topK={1} />);
  expect(screen.getByLabelText("A, similarity 0.90, rank 1")).toBeTruthy();
  for (let i = 0; i < 5; i++) act(() => void vi.advanceTimersByTime(950));
  expect(screen.getByLabelText(/^B, relevance 0.80, rank 1/)).toBeTruthy();
});
