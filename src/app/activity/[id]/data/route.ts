import details from "@/generated/activity-detail-data.json";

export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return Object.keys(details).map((id) => ({ id }));
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!Object.hasOwn(details, id)) return new Response(null, { status: 404 });
  return Response.json(details[id as keyof typeof details], {
    headers: { "X-Robots-Tag": "noindex" },
  });
}
