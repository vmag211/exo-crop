"use client";

/**
 * The descent: plays once per session per field when the URL has ?from=welcome, then removes
 * that param. Foundation stub: renders nothing.
 */
export type DescentProps = {
  field: { id: string; name: string; county: string; acres?: number; lat: number; lon: number };
};

export function Descent(_props: DescentProps) {
  void _props;
  return null;
}
