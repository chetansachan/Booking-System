import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

export const registerSchema = loginSchema
  .extend({
    displayName: z
      .string()
      .trim()
      .min(2, 'Tell us your name')
      .max(80, 'That name is too long'),
    confirmPassword: z.string().min(8, 'Confirm your password'),
  })
  .refine((values) => values.password === values.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  });

export type LoginValues = z.infer<typeof loginSchema>;
export type RegisterValues = z.infer<typeof registerSchema>;

export const resourceTypeSchema = z.enum(['DOCTOR', 'ROOM', 'STYLIST']);

export const availabilityRuleSchema = z
  .object({
    dayOfWeek: z.number().int().min(1).max(7),
    start: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:mm'),
    end: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:mm'),
  })
  .refine((rule) => rule.start < rule.end, {
    path: ['end'],
    message: 'End must be after start',
  });

export const createResourceSchema = z.object({
  name: z.string().trim().min(2, 'Name is required').max(120),
  type: resourceTypeSchema,
  timezone: z.string().trim().min(1, 'Timezone is required'),
  slotMinutes: z.coerce.number().int().min(5).max(240),
  maxBookingMinutes: z.coerce.number().int().min(5).max(480),
  dayOfWeek: z.coerce.number().int().min(1).max(7),
  start: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:mm'),
  end: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:mm'),
});

export type CreateResourceValues = z.infer<typeof createResourceSchema>;
