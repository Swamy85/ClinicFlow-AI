import { z } from "zod";

import {
  DEFAULT_NOTIFICATION_LIMIT,
  MAX_NOTIFICATION_LIMIT,
} from "../constants/notification.js";

export const notificationListQuerySchema = z
  .object({
    limit: z
      .string()
      .regex(/^\d+$/, "Limit must be a positive integer.")
      .transform(Number)
      .pipe(z.number().int().min(1).max(MAX_NOTIFICATION_LIMIT))
      .optional(),
  })
  .strict()
  .transform(({ limit }) => ({
    limit: limit ?? DEFAULT_NOTIFICATION_LIMIT,
  }));

export const notificationIdSchema = z
  .string()
  .regex(/^[a-f\d]{24}$/i, "Invalid notification ID.");
