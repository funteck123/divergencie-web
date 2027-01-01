import path from "path";

const V2_PAGES = ["ambassador", "documentation", "interview", "management", "parent", "question-solver", "recordings", "report", "resources", "staff", "study-resources", "study-resources-dev", "syllabus", "system", "teacher", "trial"];

/** @type {import('next').NextConfig} */
const nextConfig = {
  /* config options here */
  // v7 lives nested inside the divergencie repo, which has its own
  // package-lock.json at the root — without this, Turbopack infers the
  // wrong workspace root from the outer lockfile and resolves node_modules
  // incorrectly. Leave outputFileTracingRoot to Vercel's own monorepo
  // detection (setting it explicitly to this directory breaks Vercel's
  // deploy-packaging step: "ENOENT .next/package.json") — the mismatch
  // warning this produces locally is harmless, build output is unaffected.
  turbopack: {
    root: path.resolve(import.meta.dirname),
  },
  // Lets the dev server accept requests (including the HMR websocket) from
  // tunnels used for testing on other devices — otherwise Next.js blocks
  // cross-origin dev resources by default and pages served through that
  // origin can misbehave (client JS never hydrates — SSR HTML still shows,
  // but anything gated behind a client-only mount, like Nav, stays hidden).
  // *.trycloudflare.com covers `cloudflared tunnel --url` quick tunnels,
  // whose subdomain is random and changes every time the tunnel restarts.
  allowedDevOrigins: ["helping-ibex-nominally.ngrok-free.app", "*.trycloudflare.com"],
  // Marketing pages (ported from v6) hotlink a couple of unsplash images.
  // flagcdn.com serves the pricing page's country flag icons; Google's
  // Drive icon CDN serves per-file-type icons for db.googleDrive.js's
  // Resources listing (the `iconLink` field on a Drive file).
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "flagcdn.com" },
      { protocol: "https", hostname: "drive-thirdparty.googleusercontent.com" },
    ],
  },
  // canvas (used for PDF/schedule-image generation) is a native addon —
  // keep it external to the server bundle rather than letting webpack try
  // to bundle its .node binary.
  serverExternalPackages: ["canvas"],
  // 1 Jan 2027 (owner): no version number in a public address. The pages still live in app/v2; each is served at its plain name, and the
  // old addresses send people on. Students have the one page, /student. Register is /apply: /register is the classic form.
  async redirects() {
    return [
      { source: "/v2/student", destination: "/student", permanent: false },
      { source: "/dashboard/student", destination: "/student", permanent: false },
      { source: "/v2", destination: "/home", permanent: false },
      { source: "/v2/register", destination: "/apply", permanent: false },
      { source: "/v2/login", destination: "/login", permanent: false },
      ...V2_PAGES.map((p) => ({ source: `/v2/${p}/:path*`, destination: `/${p}/:path*`, permanent: false })),
    ];
  },
  // TKT-0355: short public addresses for the legal pages (Google's consent screen and sign-up forms ask for a plain link). They
  // serve the page itself, with no redirect; the footer keeps linking the long names, which keep working.
  async rewrites() {
    return {
      // 24 Nov 2026: schedule.divergencie.co.uk shows the public time picker at its front address.
      beforeFiles: [{ source: "/", has: [{ type: "host", value: "schedule.divergencie.co.uk" }], destination: "/slots" }],
      afterFiles: [
        { source: "/home", destination: "/v2" },
        { source: "/apply", destination: "/v2/register" },
        // "resources" has a public page of its own at the bare address, so only the pages under it are served from app/v2
        { source: "/resources/:feature", destination: "/v2/resources/:feature" },
        ...V2_PAGES.filter((p) => p !== "resources").map((p) => ({ source: `/${p}/:path*`, destination: `/v2/${p}/:path*` })),
        { source: "/privacy", destination: "/privacy-policy" },
        { source: "/tos", destination: "/terms-of-service" },
      ],
      fallback: [],
    };
  },
};

export default nextConfig;
