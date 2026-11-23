import { errorResponse, media } from "@/lib/admin/server";
export const runtime = "nodejs";
export const maxDuration = 60;
export async function GET(request: Request) {
  try {
    return await media(request);
  } catch (error) {
    return errorResponse(error);
  }
}
