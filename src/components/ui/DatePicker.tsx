"use client";

import { useEffect, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";

type Props = {
  label: string;
  value: string;
  onChange: (date: string) => void;
  required?: boolean;
  min?: string;
  max?: string;
};

const iso = (date: Date) => date.toISOString().slice(0, 10);
const monthName = new Intl.DateTimeFormat("en-GB", {
  month: "long", year: "numeric", timeZone: "UTC",
});
const fullDate = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "full", timeZone: "UTC",
});

export function DatePicker({ label, value, onChange, required, min = "", max = "" }: Props) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const [cursor, setCursor] = useState("");
  const [today, setToday] = useState("");
  const allowed = (day: string) => (!min || day >= min) && (!max || day <= max);
  const clamp = (day: string) => min && day < min ? min : max && day > max ? max : day;

  useEffect(() => {
    const box = popup.current!;
    function position() {
      if (!box.matches(":popover-open")) return;
      const field = trigger.current!.parentElement!.getBoundingClientRect();
      const below = field.bottom + 8;
      const above = field.top - box.offsetHeight - 8;
      const bottomLimit = innerHeight - box.offsetHeight - 8;
      const top = below <= bottomLimit ? below : above >= 8 ? above : bottomLimit;
      box.style.left = Math.max(8, Math.min(field.left, innerWidth - box.offsetWidth - 8)) + "px";
      box.style.top = Math.max(8, top) + "px";
    }
    box.addEventListener("toggle", position);
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    return () => {
      box.removeEventListener("toggle", position);
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
    };
  }, []);

  function select(day: string) {
    onChange(day);
    popup.current?.hidePopover();
    trigger.current?.focus();
  }

  // Calendar arithmetic uses UTC midnight so device time zones cannot shift a day.
  const current = new Date(cursor || "2000-01-01");
  const date = (offset: number, day: number) =>
    new Date(Date.UTC(current.getUTCFullYear(), current.getUTCMonth() + offset, day));
  const first = date(0, 1);
  function move(day: string) {
    flushSync(() => setCursor(clamp(day)));
    popup.current?.querySelector<HTMLButtonElement>('[tabindex="0"]')?.focus();
  }

  return (
    <div className="grid gap-1.5 text-[13px] font-medium">
      <label htmlFor={id}>{label}</label>
      <div className="relative">
        <input
          id={id} required={required} type="date" className="control date-field"
          min={min || undefined} max={max || undefined} value={value}
          onChange={e => onChange(e.target.value)}
        />
        <button
          type="button" ref={trigger} popoverTarget={id + "-calendar"}
          aria-label={`Choose ${label} date`} aria-haspopup="dialog"
          className="absolute inset-y-1 right-1 grid w-9 place-items-center rounded-xl text-[#456580] hover:bg-[#eaf3fb] hover:text-[#00629e]"
          onClick={() => {
            const now = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
            setToday(now);
            setCursor(clamp(value || now));
          }}
        >
          <CalendarDays size={17} />
        </button>
        <div
          ref={popup} popover="auto" id={id + "-calendar"} role="dialog"
          aria-label={`${label} date calendar`}
          className="date-calendar"
          onToggle={e => {
            if (e.newState !== "open") return;
            const box = e.currentTarget;
            box.querySelector<HTMLButtonElement>('[tabindex="0"]')?.focus();
          }}
          onBlur={e => {
            if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget) && e.relatedTarget !== trigger.current)
              e.currentTarget.hidePopover();
          }}
        >
          <div className="flex items-center justify-between">
            <strong aria-live="polite" className="pl-2 text-sm">{monthName.format(first)}</strong>
            <div className="flex gap-1">
              {[-1, 1].map(step => (
                <button key={step} type="button" aria-label={step < 0 ? "Previous month" : "Next month"}
                  disabled={!allowed(iso(step < 0 ? date(0, 0) : date(1, 1)))}
                  onClick={() => setCursor(clamp(iso(date(step, 1))))}>
                  {step < 0 ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}
                </button>
              ))}
            </div>
          </div>
          <div className="my-2 grid grid-cols-7 gap-0.5 text-center">
            {["Su","Mo","Tu","We","Th","Fr","Sa"].map(day =>
              <span key={day} className="py-2 text-[11px] font-semibold text-[#5c7488]">{day}</span>
            )}
            {Array.from({length: 42}, (_, i) => {
              const day = date(0, i + 1 - first.getUTCDay());
              const key = iso(day);
              return (
                <button type="button" key={key} disabled={!allowed(key)}
                  aria-label={fullDate.format(day)} aria-pressed={key === value}
                  aria-current={key === today ? "date" : undefined}
                  tabIndex={key === cursor ? 0 : -1}
                  className={day.getUTCMonth() !== first.getUTCMonth() ? "text-[#7890a5]" : ""}
                  onClick={() => select(key)}
                  onKeyDown={e => {
                    const offsets: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
                    if (!(e.key in offsets)) return;
                    e.preventDefault();
                    move(iso(date(0, current.getUTCDate() + offsets[e.key])));
                  }}>
                  {day.getUTCDate()}
                </button>
              );
            })}
          </div>
          <div className="flex justify-between border-t border-[#e4ecf4] pt-2 font-semibold text-[#00629e]">
            <button type="button" onClick={() => select("")}>Clear</button>
            <button type="button" disabled={!allowed(today)} onClick={() => select(today)}>Today</button>
          </div>
        </div>
      </div>
    </div>
  );
}
