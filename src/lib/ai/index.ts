export {
  DEFAULT_GEMINI_MODEL,
  checkAiRateLimit,
  extractJsonFromModelText,
  generateStructuredJson,
  getGeminiApiKey,
  getGeminiClient,
  type GenerateStructuredOptions,
} from "./client";
export { AiServiceError, normalizeAiError, type AiErrorCode } from "./errors";
export {
  ASSISTANT_SYSTEM_PROMPT,
  CLIENT_EMAIL_SYSTEM_PROMPT,
  DOCUMENT_ANALYSIS_SYSTEM_PROMPT,
  buildAssistantPrompt,
  buildClientEmailPrompt,
  buildDocumentAnalysisPrompt,
} from "./prompts";
export {
  AI_LIMITS,
  aiAnalysisSchema,
  aiAssistantReferenceSchema,
  aiAssistantResponseSchema,
  aiEmailDraftSchema,
  type AiAssistantResponse,
  type AiEmailDraft,
} from "./schemas";
export { maskPersonalData, type MaskPersonalDataResult } from "./privacy";
