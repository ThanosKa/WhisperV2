import { buyCreditsUrl, pricingUrl } from "@/shared/plan";

const opened = (url: string): Promise<void> =>
  window.api.app.openExternal(url).then(
    () => undefined,
    () => undefined,
  );

export const openBuyCreditsPage = (): Promise<void> =>
  opened(buyCreditsUrl({ apiBaseUrl: window.api.env.API_BASE_URL }));

export const openPricingPage = (): Promise<void> =>
  opened(pricingUrl({ apiBaseUrl: window.api.env.API_BASE_URL }));

export const openBuyCredits = (): void => void openBuyCreditsPage();

export const openPricing = (): void => void openPricingPage();
