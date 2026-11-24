import { z } from 'zod';

export const llmTextResponseSchema = z.string().min(1, 'LLM response cannot be empty').max(10000, 'LLM response exceeds maximum character length');

export const translationObjectSchema = z.object({
  translatedText: z.string().min(1, 'Translated text is required'),
  confidence: z.number().min(0).max(1).optional(),
  detectedSourceLang: z.string().optional()
});

export type ValidatedTranslation = z.infer<typeof translationObjectSchema>;
