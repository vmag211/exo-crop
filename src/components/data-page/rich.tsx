// A translated sentence that holds a few pieces of JSX: the message keeps a placeholder such as
// {rainMm} where the element goes, and rich() swaps it in. Pass plain-text values to t(...) as usual
// (they are filled first); t() leaves an unknown placeholder untouched, so the JSX ones survive.

import { Fragment, type ReactNode } from "react";

export function rich(text: string, parts: Record<string, ReactNode>): ReactNode[] {
  return text.split(/(\{\w+\})/g).map((chunk, i) => {
    const name = /^\{(\w+)\}$/.exec(chunk)?.[1];
    return name !== undefined && name in parts ? <Fragment key={i}>{parts[name]}</Fragment> : chunk;
  });
}
