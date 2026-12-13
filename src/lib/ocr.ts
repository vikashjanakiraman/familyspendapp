export interface OcrLineItem {
  item_name: string;
  quantity: number;
  unit: string;
  unit_price: number;
  total_price: number;
  suggested_category?: string;
}

export interface OcrExtractionResult {
  merchant: string;
  bill_date: string | null;
  total_amount: number | null;
  payment_mode: string | null;
  items: OcrLineItem[];
  raw_json: Record<string, unknown>;
}

export interface OcrProvider {
  readonly name: string;
  extractReceipt(fileBuffer: Buffer, mimeType: string): Promise<OcrExtractionResult>;
}

/**
 * Placeholder provider for the initial manual-entry release.
 * Replace or extend with an AI vision/OCR implementation (e.g. Gemini Vision)
 * without altering the receipt or expense_items database contract.
 */
export class ManualOcrProvider implements OcrProvider {
  readonly name = "manual-placeholder";

  async extractReceipt(
    _fileBuffer: Buffer,
    mimeType: string
  ): Promise<OcrExtractionResult> {
    return {
      merchant: "",
      bill_date: null,
      total_amount: null,
      payment_mode: null,
      items: [],
      raw_json: {
        provider: this.name,
        mimeType,
        status: "manual_entry_required",
      },
    };
  }
}

export function getOcrProvider(): OcrProvider {
  return new ManualOcrProvider();
}
