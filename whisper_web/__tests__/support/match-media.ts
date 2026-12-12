const desktopWidth = (query: string): MediaQueryList => ({
  matches: false,
  media: query,
  onchange: null,
  addEventListener: () => {},
  removeEventListener: () => {},
  // oxlint-disable-next-line typescript/no-deprecated -- MediaQueryList still declares it, so a stub has to fill it
  addListener: () => {},
  // oxlint-disable-next-line typescript/no-deprecated -- MediaQueryList still declares it, so a stub has to fill it
  removeListener: () => {},
  dispatchEvent: () => false,
});

export const installMatchMedia = () => {
  window.matchMedia = desktopWidth;
};
