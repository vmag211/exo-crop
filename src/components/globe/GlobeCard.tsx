"use client";

/**
 * The small white card the globe opens for a marker or for a spot on land: what it is, where it is,
 * and one button. The globe moves it every frame (placeGlobeCard) so it stays pinned above and to
 * the right of its point with a thin teal leader; it flips left or below near the frame's edges.
 * Marker card: label, detail, coordinates and the open button. Spot card: coordinates and, on
 * land, "Analyse this spot" (any point on Earth can be a field); on water or ice it says so and
 * offers nothing to open.
 */

import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useTransition, type KeyboardEvent, type RefObject } from "react";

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
const GAP = 18; // diagonal offset of the card's near corner from the point, in px
const LEADER = Math.round(GAP * Math.SQRT2 * 100) / 100;
const EDGE = 8; // keep the card this far inside the frame when there is room

/**
 * Pin the card's anchor (the element GlobeCard renders) to a point in frame pixels. Imperative and
 * cheap, so the globe can call it every frame without React. Hides the card while the point is
 * behind the horizon, and flips it to the left or below when it would cross the frame's edge.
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
  const h = Number(anchor.dataset.cardH) || 150;
  const flipX = x + GAP + CARD_W > frameW - EDGE && x - GAP - CARD_W >= EDGE;
  const flipY = y - GAP - h < EDGE && y + GAP + h <= frameH - EDGE;
  anchor.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
  if (anchor.inert) {
    anchor.inert = false;
    anchor.style.opacity = "1";
  }
  const side = `${flipX ? 1 : 0}${flipY ? 1 : 0}`;
  if (anchor.dataset.side === side) return;
  anchor.dataset.side = side;
  const card = anchor.querySelector<HTMLElement>("[data-globe-card]");
  const leader = anchor.querySelector<HTMLElement>("[data-globe-leader]");
  if (card) {
    card.style.left = `${flipX ? -(GAP + CARD_W) : GAP}px`;
    card.style.top = `${flipY ? GAP : -(GAP + h)}px`;
  }
  if (leader) {
    const deg = Math.atan2(flipY ? 1 : -1, flipX ? -1 : 1) * (180 / Math.PI);
    leader.style.transform = `rotate(${deg}deg)`;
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
  if (target.kind === "marker") {
    const mk = target.marker;
    title = mk.label;
    detail = mk.detail ?? null;
    coords = formatLatLon(mk.lat, mk.lon);
    if (mk.href) action = { label: mk.hrefLabel ?? "Open", href: mk.href };
    else if (mk.id) action = { label: "Open this field", href: fieldHref(mk.id, { fromWelcome: true }) };
  } else {
    title = "This spot";
    coords = formatLatLon(target.lat, target.lon);
    if (target.surface === "land") {
      const id = liveFieldId(target.lat, target.lon);
      note =
        "Exo Crop reads 25 years of NASA data for this point. Outside the US there is no USDA crop history, and we say so.";
      if (id) action = { label: "Analyse this spot", href: fieldHref(id, { fromWelcome: true }) };
    } else if (target.surface === "water") {
      note = "That looks like water. Pick a spot on land.";
    } else {
      note = "Ice and snow here: no farmland data.";
    }
  }

  const go = action;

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
        style={{ width: LEADER, transformOrigin: "0 0", transform: "rotate(-45deg)" }}
      />
      <div
        ref={cardRef}
        data-globe-card
        role="dialog"
        aria-label={title}
        onKeyDown={onKeyDown}
        className="pointer-events-auto absolute rounded-card border border-line bg-paper p-4 text-left text-loam shadow-lift"
        style={{ width: CARD_W, left: GAP, top: -(GAP + 150) }}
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
            disabled={pending}
            aria-busy={pending}
            onClick={() => startOpening(() => router.push(go.href))}
          >
            {pending ? "Opening…" : go.label}
          </button>
        ) : null}
      </div>
    </div>
  );
}
