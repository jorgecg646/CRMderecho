import { z } from "zod";

export const loginSchema = z.object({
  email: z
    .string({ error: "Introduce tu correo electrónico." })
    .trim()
    .min(1, "Introduce tu correo electrónico.")
    .email("Introduce un correo electrónico válido."),
  password: z
    .string({ error: "Introduce tu contraseña." })
    .min(1, "Introduce tu contraseña."),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const sessionUserSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  name: z.string(),
  role: z.string(),
});

export type SessionUser = z.infer<typeof sessionUserSchema>;
