import { z } from "zod";

const uuid = z.uuid();
const language = z.string().trim().max(20);
export const authSchema = z.object({ email: z.email().max(254), password: z.string().min(8).max(128) });

export const profileSchema = z.object({
  name: z.string().trim().min(2).max(60),
  username: z.string().trim().toLowerCase().regex(/^[a-z0-9_]{3,24}$/, "Use 3–24 lowercase letters, numbers or underscores."),
  bio: z.string().trim().max(400),
  university: uuid.nullable(),
  mode: z.enum(["explorer", "guide", "both"]),
  interests: z.array(z.string().max(32)).max(12),
  expertise: z.array(z.string().max(32)).max(12),
  language,
});

export const questionSchema = z.object({
  title: z.string().trim().min(12).max(150),
  body: z.string().trim().min(30).max(5000),
  topic: z.string().min(1).max(32),
  university: uuid.nullable(),
  extra: z.array(z.string().max(32)).max(4),
  language,
});

export const sourceSchema = z.url({ protocol: /^https?$/ }).max(2048).refine((value) => {
  const url = URL.parse(value);
  return url && !url.username && !url.password;
}, "Use an HTTP or HTTPS link without credentials.");

export const answerSchema = z.object({
  body: z.string().trim().min(20).max(7000),
  kind: z.enum(["personal_experience", "general_information", "policy_claim"]),
  sources: z.array(sourceSchema).max(5),
});
