export const runtime = "edge";

export async function GET() {
  const providers = {
    openai: Boolean(process.env.OPENAI_API_KEY),
    qwen: Boolean(process.env.DASHSCOPE_API_KEY),
  };
  return Response.json({
    connected: providers.openai || providers.qwen,
    providers,
  });
}
