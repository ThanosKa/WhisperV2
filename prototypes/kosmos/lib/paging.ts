type PaginationItem = number | "ellipsis-start" | "ellipsis-end";

const range = ({ from, to }: { from: number; to: number }) =>
  Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);

type PaginationItemsOptions = {
  page: number;
  pageCount: number;
  siblings?: number;
};

function paginationItems({
  page,
  pageCount,
  siblings = 1,
}: PaginationItemsOptions): PaginationItem[] {
  const slots = siblings * 2 + 5;
  if (pageCount <= slots) return range({ from: 1, to: pageCount });
  const start = Math.max(
    3,
    Math.min(page - siblings, pageCount - siblings * 2 - 2),
  );
  const end = Math.min(
    pageCount - 2,
    Math.max(page + siblings, siblings * 2 + 3),
  );
  return [
    1,
    start > 3 ? "ellipsis-start" : 2,
    ...range({ from: start, to: end }),
    end < pageCount - 2 ? "ellipsis-end" : pageCount - 1,
    pageCount,
  ];
}

function paginationItemsByWidth({
  page,
  pageCount,
  siblings = 1,
}: PaginationItemsOptions) {
  const wide = paginationItems({ page, pageCount, siblings });
  const narrow = paginationItems({ page, pageCount, siblings: 0 });
  const position = (item: PaginationItem) =>
    item === "ellipsis-start"
      ? 1.5
      : item === "ellipsis-end"
        ? pageCount - 0.5
        : item;
  return [...new Set([...wide, ...narrow])]
    .sort((a, b) => position(a) - position(b))
    .map((item) => ({
      item,
      wide: wide.includes(item),
      narrow: narrow.includes(item),
    }));
}

function pageCount({ total, pageSize }: { total: number; pageSize: number }) {
  return Math.max(1, Math.ceil(total / pageSize));
}

function clampPage({ page, pageCount }: { page: number; pageCount: number }) {
  return Math.min(Math.max(1, page), Math.max(1, pageCount));
}

function pageRows({
  page,
  pageSize,
  total,
}: {
  page: number;
  pageSize: number;
  total: number;
}) {
  if (total <= 0) return { from: 0, to: 0 };
  const from = (page - 1) * pageSize + 1;
  return { from, to: Math.min(total, from + pageSize - 1) };
}

function pageForPageSize({
  page,
  pageSize,
  nextPageSize,
}: {
  page: number;
  pageSize: number;
  nextPageSize: number;
}) {
  return Math.floor(((page - 1) * pageSize) / nextPageSize) + 1;
}

export {
  clampPage,
  pageCount,
  pageForPageSize,
  pageRows,
  paginationItems,
  paginationItemsByWidth,
  type PaginationItem,
};
