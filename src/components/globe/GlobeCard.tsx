"use client";

/**
 * The small white card the globe opens for a marker or for a spot on land: what it is, where it is,
 * and one button. The globe moves it every frame (placeGlobeCard) so it stays pinned above and to
 * the right of its point with a thin teal leader; it flips left or below near the frame's edges.
 * Marker card: label, detail, coordinates and the open button (a featured marker that has both a page
 * and a field offers both: the page first, then "Open this field"). Spot card: coordinates and, on
 * land, "Analyze this spot" (any point on Earth can be a field); on water or ice it says so and
 * offers nothing to open.
 */

import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, useTransition, type KeyboardEvent, type RefObject } from "react";

import type { Surface } from "@/components/globe/earth";
import { formatLatLon } from "@/components/globe/geo3d";
import type { GlobeMarker } from "@/components/globe/markers";
import { buttonClass } from "@/components/shared/Button";
import { fieldHref } from "@/components/shared/nav";
import { liveFieldId } from "@/lib/fieldId";

export type GlobeCardTarget =
  | { kind: "marker"; marker: GlobeMarker }
  | { kind: "spot"; lat: number; lon: number; surface: Surface };

const CARD_W = 280;
const GAP = 18; // gap between the point and the card, in px
const EDGE = 8; // keep the card this far inside the frame when there is room

const parts = new WeakMap<HTMLElement, { card: HTMLElement | null; leader: HTMLElement | null }>();

/**
 * Pin the card's anchor (the element GlobeCard renders) to a point in frame pixels. Imperative and
 * cheap, so the globe can call it every frame without React. The card sits above and to the right
 * of the point; it flips left or below when that would cross the frame's edge, and slides along
 * the edge when neither side has room. A thin leader runs from the point to the nearest spot on
 * the card. Hides the card while the point is behind the horizon.
 */
export function placeGlobeCard(
  anchor: HTMLElement,
  x: number,
  y: number,
  frameW: number,
  frameH: number,
  show: boolean,
): void {
  if (!show) {
    // Hidden by opacity and inert, not by visibility: an element that is still fading in is not yet
    // focusable by visibility (the reduced-motion rule makes every change a 0.01 ms transition), and
    // inert takes effect at once. Inert also keeps a hidden card out of the tab order and the reader.
    if (!anchor.inert) {
      anchor.inert = true;
      anchor.style.opacity = "0";
    }
    return;
  }
  anchor.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
  if (anchor.inert) {
    anchor.inert = false;
    anchor.style.opacity = "1";
  }
  let el = parts.get(anchor);
  if (!el || !el.card?.isConnected) {
    el = {
      card: anchor.querySelector<HTMLElement>("[data-globe-card]"),
      leader: anchor.querySelector<HTMLElement>("[data-globe-leader]"),
    };
    parts.set(anchor, el);
  }
  const h = Number(anchor.dataset.cardH) || 150;
  // Card box relative to the point.
  let left: number;
  if (x + GAP + CARD_W <= frameW - EDGE) left = GAP;
  else if (x - GAP - CARD_W >= EDGE) left = -GAP - CARD_W;
  else left = Math.max(EDGE, Math.min(frameW - EDGE - CARD_W, x + GAP)) - x;
  let top: number;
  if (y - GAP - h >= EDGE) top = -GAP - h;
  else if (y + GAP + h <= frameH - EDGE) top = GAP;
  else top = Math.max(EDGE, y - GAP - h) - y;
  if (el.card) el.card.style.transform = `translate3d(${left.toFixed(1)}px, ${top.toFixed(1)}px, 0)`;
  if (el.leader) {
    // From the point to the nearest spot on the card.
    const ex = Math.max(left, Math.min(left + CARD_W, 0));
    const ey = Math.max(top, Math.min(top + h, 0));
    const len = Math.hypot(ex, ey);
    el.leader.style.width = `${len.toFixed(1)}px`;
    el.leader.style.transform = `rotate(${((Math.atan2(ey, ex) * 180) / Math.PI).toFixed(2)}deg)`;
  }
}

export function GlobeCard({
  target,
  anchorRef,
  onClose,
  onReady,
  focusIn = false,
}: {
  target: GlobeCardTarget;
  /** The globe keeps this to move the card; React clears it when the card closes. */
  anchorRef: RefObject<HTMLDivElement | null>;
  /** Close the card (the globe also returns focus to itself). */
  onClose: () => void;
  /** Called once the card has been measured, so the globe can place it before it is shown. */
  onReady: () => void;
  /** Move keyboard focus into the card when it opens (opened from the keyboard). */
  focusIn?: boolean;
}) {
  const router = useRouter();
  const [pending, startOpening] = useTransition();
  // Which button was pressed, so only that one says "Opening…" while both are held.
  const [opening, setOpening] = useState<"primary" | "field" | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const primaryRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    const card = cardRef.current;
    if (!anchor || !card) return;
    anchor.dataset.cardH = String(card.offsetHeight);
    onReady();
  }, [anchorRef, onReady, target]);

  useEffect(() => {
    if (!focusIn) return;
    // The layout effect above has already pinned the card, which makes it focusable.
    (primaryRef.current ?? closeRef.current)?.focus();
  }, [focusIn]);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "Escape") return;
    e.preventDefault();
    e.stopPropagation();
    onClose();
  };

  let title: string;
  let coords: string;
  let note: string | null = null;
  let detail: string | null = null;
  let action: { label: string; href: string } | null = null;
  // A featured marker (a page of its own) that is also a field offers the field itself as a second button.
  let fieldAction: { href: string } | null = null;
  if (target.kind === "marker") {
    const mk = target.marker;
    title = mk.label;
    detail = mk.detail ?? null;
    coords = formatLatLon(mk.lat, mk.lon);
    if (mk.href) {
      action = { label: mk.hrefLabel ?? "Open", href: mk.href };
      if (mk.id) fieldAction = { href: fieldHref(mk.id, { fromWelcome: true }) };
    } else if (mk.id) action = { label: "Open this field", href: fieldHref(mk.id, { fromWelcome: true }) };
  } else {
    title = "This spot";
    coords = formatLatLon(target.lat, target.lon);
    if (target.surface === "land") {
      const id = liveFieldId(target.lat, target.lon);
      note =
        "Exo Crop reads 25 years of NASA data for this point. Outside the US there is no USDA crop history, and we say so.";
      if (id) action = { label: "Analyze this spot", href: fieldHref(id, { fromWelcome: true }) };
    } else if (target.surface === "water") {
      note = "That looks like water. Pick a spot on land.";
    } else {
      note = "Ice and snow here: no farmland data.";
    }
  }

  const go = action;
  const goField = fieldAction;

  return (
    <div ref={anchorRef} inert className="pointer-events-none absolute left-0 top-0 z-20" style={{ opacity: 0 }}>
      {/* Where the point is, and a thin teal leader to the card. The pale outline keeps both visible on dark ocean. */}
      <span
        aria-hidden="true"
        className="absolute left-0 top-0 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-paper bg-teal"
      />
      <span
        data-globe-leader
        aria-hidden="true"
        className="absolute left-0 top-0 h-px bg-teal shadow-[0_0_0_1px_rgb(255_255_255/0.55)]"
        style={{ width: 0, transformOrigin: "0 0" }}
      />
      <div
        ref={cardRef}
        data-globe-card
        role="dialog"
        aria-label={title}
        onKeyDown={onKeyDown}
        className="pointer-events-auto absolute rounded-card border border-line bg-paper p-4 text-left text-loam shadow-lift"
        style={{ width: CARD_W, left: 0, top: 0 }}
      >
        <button
          ref={closeRef}
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="absolute right-2 top-2 inline-flex size-8 items-center justify-center rounded-control text-muted transition-colors hover:bg-teal-soft hover:text-loam"
        >
          <svg aria-hidden="true" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
            <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" />
          </svg>
        </button>
        <p className="pr-8 font-display text-[17px] font-semibold leading-snug">{title}</p>
        {detail ? <p className="mt-1 text-[14px] leading-[1.45] text-muted">{detail}</p> : null}
        <p className="mt-2 text-[13px] text-loam-2">
          {coords.split(", ").map((part, i) => (
            <span key={part}>
              {i > 0 ? ", " : ""}
              <span className="figure">{part}</span>
            </span>
          ))}
        </p>
        {note ? <p className="mt-2 text-[14px] leading-[1.45] text-muted">{note}</p> : null}
        {go ? (
          <button
            ref={primaryRef}
            type="button"
            className={buttonClass("primary", "sm", "mt-3 w-full")}
            aria-disabled={pending || undefined}
            aria-busy={pending}
            onClick={() => {
              if (pending) return;
              setOpening("primary");
              startOpening(() => router.push(go.href));
            }}
          >
            {pending && opening === "primary" ? "Opening…" : go.label}
          </button>
        ) : null}
        {goField ? (
          <button
            type="button"
            className={buttonClass("secondary", "sm", "mt-2 w-full")}
            aria-disabled={pending || undefined}
            aria-busy={pending && opening === "field"}
            onClick={() => {
              if (pending) return;
              setOpening("field");
              startOpening(() => router.push(goField.href));
            }}
          >
            {pending && opening === "field" ? "Opening…" : "Open this field"}
          </button>
        ) : null}
      </div>
    </div>
  );
}
