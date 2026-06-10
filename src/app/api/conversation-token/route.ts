import { NextRequest } from "next/server";

export async function GET(req: NextRequest) {
  const agentId = req.nextUrl.searchParams.get("agent_id") ?? process.env.ELEVENLABS_AGENT_ID;
  if (!agentId) return Response.json({ error: "agent_id required" }, { status: 400 });

  const res = await fetch(
    `https://api.elevenlabs.io/v1/convai/conversation/get-signed-url?agent_id=${agentId}`,
    { headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY ?? "" } },
  );
  if (!res.ok) return Response.json({ error: "Failed to get signed URL" }, { status: 500 });

  const { signed_url } = await res.json();
  return Response.json({ signed_url });
}
