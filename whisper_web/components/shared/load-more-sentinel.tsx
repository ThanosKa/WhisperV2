"use client";

export function LoadMoreSentinel({
  testId,
  onVisible,
}: {
  testId?: string;
  onVisible: () => void;
}) {
  return (
    <div
      data-testid={testId}
      ref={(node) => {
        if (node === null) return;
        const observer = new IntersectionObserver(
          (entries) => {
            if (entries[0]?.isIntersecting) onVisible();
          },
          { root: null, rootMargin: "200px", threshold: 0 },
        );
        observer.observe(node);
        return () => observer.disconnect();
      }}
    />
  );
}
