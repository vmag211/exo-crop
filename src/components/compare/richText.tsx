// Puts React elements into a translated sentence. t(key, vars) fills the words as usual and leaves any
// {placeholder} it was not given; fillNodes swaps those for elements (a link, a figure in mono, a
// RotationName), so each language keeps its own word order around them.

import { Fragment, type ReactNode } from "react";

export function fillNodes(text: string, nodes: Record<string, ReactNode>): ReactNode {
  return text.split(/(\{\w+\})/).map((part, i) => {
    const name = /^\{(\w+)\}$/.exec(part)?.[1];
    return name !== undefined && name in nodes ? <Fragment key={i}>{nodes[name]}</Fragment> : part;
  });
}
