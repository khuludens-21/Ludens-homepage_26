import {
  errorResponse,
  mutate,
  publicWorkspace,
  requireAdmin,
  storeFor,
} from "@/lib/admin/server";
export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    const context = await requireAdmin();
    return Response.json(publicWorkspace(await storeFor(context).read()), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
export async function POST(request: Request) {
  try {
    return Response.json(await mutate(request), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
