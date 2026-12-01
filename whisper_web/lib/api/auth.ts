import { client, userHeader } from "./client";

export const isServedByDesktop = async (): Promise<boolean> => {
  try {
    const response = await client.api.auth.status.$get({
      header: userHeader(),
    });
    const status: number = response.status;
    return status !== 404;
  } catch {
    return false;
  }
};
