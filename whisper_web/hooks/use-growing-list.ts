"use client";

import { useState } from "react";

export function useGrowingList<Item>({
  items,
  pageSize,
}: {
  items: readonly Item[];
  pageSize: number;
}) {
  const [count, setCount] = useState(pageSize);
  return {
    shown: items.slice(0, count),
    left: Math.max(items.length - count, 0),
    showMore: () => setCount((current) => current + pageSize),
  };
}
