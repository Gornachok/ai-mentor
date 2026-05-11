import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import OpenAI from "openai";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const SYSTEM_PROMPT_PATH =
  process.env.SYSTEM_PROMPT_PATH || path.join(__dirname, "system-prompt.txt");

let systemPrompt;
try {
  systemPrompt = fs.readFileSync(SYSTEM_PROMPT_PATH, "utf8").trim();
} catch (e) {
  console.error("Cannot read system prompt file:", SYSTEM_PROMPT_PATH, e.message);
  process.exit(1);
}

if (!systemPrompt) {
  console.error("System prompt file is empty:", SYSTEM_PROMPT_PATH);
  process.exit(1);
}

const baseURL = process.env.OPENAI_BASE_URL;
const apiKey = process.env.OPENAI_API_KEY ?? "sk-local";
const model = process.env.OPENAI_MODEL;

if (!baseURL || !model) {
  console.error("Set OPENAI_BASE_URL and OPENAI_MODEL in .env");
  process.exit(1);
}

const openai = new OpenAI({ baseURL, apiKey });

const app = express();
app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

function validateMessages(messages) {
  if (!Array.isArray(messages)) return "messages must be an array";
  for (const m of messages) {
    if (!m || typeof m !== "object") return "invalid message";
    if (m.role !== "user" && m.role !== "assistant")
      return "message role must be user or assistant";
    if (typeof m.content !== "string" || !m.content.trim())
      return "message content must be a non-empty string";
  }
  return null;
}

app.post("/api/chat", async (req, res) => {
  const err = validateMessages(req.body?.messages);
  if (err) {
    return res.status(400).json({ error: err });
  }

  const messages = [
    { role: "system", content: systemPrompt },
    ...req.body.messages,
  ];

  try {
    const completion = await openai.chat.completions.create({
      model,
      messages,
    });
    const reply = completion.choices[0]?.message?.content ?? "";
    if (!reply) {
      return res.status(502).json({ error: "empty response from model" });
    }
    return res.json({ reply });
  } catch (e) {
    const msg = e?.message || "LLM request failed";
    return res.status(502).json({ error: msg });
  }
});

app.listen(PORT, () => {
  console.log(`http://localhost:${PORT}`);
});
