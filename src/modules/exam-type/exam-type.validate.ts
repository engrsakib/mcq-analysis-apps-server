import z from "zod";

const create = z.object({
  body: z
    .object({
      name: z.string().trim().min(1).max(120),
      sort_order: z.coerce.number().int().min(0).optional(),
    })
    .strict(),
});

const update = z.object({
  body: z
    .object({
      name: z.string().trim().min(1).max(120).optional(),
      sort_order: z.coerce.number().int().min(0).optional(),
      is_active: z.boolean().optional(),
    })
    .strict()
    .refine((body) => Object.keys(body).length > 0, {
      message: "At least one field is required",
    }),
});

export const examTypeValidations = { create, update };
