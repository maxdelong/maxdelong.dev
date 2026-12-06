"use client";

import { type KeyboardEvent, type ReactNode, useLayoutEffect, useRef, useState } from "react";
import {
  clearFormatting,
  continueList,
  type Edit,
  insertLink,
  type LineKind,
  parseNote,
  type Span,
  toggleChecklistItem,
  toggleLines,
  toggleWrap,
} from "@/lib/recipe-keeper/notes";
import { GHOST, PRIMARY } from "./ui";

function Spans({ spans }: Readonly<{ spans: Span[] }>) {
  return spans.map((span, index) => {
    let node: ReactNode = span.text;
    if (span.href) {
      node = (
        <a href={span.href} target="_blank" rel="noopener noreferrer nofollow" className="text-accent underline underline-offset-2">
          {node}
        </a>
      );
    }
    if (span.highlight) node = <mark className="rounded-sm bg-highlight px-0.5 text-ink">{node}</mark>;
    if (span.strike) node = <s className="text-muted">{node}</s>;
    if (span.italic) node = <em>{node}</em>;
    if (span.bold) node = <strong className="font-semibold">{node}</strong>;
    return <span key={index}>{node}</span>;
  });
}

/** Shows a note with its formatting. Checklist items can be ticked when `onChange` is given. */
export function NoteText({
  note,
  onChange,
  className = "",
}: Readonly<{ note: string; onChange?: (note: string) => void; className?: string }>) {
  return (
    <div className={`flex flex-col gap-2 leading-relaxed ${className}`}>
      {parseNote(note).map((block, index) => {
        switch (block.kind) {
          case "heading":
            return (
              <h3 key={index} className="pt-1 text-base font-semibold text-ink">
                <Spans spans={block.spans} />
              </h3>
            );
          case "bullets":
            return (
              <ul key={index} className="list-disc space-y-1 pl-5 marker:text-muted">
                {block.items.map((item, i) => (
                  <li key={i}>
                    <Spans spans={item} />
                  </li>
                ))}
              </ul>
            );
          case "numbered":
            return (
              <ol key={index} start={block.start} className="list-decimal space-y-1 pl-5 marker:text-muted">
                {block.items.map((item, i) => (
                  <li key={i}>
                    <Spans spans={item} />
                  </li>
                ))}
              </ol>
            );
          case "checklist":
            return (
              <ul key={index} className="space-y-1">
                {block.items.map((item) => (
                  <li key={item.line} className="flex items-start gap-2">
                    <input
                      type="checkbox"
                      checked={item.checked}
                      disabled={!onChange}
                      onChange={() => onChange?.(toggleChecklistItem(note, item.line))}
                      aria-label={item.spans.map((span) => span.text).join("")}
                      className="mt-1.5 h-4 w-4 shrink-0 accent-accent"
                    />
                    <span className={item.checked ? "text-muted line-through" : ""}>
                      <Spans spans={item.spans} />
                    </span>
                  </li>
                ))}
              </ul>
            );
          default:
            return (
              <p key={index}>
                {block.lines.map((line, i) => (
                  <span key={i}>
                    {i > 0 && <br />}
                    <Spans spans={line} />
                  </span>
                ))}
              </p>
            );
        }
      })}
    </div>
  );
}

const ICONS = {
  undo: ["M9 14 4 9l5-5", "M4 9h11a5 5 0 0 1 0 10h-3"],
  redo: ["m15 14 5-5-5-5", "M20 9H9a5 5 0 0 0 0 10h3"],
  highlight: ["m9 11-6 6v3h9l3-3", "m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"],
  link: [
    "M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71",
    "M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71",
  ],
  bullets: ["M3 6h.01", "M3 12h.01", "M3 18h.01", "M8 6h13", "M8 12h13", "M8 18h13"],
  numbered: ["M10 6h11", "M10 12h11", "M10 18h11", "M4 6h1v4", "M4 10h2", "M6 18H4c0-1 2-2 2-3s-1-1.5-2-1"],
  checklist: ["m3 7 2 2 4-4", "m3 17 2 2 4-4", "M13 6h8", "M13 12h8", "M13 18h8"],
  clear: ["M4 7V4h16v3", "M5 20h6", "M13 4 8 20", "m15 15 5 5", "m20 15-5 5"],
} satisfies Record<string, string[]>;

function Icon({ name }: Readonly<{ name: keyof typeof ICONS }>) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {ICONS[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

const TOOL =
  "inline-flex h-8 min-w-8 items-center justify-center rounded-lg px-1.5 text-sm text-muted transition-colors hover:bg-hover hover:text-ink disabled:pointer-events-none disabled:opacity-35";
const DIVIDER = <span aria-hidden className="mx-0.5 h-5 w-px bg-line" />;
const IS_MAC = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
const MOD = IS_MAC ? "⌘" : "Ctrl+";

interface History {
  past: string[];
  future: string[];
}

/** A notes text box with a formatting toolbar, undo and a preview. The note stays plain text with markers. */
export function NoteEditor({
  value,
  onChange,
  onSubmit,
  onCancel,
  autoFocus = false,
  rows = 6,
}: Readonly<{
  value: string;
  onChange: (value: string) => void;
  onSubmit?: () => void;
  onCancel?: () => void;
  autoFocus?: boolean;
  rows?: number;
}>) {
  const box = useRef<HTMLTextAreaElement>(null);
  const selection = useRef<[number, number] | null>(null);
  const lastTyped = useRef(0);
  const [history, setHistory] = useState<History>({ past: [], future: [] });
  const [preview, setPreview] = useState(false);

  // After a toolbar edit, put the cursor back where the edit left it.
  useLayoutEffect(() => {
    const element = box.current;
    if (!element || !selection.current) return;
    element.focus();
    element.setSelectionRange(...selection.current);
    selection.current = null;
  }, [value, preview]);

  /** Changes the text, saving an undo step. Typing in quick succession shares one step. */
  function change(next: string, typed = false) {
    if (next === value) return;
    const now = Date.now();
    const newStep = !typed || now - lastTyped.current > 1_000;
    lastTyped.current = typed ? now : 0;
    if (newStep) setHistory({ past: [...history.past.slice(-99), value], future: [] });
    else if (history.future.length) setHistory({ ...history, future: [] });
    onChange(next);
  }

  function undo() {
    const previous = history.past.at(-1);
    if (previous === undefined) return;
    setHistory({ past: history.past.slice(0, -1), future: [value, ...history.future] });
    selection.current = [previous.length, previous.length];
    lastTyped.current = 0;
    onChange(previous);
  }

  function redo() {
    const next = history.future[0];
    if (next === undefined) return;
    setHistory({ past: [...history.past, value], future: history.future.slice(1) });
    selection.current = [next.length, next.length];
    lastTyped.current = 0;
    onChange(next);
  }

  function apply(edit: (text: string, start: number, end: number) => Edit | null): boolean {
    const element = box.current;
    if (!element || preview) return false;
    const result = edit(value, element.selectionStart, element.selectionEnd);
    if (!result) return false;
    selection.current = [result.start, result.end];
    change(result.text);
    return true;
  }

  const wrap = (marker: string) => () => apply((text, start, end) => toggleWrap(text, start, end, marker));
  const lines = (kind: LineKind) => () => apply((text, start, end) => toggleLines(text, start, end, kind));
  const actions = {
    heading: lines("heading"),
    bold: wrap("**"),
    italic: wrap("_"),
    strike: wrap("~~"),
    highlight: wrap("=="),
    link: () => apply(insertLink),
    bullets: lines("bullets"),
    numbered: lines("numbered"),
    checklist: lines("checklist"),
    clear: () => apply(clearFormatting),
  };

  // Shortcuts with the Cmd (Mac) or Ctrl key, by physical key so Shift doesn't change them.
  const SHORTCUTS: Record<string, () => unknown> = {
    KeyB: actions.bold,
    KeyI: actions.italic,
    KeyK: actions.link,
    "Shift+KeyX": actions.strike,
    "Shift+KeyH": actions.highlight,
    "Alt+Digit2": actions.heading,
    "Shift+Digit8": actions.bullets,
    "Shift+Digit7": actions.numbered,
    "Shift+Digit9": actions.checklist,
    Backslash: actions.clear,
    KeyZ: undo,
    "Shift+KeyZ": redo,
    KeyY: redo,
  };

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    const mod = event.metaKey || event.ctrlKey;
    if (mod) {
      const combo = `${event.altKey ? "Alt+" : ""}${event.shiftKey ? "Shift+" : ""}${event.code}`;
      const action = SHORTCUTS[combo];
      if (action) {
        event.preventDefault();
        action();
        return;
      }
      if (event.key === "Enter" && onSubmit) {
        event.preventDefault();
        onSubmit();
      }
      return;
    }
    if (event.key === "Escape" && onCancel) {
      event.preventDefault();
      onCancel();
    } else if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      if (apply((text, start, end) => (start === end ? continueList(text, start) : null))) event.preventDefault();
    }
  }

  // Buttons don't take focus on mouse down, so the text box keeps its selection.
  const tool = (label: string, shortcut: string | null, action: () => unknown, content: ReactNode, disabled = false) => (
    <button
      type="button"
      aria-label={label}
      title={shortcut ? `${label} (${shortcut})` : label}
      disabled={disabled || (preview && label !== "Undo" && label !== "Redo")}
      onMouseDown={(event) => event.preventDefault()}
      onClick={action}
      className={TOOL}
    >
      {content}
    </button>
  );

  const tab = (label: string, on: boolean) => (
    <button
      type="button"
      role="tab"
      aria-selected={preview === on}
      onClick={() => setPreview(on)}
      className={`rounded-md px-2 py-1 text-xs font-semibold transition-colors ${
        preview === on ? "bg-hover text-ink" : "text-muted hover:text-ink"
      }`}
    >
      {label}
    </button>
  );

  return (
    <div className="overflow-hidden rounded-xl border border-line bg-panel focus-within:border-accent">
      <div className="flex flex-wrap items-center justify-between gap-1 border-b border-line px-1.5 py-1">
        <div role="toolbar" aria-label="Formatting" className="flex flex-wrap items-center gap-0.5">
          {tool("Undo", `${MOD}Z`, undo, <Icon name="undo" />, history.past.length === 0)}
          {tool("Redo", `${MOD}Shift+Z`, redo, <Icon name="redo" />, history.future.length === 0)}
          {DIVIDER}
          {tool("Heading", `${MOD}Alt+2`, actions.heading, <span className="font-bold">H</span>)}
          {tool("Bold", `${MOD}B`, actions.bold, <span className="font-bold">B</span>)}
          {tool("Italic", `${MOD}I`, actions.italic, <span className="font-serif italic">I</span>)}
          {tool("Strikethrough", `${MOD}Shift+X`, actions.strike, <span className="line-through">S</span>)}
          {tool("Highlight", `${MOD}Shift+H`, actions.highlight, <Icon name="highlight" />)}
          {tool("Link", `${MOD}K`, actions.link, <Icon name="link" />)}
          {DIVIDER}
          {tool("Bulleted list", `${MOD}Shift+8`, actions.bullets, <Icon name="bullets" />)}
          {tool("Numbered list", `${MOD}Shift+7`, actions.numbered, <Icon name="numbered" />)}
          {tool("Checklist", `${MOD}Shift+9`, actions.checklist, <Icon name="checklist" />)}
          {DIVIDER}
          {tool("Clear formatting", `${MOD}\\`, actions.clear, <Icon name="clear" />)}
        </div>
        <div role="tablist" aria-label="Notes view" className="flex gap-0.5">
          {tab("Write", false)}
          {tab("Preview", true)}
        </div>
      </div>
      {preview ? (
        <div className="min-h-32 px-3 py-2 text-sm text-ink">
          {value.trim() ? (
            <NoteText note={value} onChange={change} />
          ) : (
            <p className="text-muted">Nothing to preview yet.</p>
          )}
        </div>
      ) : (
        <textarea
          ref={box}
          autoFocus={autoFocus}
          rows={rows}
          aria-label="Notes"
          value={value}
          onChange={(event) => change(event.target.value, true)}
          onKeyDown={onKeyDown}
          placeholder="Swaps, tips, what to do differently next time…"
          className="block w-full resize-y bg-panel px-3 py-2 text-sm leading-relaxed text-ink placeholder:text-muted focus:outline-none"
        />
      )}
    </div>
  );
}

/** The recipe page's notes: shown formatted, and editable in place when `onSave` is given. */
export function Notes({ note, onSave }: Readonly<{ note: string; onSave?: (note: string) => void }>) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(note);
  if (!note && !onSave) return null;

  function save() {
    onSave?.(text.trim());
    setEditing(false);
  }

  return (
    <section aria-labelledby="recipe-notes" className="rounded-2xl border border-line bg-panel p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 id="recipe-notes" className="text-sm font-semibold text-ink">
          Notes
        </h2>
        {onSave && !editing && (
          <button
            type="button"
            onClick={() => {
              setText(note);
              setEditing(true);
            }}
            className="text-sm font-semibold text-accent hover:underline"
          >
            {note ? "Edit" : "Add a note"}
          </button>
        )}
      </div>

      {editing ? (
        <div className="mt-2 flex flex-col gap-2">
          <NoteEditor value={text} onChange={setText} onSubmit={save} onCancel={() => setEditing(false)} autoFocus />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(false)} className={GHOST}>
              Cancel
            </button>
            <button type="button" onClick={save} className={PRIMARY}>
              Save note
            </button>
          </div>
        </div>
      ) : note ? (
        <NoteText note={note} onChange={onSave} className="mt-2 text-[15px] text-ink" />
      ) : (
        <p className="mt-1 text-sm text-muted">Swaps, tips, what to do differently next time.</p>
      )}
    </section>
  );
}
