const numbers = new Intl.NumberFormat("en-US");

export const formatCount = (count: number) => numbers.format(count);

export const countOf = ({
  count,
  one,
  many,
}: {
  count: number;
  one: string;
  many: string;
}) => `${formatCount(count)} ${count === 1 ? one : many}`;
