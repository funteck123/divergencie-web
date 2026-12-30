/**
 * @deprecated 31 Dec 2026 (owner). NOT the sign-in page. The portal's sign-in page is /login (app/login/page.js).
 * This address only forwards there and nothing links to it. Do not link to or build on it. Kept, not deleted.
 * The old form is still in ui2/features/auth/LoginForm.tsx.
 */
import { redirect } from "next/navigation";

export default function LoginPage() {
  redirect("/login");
}
