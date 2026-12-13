import fs from "node:fs";
import path from "node:path";
import { getUploadDir } from "./db";

const ALLOWED_MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "image/heic": ".heic",
  "image/heif": ".heif",
  "application/pdf": ".pdf",
};

const EXT_TO_MIME: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".heic": "image/heic",
  ".heif": "image/heif",
  ".pdf": "application/pdf",
};

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

export async function saveReceiptFile(
  receiptId: string,
  file: File
): Promise<{ imageUrl: string; storedFilename: string }> {
  if (file.size === 0) {
    throw new Error("Uploaded receipt file is empty");
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error("Receipt file must be 10 MB or smaller");
  }

  const mime = file.type.toLowerCase();
  const extFromName = path.extname(file.name || "").toLowerCase();
  const ext =
    ALLOWED_MIME_TO_EXT[mime] ||
    (EXT_TO_MIME[extFromName] ? extFromName : null);

  if (!ext) {
    throw new Error(
      "Unsupported file type. Upload a JPG, PNG, WEBP, GIF, or PDF receipt."
    );
  }

  const dir = getUploadDir();
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const storedFilename = `${receiptId}${ext}`;
  const fullPath = path.join(dir, storedFilename);
  const buffer = Buffer.from(await file.arrayBuffer());
  fs.writeFileSync(fullPath, buffer);

  return {
    imageUrl: `/api/receipts/${receiptId}/image`,
    storedFilename,
  };
}

export function findReceiptFileOnDisk(receiptId: string): {
  filePath: string;
  mimeType: string;
} | null {
  const dir = getUploadDir();
  if (!fs.existsSync(dir)) return null;

  for (const [ext, mime] of Object.entries(EXT_TO_MIME)) {
    const candidate = path.join(dir, `${receiptId}${ext}`);
    if (fs.existsSync(candidate)) {
      return { filePath: candidate, mimeType: mime };
    }
  }
  return null;
}

export function removeReceiptFileOnDisk(receiptId: string): void {
  const found = findReceiptFileOnDisk(receiptId);
  if (found && fs.existsSync(found.filePath)) {
    fs.unlinkSync(found.filePath);
  }
}
