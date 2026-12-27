interface Env {
  DB: D1Database;
  AI?: Ai;
  ASSETS: Fetcher;
  GLOBAL_DAILY_AI: string;
  /** Optional: when set, Claude does the reading and writing. */
  ANTHROPIC_API_KEY?: string;
  /** Optional: any OpenAI-style service instead, such as Groq, OpenRouter or Ollama. */
  AI_BASE_URL?: string;
  AI_API_KEY?: string;
  AI_MODEL?: string;
  /** Free key from himalayas.app. Without it, their public limit is shared with other sites on Cloudflare. */
  HIMALAYAS_KEY?: string;
  /** Local testing only. */
  FEED_PROXY?: string;
}
