import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { requireGroupMember } from "@/lib/group-auth";
import { getStore } from "@/lib/store";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ receiptId: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { receiptId } = await context.params;
  const store = getStore();
  const receipt = await store.getReceiptBasic(receiptId);

  if (!receipt) {
    return NextResponse.json({ error: "Receipt not found" }, { status: 404 });
  }

  const access = await requireGroupMember(receipt.group_id, auth.user.user_id);
  if (access.error) return access.error;

  const file = await store.readReceiptAsset(receiptId, receipt.storage_path);
  if (!file) {
    return NextResponse.json(
      { error: "Receipt file not found" },
      { status: 404 }
    );
  }

  return new NextResponse(new Uint8Array(file.bytes), {
    status: 200,
    headers: {
      "Content-Type": file.mimeType,
      "Cache-Control": "private, max-age=3600",
    },
  });
}
