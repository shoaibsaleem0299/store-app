/** Address used in links sent to customers. Never taken from the request, which the sender controls. */
export function getSiteUrl(): string {
  const fallback = process.env.NODE_ENV === "production" ? "https://buver.vercel.app" : "http://localhost:3000";
  return (process.env.SITE_URL || fallback).replace(/\/+$/, "");
}
