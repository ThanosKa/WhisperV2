const lines = (...parts: string[]) => parts.join("\n");

const fence = ({ language, code }: { language: string; code: string }) =>
  lines(`\`\`\`${language}`, code, "```");

export const HEADINGS_AND_LISTS = lines(
  "## Renewal plan for Northwind",
  "",
  "They want to renew, but **not at the new list price**. Dana said it twice: the budget is *closed*, and anything above ~~€26,400~~ **€24,000** needs a new approval round.",
  "",
  "# What the contract says",
  "## What they use today",
  "### Seats",
  "#### Support team",
  "##### Night shift",
  "###### Contractors",
  "",
  "1. Keep the price for twelve months if they sign before February 1.",
  "2. Move the unused seats to a pool.",
  "   - The pool resets every quarter.",
  "   - Seats come back when a contractor leaves.",
  "     - Only an admin can hand one out.",
  "       - The night shift lead is an admin too.",
  "         1. Ask her for the current list.",
  "         2. Compare it with the invoice.",
  "3. Put the four-hour support answer in the contract.",
  "",
  "   A second paragraph inside the third item, because the answer explains why the support promise costs nothing.",
  "",
  "   > A quote inside the same item.",
  "",
  "Before the call:",
  "",
  "- [x] Read the current contract",
  "- [ ] Ask finance for the approval limit",
  "  - [x] Find out who signs",
  "  - [ ] Write to `bartholomew.fitzgerald@northwind-industries-holdings.example.com`",
  "- [ ] Send the offer",
  "",
  "---",
  "",
  "Kind regards,",
  "Sam",
  "Whisper test team",
);

export const WIDE_TABLE = lines(
  "Here is every option side by side.",
  "",
  "| Option | Yearly price | Seats | Support answer | Data region | Contract length | Notice period | Who signs | Notes |",
  "| :--- | ---: | ---: | :---: | --- | --- | --- | --- | --- |",
  "| Renew as is | €26,400.00 | 60 | One business day | Frankfurt | 12 months | 30 days | Aleksandra Wiśniewska-Kowalczyk | Needs a new approval round, because it is above the limit finance set in autumn |",
  "| Fixed price | €24,000.00 | 60 | Four hours | Frankfurt | 24 months | 60 days | Đặng Thị Ngọc Hân | **Lead with this one** |",
  "| Smaller plan | €19,800.00 | 45 | One business day | Dublin | 12 months | 30 days | Jo | See `plans/smaller-plan.md` |",
  "| No renewal | €0.00 | 0 | — | — | — | — | — | [Export guide](https://docs.example.com/export) |",
  "",
  "And a small one:",
  "",
  "| Day | Open |",
  "| --- | --- |",
  "| Monday | Yes |",
);

export const TABLE_ONLY = lines(
  "| Plan | Seats | Price |",
  "| --- | ---: | ---: |",
  "| Small | 5 | €45 |",
  "| Large | 120 | €1,080 |",
);

export const CODE_IN_MANY_LANGUAGES = lines(
  "Run `pnpm install --frozen-lockfile --filter @northwind-industries/customer-notifications-service` first.",
  "",
  fence({
    language: "ts",
    code: lines(
      'type Seat = { id: string; holder: string | null; kind: "paid" | "pooled" };',
      "",
      "export const unusedSeats = (seats: readonly Seat[]) =>",
      '  seats.filter((seat) => seat.holder === null && seat.kind === "paid").map((seat) => ({ ...seat, label: `Seat ${seat.id} has no holder and can move to the pool on the first day of the next quarter` }));',
      "",
      "console.log(unusedSeats([]).length);",
      "// Prints 0",
    ),
  }),
  "",
  fence({
    language: "bash",
    code: 'curl -sS -X POST https://api.example.com/v1/organizations/northwind-industries-holdings/seats/transfer?dry_run=true -H \'content-type: application/json\' -d \'{"from":"paid","to":"pool","count":18}\'',
  }),
  "",
  fence({
    language: "sql",
    code: lines(
      "SELECT holder, COUNT(*) AS seats",
      "FROM seats",
      "WHERE released_at IS NULL",
      "GROUP BY holder;",
    ),
  }),
  "",
  fence({
    language: "c++",
    code: lines("#include <vector>", "int main() { return 0; }"),
  }),
  "",
  fence({
    language: "json",
    code: '{ "plan": "pro_plus", "seats": 60, "used": 42 }',
  }),
  "",
  fence({
    language: "diff",
    code: lines("- seats: 60", "+ seats: 42"),
  }),
  "",
  fence({
    language: "",
    code: 'No language on this one, only a very long line of log output 2031-04-02T09:41:07.123Z level=warn module=seats msg="transfer skipped" reason="the pool is full"',
  }),
  "",
  "An empty block:",
  "",
  "```ts",
  "```",
);

export const CODE_ONLY = fence({
  language: "python",
  code: lines(
    "def unused(seats):",
    "    return [seat for seat in seats if seat.holder is None]",
  ),
});

export const LINKS_AND_QUOTES = lines(
  "Start with the [seat transfer guide](https://docs.example.com/guides/seats/transfer), then open this one:",
  "",
  "https://reports.example.com/organizations/northwind-industries-holdings/exports/2031/04/02/a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6?token=not-a-real-token-only-a-long-one&redirect=%2Freports%2Fseats%2Fby-team",
  "",
  "> If the number stays where it is, I can sign this without going back to finance.",
  ">",
  "> > And if it moves?",
  ">",
  "> Then we need a new round. See `finance/approval-limits.md`.",
  "",
  "***",
  "",
  "Write to help@example.com, or call +30 210 000 0000. The limit comes from the policy[^1].",
  "",
  "[^1]: Section 4.2 of the made-up purchasing policy.",
);

export const MATH_AND_DIAGRAM = lines(
  "The value of the unused seats is $v = (p - u) \\cdot c$, so:",
  "",
  "$$",
  "v = (60 - 42) \\cdot \\frac{24000}{60} = 7200",
  "$$",
  "",
  "The path to a signature:",
  "",
  fence({
    language: "mermaid",
    code: lines(
      "graph LR",
      "  A[Offer] --> B{Under the limit?}",
      "  B -- yes --> C[Dana signs]",
      "  B -- no --> D[Finance round]",
    ),
  }),
);

export const RAW_HTML = lines(
  "The page prints <b>bold</b> and <script>alert(1)</script> as text, and &amp; becomes one sign.",
  "",
  '<div style="position:fixed;inset:0;background:red">',
  '  <img src="x" onerror="alert(1)">',
  '  <iframe src="https://example.com"></iframe>',
  "</div>",
  "",
  "[A link that must not run](javascript:alert(1)) and 3 < 5 > 2.",
);

export const IMAGES = lines(
  "The chart from the report:",
  "",
  "![Seats used per team over the last twelve months, with the night shift in orange](https://images.example.com/charts/seats-by-team-panorama-4800x400.png)",
  "",
  "![](https://images.example.com/charts/no-description.png)",
  "",
  "[![Seat report badge](https://images.example.com/badge.svg)](https://reports.example.com/seats)",
);

export const STOPPED_IN_CODE = lines(
  "Here is the whole file:",
  "",
  "```tsx",
  "export function SeatList({ seats }: { seats: Seat[] }) {",
  "  return (",
  "    <ul>",
  "      {seats.map((seat) => (",
  "        <li key={sea",
);

export const STOPPED_IN_TABLE = lines(
  "The four teams compare like this:",
  "",
  "| Team | Seats | Used |",
  "| --- | --- | --- |",
  "| Support | 40 | 31 |",
  "| Night sh",
);

export const STOPPED_IN_BOLD =
  "The first contract renews on its own every year. The second one ends unless **both sides sign a [new sched";

export const GREEK = lines(
  "## Περίληψη συνάντησης με τη λογίστρια",
  "",
  "Συμφωνήσαμε ότι **οι συνδρομές εκπίπτουν**, αρκεί να υπάρχει τιμολόγιο.",
  "",
  "1. Ποια έξοδα εκπίπτουν φέτος;",
  "2. Πότε είναι η επόμενη δήλωση ΦΠΑ;",
  "3. Τι χαρτιά κρατάμε για κάθε συνδρομή;",
  "",
  "> «Χωρίς παραστατικό δεν περνάει τίποτα.»",
);

export const ARABIC = lines(
  "## ملخص الاجتماع",
  "",
  "اتفقنا على تمديد العقد لمدة **اثني عشر شهرًا** بالسعر نفسه (24,000 يورو).",
  "",
  "- أرسل العرض إلى نور الهدى عبد الرحمن",
  "- اطلب موافقة الإدارة المالية قبل يوم الخميس",
  "  - استخدم الأمر `pnpm seats:list`",
  "",
  "| البند | القيمة |",
  "| --- | --- |",
  "| المقاعد | 60 |",
  "| المستخدم | 42 |",
);

export const HEBREW = lines(
  "הפגישה הבאה ביום חמישי בשעה 10:00.",
  "",
  "1. לשלוח את ההצעה",
  "2. לבדוק את החוזה",
);

export const CHINESE_AND_JAPANESE = lines(
  "## 会议纪要",
  "",
  "王秀英确认了续约价格，但是希望把没有使用的席位转入共享池，这样夜班的同事在需要的时候就可以直接领取，不用再等审批流程走完。",
  "",
  "- 二月一日之前签字",
  "- 支持团队四小时内回复",
  "",
  "次回の打ち合わせは木曜日の午前十時からです。資料は前日までに共有してください。",
);

export const EMOJI =
  "👩‍👩‍👧‍👦 Four people, one family sign. 🏳️‍🌈 🇬🇷 👍🏽\n\n- 🦊 Fox\n- 🧑🏿‍💻 Developer";

export const LONG_QUESTION = lines(
  "Why does this fail? It worked yesterday and I did not touch it.",
  "",
  "    TypeError: Cannot read properties of undefined (reading 'holder')",
  "        at unusedSeats (file:///Users/sam/northwind-industries-holdings/packages/customer-notifications-service/src/seats/unused-seats.ts:14:27)",
  "",
  "https://ci.example.com/northwind-industries-holdings/customer-notifications-service/pipelines/8841/jobs/301944/artifacts/raw/logs/unused-seats.integration.log?download=true",
);
