import { client } from "./client";

export const getUserProfile = async () => {
  const response = await client.api.user.profile.$get();
  if (!response.ok) throw new Error("Failed to fetch user profile");
  return response.json();
};
