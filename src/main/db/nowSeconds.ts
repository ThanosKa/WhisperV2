/** The time now in whole Unix seconds, the unit of every timestamp column in the database. */
export const nowSeconds = (): number => Math.floor(Date.now() / 1000);
