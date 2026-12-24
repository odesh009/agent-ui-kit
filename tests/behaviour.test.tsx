import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as UI from "../src";
import { compareRange } from "../src/components/date-range-picker";
import { occurrences, scheduleTotals } from "../src/components/billing-schedule";
import { isSiteUrl } from "../src/components/integration-settings";
import { controlFor } from "../playground/docs";

const key = (el: Element, k: string, more = {}) => fireEvent.keyDown(el, { key: k, ...more });
const type = (el: Element, value: string) => fireEvent.change(el, { target: { value } });
afterEach(() => { vi.useRealTimers(); });

describe("chat", () => {
  it("AIAnswer skips made-up citations, hides half ones and copies a source list", async () => {
    const onCopy = vi.fn();
    const sources = [{ name: "Docs", title: "Guide", href: "https://e.com" }];
    const { container, rerender } = render(<UI.AIAnswer animate={false} answer={"Use **caching** [1,9].\n\n- one\n- two"} sources={sources} onCopy={onCopy} />);
    expect(container.querySelector("strong")!.textContent).toBe("caching");
    expect(container.querySelectorAll(".ax-answer__text li")).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: "Source: Guide" })).toHaveLength(1);
    fireEvent.click(screen.getByText("Copy"));
    await waitFor(() => expect(onCopy).toHaveBeenCalledWith(expect.stringContaining("[1] Guide – https://e.com")));
    rerender(<UI.AIAnswer animate={false} streaming answer="Partly [1," sources={sources} />);
    expect(container.querySelector(".ax-answer__text")!.textContent).toBe("Partly");
  });
  it("AIAnswer streams word by word, goes on when the text grows and stops", () => {
    vi.useFakeTimers();
    const onStop = vi.fn();
    const { container, rerender } = render(<UI.AIAnswer answer="one two three" speed={10} streaming onStop={onStop} />);
    const text = () => container.querySelector(".ax-answer__text")!.textContent;
    act(() => { vi.advanceTimersByTime(250); });
    expect(text()).toBe("one two");
    rerender(<UI.AIAnswer answer="one two three four" speed={10} streaming onStop={onStop} />);
    act(() => { vi.advanceTimersByTime(100); });
    expect(text()).toBe("one two three");
    fireEvent.click(screen.getByText("Stop"));
    act(() => { vi.advanceTimersByTime(2000); });
    expect(text()).toBe("one two three");
    expect(onStop).toHaveBeenCalledOnce();
  });
  it("ChatComposer sends on Enter but not on Shift+Enter, with its settings", () => {
    const onSend = vi.fn();
    render(<UI.ChatComposer onSend={onSend} folder="Research" />);
    const field = screen.getByLabelText("Message");
    type(field, "Hello ");
    key(field, "Enter", { shiftKey: true });
    expect(onSend).not.toHaveBeenCalled();
    key(field, "Enter");
    expect(onSend).toHaveBeenCalledWith("Hello", { model: "auto", plan: false, approval: "ask", folder: "Research", apps: ["gmail"] });
    expect((field as HTMLTextAreaElement).value).toBe("");
  });
  it("ChatComposer dictation is added or discarded", () => {
    vi.useFakeTimers();
    render(<UI.ChatComposer dictation="hello there" />);
    fireEvent.click(screen.getByLabelText("Dictate"));
    act(() => { vi.advanceTimersByTime(1000); });
    fireEvent.click(screen.getByLabelText("Use recording"));
    expect((screen.getByLabelText("Message") as HTMLTextAreaElement).value).toBe("hello there");
  });
  it("CitedAnswer opens a preview and marks the quote", () => {
    const onPreviewChange = vi.fn();
    const { container } = render(<UI.CitedAnswer segments={[{ text: "It is cached.", cite: ["a", "ghost"] }]} sources={[{ id: "a", site: "S", title: "T", quote: "It is (cached) now", highlight: ["(cached)"] }]} onPreviewChange={onPreviewChange} />);
    const [ref] = screen.getAllByRole("button", { name: "Source 1: S - T" });
    fireEvent.click(ref);
    expect(onPreviewChange).toHaveBeenLastCalledWith("a");
    expect(container.querySelector("mark")!.textContent).toBe("(cached)");
    key(ref, "Escape");
    expect(onPreviewChange).toHaveBeenLastCalledWith(null);
  });
  it("CommentsPanel runs edits, retries failures and doesn't show a saved comment twice", async () => {
    const onRunEdit = vi.fn().mockRejectedValueOnce(new Error("x")).mockResolvedValueOnce(undefined);
    let added: any;
    const me = { name: "Me" };
    const list = [{ id: "1", author: me, createdAt: 0, text: "/edit Fix it" }];
    const { rerender } = render(<UI.CommentsPanel comments={list} currentUser={me} onRunEdit={onRunEdit} onAdd={(c) => { added = c; }} />);
    fireEvent.click(screen.getByText("Run edit"));
    fireEvent.click(await screen.findByText("Failed – try again"));
    await screen.findByText("Applied");
    type(screen.getByLabelText("New comment"), "Nice");
    fireEvent.submit(screen.getByLabelText("New comment").closest("form")!);
    rerender(<UI.CommentsPanel comments={[...list, added]} currentUser={me} />);
    expect(screen.getAllByText("Nice")).toHaveLength(1);
  });
  it("ModelPicker picks with the keyboard", () => {
    const onChange = vi.fn();
    render(<UI.ModelPicker models={[{ id: "a", name: "A" }, { id: "b", name: "B" }]} onChange={onChange} />);
    const trigger = screen.getByRole("button", { name: "Model: A" });
    key(trigger, "ArrowDown");
    const list = screen.getByRole("listbox");
    expect(document.activeElement).toBe(list);
    key(list, "ArrowDown");
    key(list, "Enter");
    expect(onChange).toHaveBeenCalledWith("b");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
  });
  it("ThinkingState reports once when it is done", () => {
    vi.useFakeTimers();
    const onDone = vi.fn();
    render(<UI.ThinkingState steps={[{ kind: "step", label: "A" }, { kind: "step", label: "B" }]} stepMs={1000} onDone={onDone} />);
    for (let i = 0; i < 4; i++) act(() => { vi.advanceTimersByTime(1000); });
    expect(onDone).toHaveBeenCalledOnce();
    expect(onDone).toHaveBeenCalledWith(2);
  });
  it("WritingAssistant shows a failure and drops replies after New chat", async () => {
    let answer!: (s: string) => void;
    const respond = vi.fn().mockRejectedValueOnce(new Error("x")).mockImplementationOnce(() => new Promise<string>((r) => { answer = r; }));
    render(<UI.WritingAssistant respond={respond} suggestions={["Go"]} />);
    fireEvent.click(screen.getByText("Go"));
    await screen.findAllByText(/Something went wrong/);
    fireEvent.click(screen.getByText("New chat"));
    fireEvent.click(screen.getByText("Go"));
    fireEvent.click(screen.getByText("New chat"));
    await act(async () => answer("late"));
    expect(screen.queryByText("late")).toBeNull();
  });
});

describe("navigation and feedback", () => {
  it("CommandMenu filters, runs, falls back to the assistant and closes", () => {
    const onRun = vi.fn(); const onClose = vi.fn();
    render(<UI.CommandMenu onRun={onRun} onClose={onClose} />);
    const field = screen.getByRole("combobox");
    key(field, "2", { metaKey: true });
    expect(onRun).toHaveBeenLastCalledWith("email");
    type(field, "preferences"); key(field, "Enter");
    expect(onRun).toHaveBeenLastCalledWith("settings");
    type(field, "zzz"); key(field, "Enter");
    expect(onRun).toHaveBeenLastCalledWith("ask", "zzz");
    key(field, "Escape"); expect(onClose).not.toHaveBeenCalled();
    key(field, "Escape"); expect(onClose).toHaveBeenCalledOnce();
  });
  it("IntegrationPicker toggles the picked service", () => {
    const onToggle = vi.fn();
    render(<UI.IntegrationPicker onToggle={onToggle} />);
    const field = screen.getByRole("combobox");
    type(field, "figma"); key(field, "Enter");
    expect(onToggle).toHaveBeenCalledWith("figma", true);
    key(field, "Enter");
    expect(onToggle).toHaveBeenLastCalledWith("figma", false);
  });
  it("ProjectCard ticks on its own, or shows exactly what is passed", () => {
    const tasks = [{ id: "a", label: "A" }];
    const { rerender } = render(<UI.ProjectCard title="P" tasks={tasks} defaultOpen />);
    fireEvent.click(screen.getByRole("checkbox"));
    expect(screen.getByRole("checkbox").getAttribute("aria-checked")).toBe("true");
    const onTasksChange = vi.fn();
    rerender(<UI.ProjectCard title="P" tasks={tasks} defaultOpen onTasksChange={onTasksChange} />);
    fireEvent.click(screen.getByRole("checkbox"));
    expect(onTasksChange).toHaveBeenCalledWith([{ id: "a", label: "A", done: true }]);
    expect(screen.getByRole("checkbox").getAttribute("aria-checked")).toBe("false");
  });
  it("SetupGuide unlocks in order and opens the next group", () => {
    const onChange = vi.fn();
    render(<UI.SetupGuide onChange={onChange} groups={[{ id: "g", title: "G", tasks: [{ id: "1", label: "One" }, { id: "2", label: "Two" }] }, { id: "h", title: "H", tasks: [{ id: "3", label: "Three" }] }]} />);
    expect((screen.getByText("Two").closest("button") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByText("One")); fireEvent.click(screen.getByText("Two"));
    expect(onChange).toHaveBeenLastCalledWith(["1", "2"]);
    expect(screen.getByText("H").closest("button")!.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(screen.getByText("One"));
    expect(onChange).toHaveBeenLastCalledWith([]);
  });
  it("Toaster times out, pauses under the pointer and follows promises", async () => {
    vi.useFakeTimers();
    const { container } = render(<UI.Toaster duration={1000} />);
    const count = () => container.querySelectorAll("[data-toast]:not([data-leaving])").length;
    act(() => { UI.toast("Hi"); });
    fireEvent.pointerEnter(container.querySelector("section")!);
    act(() => { vi.advanceTimersByTime(5000); });
    expect(count()).toBe(1);
    fireEvent.pointerLeave(container.querySelector("section")!, { pointerType: "mouse" });
    act(() => { vi.advanceTimersByTime(1100); }); act(() => { vi.advanceTimersByTime(300); });
    expect(count()).toBe(0);
    let done!: (v: number) => void;
    act(() => { UI.toast.promise(new Promise<number>((r) => { done = r; }), { loading: "Working", success: (n) => `Got ${n}`, error: "No" }); });
    act(() => { vi.advanceTimersByTime(9000); });
    expect(count()).toBe(1);
    await act(async () => done(7));
    expect(container.querySelector("[data-toast]")!.textContent).toContain("Got 7");
    act(() => UI.toast.dismiss()); act(() => { vi.advanceTimersByTime(300); });
  });
});

describe("inputs", () => {
  it("BillingSchedule counts periods and applies discount and minimum", () => {
    const line = (repeat: UI.Repeat, billed: UI.Billed = "start"): UI.ScheduleLine => ({ id: "x", kind: "product", name: "x", repeat, billed, price: 100 });
    expect(occurrences(line("quarterly"), 7)).toBe(3);
    expect(occurrences(line("quarterly", "end"), 7)).toBe(2);
    expect(occurrences(line("once"), 7)).toBe(1);
    expect(scheduleTotals([line("monthly"), { id: "d", kind: "discount", name: "d", price: 10 }], 6)).toEqual({ subtotal: 600, discount: 60, minimum: 0, total: 540 });
    expect(scheduleTotals([line("once"), { id: "m", kind: "minimum", name: "m", price: 500 }], 6).total).toBe(500);
  });
  it("Combobox picks, creates, removes with two Backspaces and keeps one value when single", () => {
    const onChange = vi.fn();
    const options = [{ value: "a", label: "Alpha" }, { value: "b", label: "Beta" }];
    const { unmount } = render(<UI.Combobox options={options} creatable onChange={onChange} />);
    const field = screen.getByRole("combobox");
    type(field, "bet"); key(field, "Enter");
    expect(onChange.mock.lastCall![0]).toEqual(["b"]);
    type(field, "New"); key(field, "Enter");
    expect(onChange.mock.lastCall![0]).toEqual(["b", "New"]);
    key(field, "Backspace"); expect(onChange).toHaveBeenCalledTimes(2);
    key(field, "Backspace"); expect(onChange.mock.lastCall![0]).toEqual(["b"]);
    unmount(); onChange.mockClear();
    render(<UI.Combobox options={options} multiple={false} defaultValue={["a"]} onChange={onChange} />);
    type(screen.getByRole("combobox"), "beta"); key(screen.getByRole("combobox"), "Enter");
    expect(onChange.mock.lastCall![0]).toEqual(["b"]);
    expect(screen.queryByRole("listbox")).toBeNull();
  });
  it("DateRangePicker compares, picks two days in any order and applies", () => {
    const d = (m: number, n: number, y = 2026) => new Date(y, m - 1, n);
    expect(compareRange({ start: d(3, 1), end: d(3, 31) }, "previous")).toEqual({ start: d(1, 29), end: d(2, 28) });
    expect(compareRange({ start: d(2, 29, 2024), end: d(2, 29, 2024) }, "year")).toEqual({ start: d(2, 28, 2023), end: d(2, 28, 2023) });
    const onChange = vi.fn();
    render(<UI.DateRangePicker today={d(6, 20)} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { expanded: false }));
    fireEvent.click(screen.getByLabelText("Friday, June 12, 2026"));
    fireEvent.click(screen.getByLabelText("Monday, June 8, 2026"));
    fireEvent.click(screen.getByLabelText("Thursday, June 25, 2026"));
    fireEvent.click(screen.getByText("Apply"));
    expect(onChange).toHaveBeenCalledWith({ start: d(6, 8), end: d(6, 12) }, { start: d(6, 3), end: d(6, 7) }, "previous");
  });
  it("Dropzone rejects wrong files, uploads and retries", async () => {
    const onUpload = vi.fn().mockRejectedValueOnce(new Error("Lost")).mockResolvedValueOnce(undefined);
    const { container } = render(<UI.Dropzone accept={[".pdf"]} maxSize={10} onUpload={onUpload} />);
    const file = (name: string, size: number) => new File(["x".repeat(size)], name);
    fireEvent.change(container.querySelector("input")!, { target: { files: [file("a.PDF", 5), file("b.txt", 5), file("c.pdf", 50)] } });
    expect(onUpload).toHaveBeenCalledOnce();
    expect(screen.getByText("File type not supported")).toBeTruthy();
    expect(screen.getAllByText(/Too large/)[0]).toBeTruthy();
    fireEvent.click(await screen.findByLabelText("Retry a.PDF"));
    await screen.findByText("5 B");
  });
  it("IntegrationSettings validates and only saves changes", async () => {
    expect(["example.com", "https://a.co/x", "example", "a b.com", "-a.com"].map(isSiteUrl)).toEqual([true, true, false, false, false]);
    const onSave = vi.fn();
    render(<UI.IntegrationSettings name="Shop" onSave={onSave} defaultValues={{ siteUrl: "a.com" }} />);
    const field = screen.getByLabelText("Site address");
    type(field, "nope"); fireEvent.submit(field.closest("form")!);
    expect(onSave).not.toHaveBeenCalled();
    type(field, "b.com"); fireEvent.submit(field.closest("form")!);
    await waitFor(() => expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ siteUrl: "b.com", enabled: true })));
  });
  it("PromptLibrary needs every variable and fills repeats", () => {
    const onUse = vi.fn();
    render(<UI.PromptLibrary onUse={onUse} templates={[{ id: "t", title: "T", body: "{a} and {b}, {a}" }]} />);
    fireEvent.click(screen.getByText("Use prompt")); expect(onUse).not.toHaveBeenCalled();
    type(screen.getByLabelText("a"), "X"); key(screen.getByLabelText("a"), "Enter");
    expect(document.activeElement).toBe(screen.getByLabelText("b"));
    type(screen.getByLabelText("b"), "Y"); key(screen.getByLabelText("b"), "Enter");
    expect(onUse).toHaveBeenCalledWith("X and Y, X", expect.anything(), { a: "X", b: "Y" });
  });
  it("StepperForm validates, moves on and reports a failed submit", async () => {
    const onComplete = vi.fn().mockRejectedValueOnce(new Error("Taken")).mockResolvedValueOnce(undefined);
    const steps: UI.Step<{ name: string }>[] = [
      { id: "a", title: "A", render: ({ values, setValues }) => <UI.StepperField name="name" label="Name"><UI.StepperInput value={values.name} onChange={(e) => setValues({ name: e.target.value })} /></UI.StepperField>, validate: (v) => ({ name: v.name ? undefined : "Missing" }) },
      { id: "b", title: "B", render: ({ values }) => <p>Hello {values.name}</p> },
    ];
    render(<UI.StepperForm steps={steps} initialValues={{ name: "" }} onComplete={onComplete} />);
    fireEvent.click(screen.getByText("Continue"));
    expect(screen.getByLabelText("Name").getAttribute("aria-invalid")).toBe("true");
    type(screen.getByLabelText("Name"), "Mo"); fireEvent.click(screen.getByText("Continue"));
    expect(screen.getByText("Hello Mo")).toBeTruthy();
    fireEvent.click(screen.getByText("Finish"));
    expect((await screen.findByRole("alert")).textContent).toBe("Taken");
    fireEvent.click(screen.getByText("Finish"));
    await screen.findByText("All set");
  });
});

describe("motion", () => {
  it("BlurCrossfade shows only the new content to assistive tech and drops the old", () => {
    vi.useFakeTimers();
    const { container, rerender } = render(<UI.BlurCrossfade id="a" duration={100}>Old</UI.BlurCrossfade>);
    rerender(<UI.BlurCrossfade id="b" duration={100}>New</UI.BlurCrossfade>);
    expect(container.querySelector("[aria-hidden]")!.textContent).toBe("Old");
    act(() => { vi.advanceTimersByTime(150); });
    expect(within(container).queryByText("Old")).toBeNull();
  });
});

it("maps prop docs to controls", () => {
  const c = (type: string, value?: unknown, name = "x") => controlFor({ name, type, fallback: "", description: "" }, value);
  expect(c('"a" | "b"')).toEqual({ kind: "enum", options: ["a", "b"] });
  expect(c("0 | 1")).toEqual({ kind: "enum", options: [0, 1] });
  expect(c("(v: string) => void")).toBeNull();
  expect(c("string[]")).toEqual({ kind: "json" });
  expect(c("ReactNode", <i />)).toBeNull();
});
