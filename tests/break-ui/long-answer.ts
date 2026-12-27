const SECTION = [
  `## Where the renewal stands

They want to renew, but not at the new list price. Dana said it twice: the budget for this year is closed, and anything above **€24,000** needs a new approval round. That gives you room on terms, less on price.

- The current contract ends on **March 1**, and notice is due 30 days before it.
- They use 42 of 60 seats, so a smaller plan is their easiest way out.
- Support response time came up three times. It matters more to them than the discount.

### What to offer

1. Keep the price for twelve months if they sign before February 1.
2. Move the 18 unused seats to a pool they can call on during the year.
3. Put the four-hour support response in the contract, since you already meet it.`,
  `| Option | Yearly | Seats | Support |
| --- | --- | --- | --- |
| Renew as is | €26,400 | 60 | One business day |
| Fixed price | €24,000 | 60 | Four hours |
| Smaller plan | €19,800 | 45 | One business day |

The fixed price is the one to lead with. It stays inside the approved budget, and it costs you less than the smaller plan would.

> "If the number stays where it is, I can sign this without going back to finance."

You can check the difference yourself:

\`\`\`ts
const seats = { paid: 60, used: 42 };
const perSeat = 24_000 / seats.paid;

const unusedValue = (seats.paid - seats.used) * perSeat;
console.log(\`Unused seats are worth €\${unusedValue}\`);
\`\`\``,
  `### What to say next

Start with the support promise, not the price. Something like: "You told us response time is what hurts, so we want to put four hours in writing." Then name the date, and stop talking.

If they push on the discount again, ask what would have to be true for them to sign this week. That moves the talk from the number to the decision, and it tells you whether Dana can decide alone.`,
];

export const LONG_ANSWER = SECTION.join("\n\n");

export type Delta = { after: number; text: string };

function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1_664_525 + 1_013_904_223) % 4_294_967_296;
    return state / 4_294_967_296;
  };
}

export function deltasOf({
  text,
  seed = 7,
}: {
  text: string;
  seed?: number;
}): Delta[] {
  const random = seeded(seed);
  const deltas: Delta[] = [];
  let at = 0;
  while (at < text.length) {
    const size = 12 + Math.floor(random() * 58);
    const pause = random() < 0.08 ? 350 + random() * 350 : 60 + random() * 120;
    deltas.push({
      after: Math.round(pause),
      text: text.slice(at, at + size),
    });
    at += size;
  }
  return deltas;
}
