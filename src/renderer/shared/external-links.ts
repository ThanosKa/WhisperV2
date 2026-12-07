import { buyCreditsUrl, pricingUrl } from "@/shared/plan";

const open = (url: string) =>
  void window.api.app.openExternal(url).catch(() => undefined);

export const openBuyCredits = () =>
  open(buyCreditsUrl({ apiBaseUrl: window.api.env.API_BASE_URL }));

export const openPricing = () =>
  open(pricingUrl({ apiBaseUrl: window.api.env.API_BASE_URL }));
