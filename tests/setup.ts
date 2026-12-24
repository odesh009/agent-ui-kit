import { afterEach, vi } from "vitest";
import { cleanup } from "@testing-library/react";
afterEach(cleanup);
class Observer { observe() {} unobserve() {} disconnect() {} takeRecords() { return []; } }
Object.assign(globalThis, { ResizeObserver: Observer, IntersectionObserver: Observer });
window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as never;
Element.prototype.scrollIntoView = () => {};
Element.prototype.animate = vi.fn(() => ({ finished: Promise.resolve(), cancel() {}, finish() {}, play() {}, pause() {}, addEventListener() {}, removeEventListener() {} })) as never;
Element.prototype.getAnimations = () => [];
HTMLCanvasElement.prototype.getContext = (() => null) as never;
Object.defineProperty(navigator, "clipboard", { value: { writeText: vi.fn(async () => {}) }, configurable: true });
// jsdom has no layout or SVG geometry
Element.prototype.scrollTo = (() => {}) as never;
Object.assign(SVGElement.prototype, { getTotalLength: () => 100, getPointAtLength: () => ({ x: 0, y: 0 }) });
globalThis.CSS ??= {} as never;
CSS.escape ??= (s: string) => s.replace(/[^\w-]/g, "\\$&");
