// The classes the header's states share.

// The Lit `.header` capsule and its `::before` glass layer. The layer is `content-box` at 100% with a
// 1px border, as the Lit CSS drew it.
export const CAPSULE =
    'relative box-border inline-flex h-11.25 w-max items-center justify-between rounded-capsule bg-transparent pt-0.5 pr-2.5 pb-0.5 pl-3.25 [-webkit-app-region:no-drag] ' +
    "before:absolute before:inset-0 before:-z-1 before:size-full before:rounded-capsule before:border before:border-white-a40 before:bg-gray-11-a66 before:shadow-header before:content-['']";

// The round 24px buttons beside the capsule (drag handle, sign-in refresh), with their glass `::before`;
// each sets its own cursor
export const ROUND_BUTTON =
    'relative flex size-6 items-center justify-center overflow-hidden rounded-circle border-none bg-transparent p-0 transition-[background] duration-(--transition-duration-fast) ease-css ' +
    "before:absolute before:inset-0 before:-z-1 before:rounded-circle before:bg-gray-11-a66 before:transition-[background] before:duration-(--transition-duration-fast) before:ease-css before:content-[''] hover:before:bg-gray-11-a75";
