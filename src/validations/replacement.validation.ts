import { z } from "zod";

export const updateReplacementSchema = z.object({
  status: z.enum(["Completed"], "Status hanya boleh Completed"),
});

export type UpdateReplacementInput = z.infer<
  typeof updateReplacementSchema
>;
