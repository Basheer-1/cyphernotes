import { pageResponse } from "@/lib/media/access";
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; page: string }> },
) {
  const { id, page } = await params;
  return pageResponse(id, page, true);
}
