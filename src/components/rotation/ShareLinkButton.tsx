"use client";

// "Share with your extension agent": copies this page's link (the address bar, so an active
// ?scenario= travels with it). Confirms in words ("Link copied"). If the browser refuses the
// clipboard, the link is shown in a field, selected, so it can be copied by hand.

import { useEffect, useId, useRef, useState } from "react";

import { buttonClass } from "@/components/shared/Button";
import { Icon } from "@/components/shared/Icon";

type State = "idle" | "copied" | "manual";

// Icon and label cross-fade: scale 0.25 -> 1, opacity, 4 px blur, 300 ms, cubic-bezier(0.2, 0, 0, 1).
const SWAP = "transition-[opacity,scale,filter] duration-300 ease-[cubic-bezier(0.2,0,0,1)]";
const HIDDEN = "scale-[0.25] opacity-0 blur-[4px]";
const SHOWN = "scale-[1] opacity-100 blur-[0px]";

export function ShareLinkButton({ label = "Share with your extension agent" }: { label?: string }) {
  const [state, setState] = useState<State>("idle");
  const [link, setLink] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const inputId = useId();

  useEffect(() => () => window.clearTimeout(timer.current), []);

  useEffect(() => {
    if (state !== "manual") return;
    inputRef.current?.focus();
    inputRef.current?.select();
  }, [state]);

  async function share() {
    const href = window.location.href;
    setLink(href);
    window.clearTimeout(timer.current);
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard not available");
      await navigator.clipboard.writeText(href);
      setState("copied");
      timer.current = window.setTimeout(() => setState("idle"), 3000);
    } catch {
      setState("manual");
    }
  }

  const copied = state === "copied";

  return (
    <>
      <button
        type="button"
        onClick={share}
        className={buttonClass("secondary", "md", copied ? "border-field-green! bg-sage-soft!" : "")}
      >
        <span className="relative size-5 shrink-0">
          <Icon name="link" className={`absolute inset-0 ${SWAP} ${copied ? HIDDEN : SHOWN}`} />
          <Icon name="check" className={`absolute inset-0 text-field-green ${SWAP} ${copied ? SHOWN : HIDDEN}`} />
        </span>
        <span className="grid">
          <span className={`col-start-1 row-start-1 ${SWAP} ${copied ? "opacity-0 blur-[4px]" : "opacity-100 blur-[0px]"}`}>
            {label}
          </span>
          <span
            aria-hidden="true"
            className={`col-start-1 row-start-1 text-center text-field-green ${SWAP} ${copied ? "opacity-100 blur-[0px]" : "opacity-0 blur-[4px]"}`}
          >
            Link copied
          </span>
        </span>
      </button>

      <span role="status" aria-live="polite" className="sr-only">
        {copied ? "Link copied" : state === "manual" ? "We could not copy the link. It is shown below so you can copy it by hand." : ""}
      </span>

      {state === "manual" ? (
        <div className="w-full rounded-control border border-line bg-oat p-4">
          <label htmlFor={inputId} className="text-[15px] font-medium text-loam">
            Copy this link by hand
          </label>
          <input
            id={inputId}
            ref={inputRef}
            readOnly
            value={link}
            onFocus={(e) => e.currentTarget.select()}
            className="figure mt-2 h-11 w-full rounded-control border border-line bg-paper px-3 text-[14px] text-loam"
          />
          <p className="mt-2 text-[14px] text-loam-2">
            Your browser would not copy it for you. The link is selected: press Ctrl+C (Cmd+C on a Mac), then paste it into your message.
          </p>
        </div>
      ) : null}
    </>
  );
}
