import { z } from "zod";

export const SessionIdSchema = z.string().brand<"SessionId">();

export type SessionId = z.infer<typeof SessionIdSchema>;
