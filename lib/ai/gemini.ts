import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { embed } from "ai";

const google = createGoogleGenerativeAI({ apiKey: process.env.GEMINI_API_KEY });

function modelId(name: string) {
  const id = process.env[name];
  if (!id) throw new Error(`${name} is not set`);
  return id;
}

export const chatModel = () => google(modelId("GEMINI_CHAT_MODEL"));
export const extractModel = () => google(modelId("GEMINI_EXTRACT_MODEL"));

// Gemini only normalizes the full 3072-dim output, so truncated vectors need it done here.
export async function embedText768(text: string) {
  const { embedding } = await embed({
    model: google.embedding(modelId("GEMINI_EMBEDDING_MODEL")),
    value: text,
    providerOptions: { google: { outputDimensionality: 768 } },
  });
  const norm = Math.hypot(...embedding);
  return embedding.map((v) => v / norm);
}
