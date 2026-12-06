import z from "zod";
import { envConfig } from "@/config/index";

const maxCap = envConfig.studyRoom.max_capacity;

const maxParticipantsField = z
  .number()
  .int()
  .min(1)
  .max(maxCap, `Maximum participants cannot exceed ${maxCap}`);

const create = z.object({
  body: z
    .object({
      title: z.string().min(1).max(200),
      description: z.string().max(5000).optional(),
      topic: z.string().max(300).optional(),
      guidelines: z.string().max(5000).optional(),
      maxParticipants: maxParticipantsField.optional(),
      scheduledStartAt: z.string().datetime().optional(),
      scheduledEndAt: z.string().datetime().optional(),
      scheduleType: z.enum(["date_range_24h", "daily_time"]).optional(),
      scheduleStartDate: z.string().date().optional(),
      scheduleEndDate: z.string().date().optional(),
      dailyStartTime: z
        .string()
        .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
        .optional(),
      dailyEndTime: z
        .string()
        .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
        .optional(),
      openImmediately: z.boolean().optional(),
      status: z.enum(["scheduled", "active"]).optional(),
    })
    .strict(),
});

const createBulk = z.object({
  body: z
    .object({
      rooms: z.array(create.shape.body).min(1).max(15),
    })
    .strict(),
});

const update = z.object({
  body: z
    .object({
      title: z.string().min(1).max(200).optional(),
      description: z.string().max(5000).optional(),
      topic: z.string().max(300).optional(),
      guidelines: z.string().max(5000).optional(),
      maxParticipants: maxParticipantsField.optional(),
      scheduledStartAt: z.string().datetime().optional(),
      scheduledEndAt: z.string().datetime().optional(),
      scheduleType: z.enum(["date_range_24h", "daily_time"]).optional(),
      scheduleStartDate: z.string().date().optional(),
      scheduleEndDate: z.string().date().optional(),
      dailyStartTime: z
        .string()
        .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
        .optional(),
      dailyEndTime: z
        .string()
        .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
        .optional(),
    })
    .strict(),
});

const removeParticipant = z.object({
  body: z
    .object({
      userId: z.string().min(1),
    })
    .strict(),
});

const message = z.object({
  body: z
    .object({
      body: z.string().min(1).max(2000),
    })
    .strict(),
});

export const studyRoomValidations = {
  create,
  createBulk,
  update,
  removeParticipant,
  message,
};
