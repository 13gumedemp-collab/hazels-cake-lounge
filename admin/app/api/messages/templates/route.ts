import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { COOKIE, verifySession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabaseServer";
import { findCopyByName, saveAdminEmailTemplateCopy, templateEditorSource } from "@/lib/adminEmailTemplateCopies";
import { originalTemplateAsText, withoutAutomaticOnlySections, validateReusableTemplate } from "@/lib/reusableTemplateContent";

const namePattern = /^[a-zA-Z0-9_-]{1,120}$/;
const only = (data: unknown, status = 200) => NextResponse.json(data, {
  status, headers: { "Cache-Control": "private, no-store" },
});

async function hasSession() {
  return verifySession((await cookies()).get(COOKIE)?.value);
}

export async function GET(req: NextRequest) {
  if (!(await hasSession())) return only({ error: "Sign in to manage templates." }, 401);
  const name = req.nextUrl.searchParams.get("name") ?? "";
  if (!namePattern.test(name)) return only({ error: "Choose an email template." }, 400);
  try {
    const sb = supabaseAdmin();
    const original = await templateEditorSource(sb, name);
    if (!original) return only({ error: "This email template is no longer available." }, 404);
    const copy = await findCopyByName(sb, name);
    return only({ draft: copy ?? {
      template_name: name, subject: withoutAutomaticOnlySections(original.subject ?? ""), body: originalTemplateAsText(original.body ?? ""), revision: 0,
    } });
  } catch {
    return only({ error: "The template could not be loaded. Please try again." }, 503);
  }
}

export async function POST(req: NextRequest) {
  if (!(await hasSession())) return only({ error: "Sign in to manage templates." }, 401);
  if (req.headers.get("sec-fetch-site") === "cross-site" || !/^application\/json(?:\s*;|$)/i.test(req.headers.get("content-type") ?? "")) {
    return only({ error: "Please reopen the template editor and try again." }, 415);
  }
  const input = await req.json().catch(() => null);
  if (!input || typeof input.template_name !== "string" || !namePattern.test(input.template_name)
    || !Number.isSafeInteger(input.revision) || input.revision < 0 || input.revision >= 2147483647) {
    return only({ error: "Choose a template and reopen it before saving." }, 400);
  }
  const content = validateReusableTemplate(input.subject, input.body);
  if ("error" in content) return only({ error: content.error }, 400);

  try {
    const sb = supabaseAdmin();
    if (!await templateEditorSource(sb, input.template_name)) {
      return only({ error: "This email template is no longer available." }, 404);
    }
    const draft = await saveAdminEmailTemplateCopy(sb, {
      template_name: input.template_name, revision: input.revision, ...content,
    });
    if (!draft) return only({ error: "Someone saved a newer version. Keep your text and load the latest template before saving again." }, 409);
    return only({ draft });
  } catch {
    return only({ error: "The template could not be saved. Your changes are still here." }, 503);
  }
}
