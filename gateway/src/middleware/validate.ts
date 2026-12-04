import type { NextFunction, Request, Response } from "express";
import { z, type ZodSchema } from "zod";

export const registerSchema = z.object({
  email: z.string().email().max(255),
  full_name: z.string().min(2).max(255),
  password: z.string().min(8).max(128),
  country: z.string().min(2).max(8).optional(),
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const assistantCommandSchema = z.object({
  command: z.string().min(2).max(2000),
  idempotency_key: z.string().max(128).optional().nullable(),
  model: z.string().max(120).optional().nullable(),
});

export const taskCreateSchema = z.object({
  title: z.string().min(1).max(255),
  description: z.string().max(4000).optional(),
  category: z.string().max(64).optional(),
  priority: z.enum(["low", "medium", "high", "urgent"]).optional(),
  due_at: z.string().optional().nullable(),
});

export const memoryCreateSchema = z.object({
  title: z.string().min(1).max(255),
  content: z.string().min(1).max(4000),
  memory_type: z
    .enum(["conversational", "preference", "long_term", "task_history", "decision"])
    .optional(),
  tags: z.array(z.string()).optional(),
});

export const memorySearchSchema = z.object({
  query: z.string().min(1).max(500),
  limit: z.number().int().min(1).max(20).optional(),
  memory_type: z.string().optional().nullable(),
});

export function validateBody<T>(schema: ZodSchema<T>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        detail: "Request validation failed.",
        errors: parsed.error.issues.map((i) => ({
          path: i.path.join("."),
          message: i.message,
        })),
      });
      return;
    }
    req.body = parsed.data;
    next();
  };
}

