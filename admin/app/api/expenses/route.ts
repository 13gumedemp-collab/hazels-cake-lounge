import { NextRequest } from "next/server";
import { parseExpense } from "@/lib/costing";
import { RECEIPTS, only, sastToday, setPackPrice, toExpense } from "@/lib/expenseStore";
import { hasAdminSession } from "@/lib/invoiceStore";
import { supabaseAdmin } from "@/lib/supabaseServer";

const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };

// Adds an expense, with a photo of the slip if one was taken. Buying an ingredient
// also keeps its pack price up to date.
export async function POST(req: NextRequest) {
  if (!(await hasAdminSession())) return only({ error: "Please sign in again." }, 401);
  const form = await req.formData().catch(() => null);
  if (!form) return only({ error: "The expense could not be read. Please try again." }, 400);
  const parsed = parseExpense(form, sastToday());
  if ("error" in parsed) return only(parsed, 400);
  const sb = supabaseAdmin();
  let receipt_path: string | null = null;
  const file = form.get("receipt");
  if (file && typeof file === "object" && "arrayBuffer" in file && (file as File).size > 0) {
    const slip = file as File, ext = TYPES[slip.type];
    if (!ext) return only({ error: "The slip must be a photo or a PDF." }, 400);
    if (slip.size > 5 * 1024 * 1024) return only({ error: "The slip photo is too big. Please try a smaller photo." }, 400);
    receipt_path = `${crypto.randomUUID()}.${ext}`;
    const { error } = await sb.storage.from(RECEIPTS).upload(receipt_path, await slip.arrayBuffer(), { contentType: slip.type, upsert: false });
    if (error) { console.error("receipt upload:", error.message); return only({ error: "The slip photo could not be saved. Please try again." }, 503); }
  }
  const { data, error } = await sb.from("expenses").insert({ ...parsed.value, receipt_path }).select("*").single();
  if (error || !data) {
    if (receipt_path) await sb.storage.from(RECEIPTS).remove([receipt_path]);
    console.error("expense insert:", error?.message);
    return only({ error: "The expense was not saved. Please try again." }, 503);
  }
  if (parsed.value.ingredient_id && parsed.value.packs) await setPackPrice(sb, parsed.value.ingredient_id, Math.round(parsed.value.amount_cents / parsed.value.packs), parsed.value.spent_on);
  return only({ expense: toExpense(data) }, 201);
}
