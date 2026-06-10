import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";

const openai = new OpenAI({ apiKey: process.env.DEEPSEEK_API_KEY, baseURL: "https://api.deepseek.com" });

export async function POST(req: NextRequest) {
  const { transcript } = await req.json().catch(() => ({})) as { transcript?: string };
  if (!transcript?.trim()) return NextResponse.json({ title: "Entry" });

  try {
    const completion = await openai.chat.completions.create({
      model: "deepseek-chat",
      messages: [
        { role: "system", content: "Generate a title of up to 25 characters that summarizes the main theme of this journal entry. Just the title, no quotes, no punctuation at the end." },
        { role: "user", content: transcript.slice(0, 600) },
      ],
      max_tokens: 20,
      temperature: 0.3,
    });
    const title = (completion.choices[0].message.content?.trim() ?? "Entry").slice(0, 25);
    return NextResponse.json({ title });
  } catch {
    return NextResponse.json({ title: "Entry" });
  }
}
