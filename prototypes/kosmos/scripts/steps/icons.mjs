// Steps for the Icons section. Called by catalog-screens.mjs with its helpers.
export default async function run({ step, visit, shoot, cell, T }) {
  await visit("icons");
  await step("icons: both columns list every icon with where it is used", async () => {
    const desktop = cell("icons", "desktop").getByRole("list", { name: "desktop icons" }).getByRole("listitem");
    const dashboard = cell("icons", "dashboard").getByRole("list", { name: "dashboard icons" }).getByRole("listitem");
    if ((await desktop.count()) !== 25) throw new Error(`desktop icons: ${await desktop.count()}`);
    if ((await dashboard.count()) !== 26) throw new Error(`dashboard icons: ${await dashboard.count()}`);
    await cell("icons", "desktop").getByText("Header, \"Move the header\"").waitFor(T);
  });
  await shoot("icons");
  for (const [filter, desktopCount, dashboardCount] of [
    ["Both apps", 4, 4],
    ["Differs", 5, 5],
    ["Custom", 7, 1],
  ]) {
    await step(`icons: filter ${filter}`, async () => {
      for (const [col, count] of [
        ["desktop", desktopCount],
        ["dashboard", dashboardCount],
      ]) {
        await cell("icons", col).getByRole("radio", { name: filter }).click();
        const items = cell("icons", col).getByRole("list", { name: `${col} icons` }).getByRole("listitem");
        if ((await items.count()) !== count) throw new Error(`${col} ${filter}: ${await items.count()}, wanted ${count}`);
      }
    });
    await shoot("icons", `-${filter.toLowerCase().replace(" ", "-")}`);
  }
  await step("icons: back to all", async () => {
    await cell("icons", "desktop").getByRole("radio", { name: "All" }).click();
    await cell("icons", "dashboard").getByRole("radio", { name: "All" }).click();
  });
}
