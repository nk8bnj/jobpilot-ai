import { z } from 'zod';

export const utcOffset = z.number().min(-12).max(14);
