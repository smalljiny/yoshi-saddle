---
version: 3
name: stack-nextjs
description: Next.js 16+ and Turbopack patterns — build and dev commands, file-system caching, bundle analysis, Turbopack vs webpack, the proxy file, and changes that break code from Next.js 15. Use when developing, debugging, upgrading, or optimizing Next.js 16+ applications.
origin: ECC
capabilities: [language-patterns, typescript, nextjs]
---

# Next.js and Turbopack

Turbopack is the default bundler for both `next dev` and `next build` since Next.js 16. Before you give version-specific advice, read the `next` version in `package.json`.

## Commands

```bash
npx next dev                  # dev server with Turbopack
npx next build                # production build with Turbopack
npx next start                # serve the production build
npx next build --webpack      # build with webpack instead; `next dev --webpack` also works
npx next analyze --output     # bundle report in .next/diagnostics/analyze (16.4+; `next experimental-analyze` in 16.1-16.3)
```

- `next analyze` without `--output` starts a local server with the report. It does not produce a production build.
- `next build` no longer runs a linter, and `next lint` is gone. Run ESLint or Biome as its own step in CI.
- `next dev` writes to `.next/dev` and `next build` to `.next`, so both can run at the same time.

## Turbopack or webpack

Use Turbopack. Pass `--webpack` only when a Turbopack bug blocks you, or when the app needs a webpack plugin or a custom `webpack` function that has no Turbopack equivalent.

- `next build` stops with an error when the config has a `webpack` function and no `turbopack` key, also when a plugin added the function. Move the setting to the `turbopack` key, or pass `--webpack`. With both keys present, Turbopack ignores the `webpack` function without an error.
- `turbopack` is a top-level key of `next.config.ts`, no longer `experimental.turbopack`.

```typescript
// next.config.ts
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    resolveAlias: { "old-package": "new-package" },
  },
};

export default nextConfig;
```

## File-System Cache

| Command | Cache folder | On by default since |
|---|---|---|
| `next dev` | `.next/dev/cache/turbopack` | 16.1 |
| `next build` | `.next/cache/turbopack` | 16.3 |

- In CI and Docker, restore `.next/cache` before the build. Without it every build starts cold.
- When dev is slow, check that no script deletes `.next` on each start.

## Proxy (formerly Middleware)

`middleware.ts` is deprecated. Name the file `proxy.ts`, put it next to `app` or `pages` (in the project root or in `src`), and export a function named `proxy`.

```typescript
// proxy.ts
import { NextResponse, type NextRequest } from "next/server";

export function proxy(request: NextRequest) {
  if (!request.cookies.has("session")) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*"],
};
```

- This checks only that a cookie exists. Verify the session and the user's permission again in every page, route handler, and Server Function that reads or changes data.
- Without a `matcher`, the proxy runs on every request, including static files.
- The proxy runs on the Node.js runtime. A `runtime` setting in the file is an error. The Edge runtime works only in `middleware.ts`, and both are deprecated: move the code to `proxy.ts`.
- Keep slow data fetching out of it: every matched request waits for it.
- `npx @next/codemod@canary middleware-to-proxy .` renames an existing file and function.

## Changes from Next.js 15

| Next.js 15 | Next.js 16 |
|---|---|
| `params.id`, `cookies().get()`, `headers().get()` | These are promises: `(await params).id`, `(await cookies()).get()` |
| `revalidateTag("posts")` | `revalidateTag("posts", "max")`; in a Server Action that must show the new data at once, `updateTag("posts")` |
| Parallel route slot without a default file | Add `default.tsx` to each `@slot` folder, and next to the layout for the implicit `children` slot. The build fails when a URL matches one slot but not another |
| `experimental.ppr`, `experimental.dynamicIO` | `cacheComponents: true` |
| `images.domains` (deprecated, still works) | `images.remotePatterns` |
| `serverRuntimeConfig`, `publicRuntimeConfig` | Environment variables |

```tsx
// app/posts/[id]/page.tsx
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <h1>Post {id}</h1>;
}
```

With `cacheComponents: true`, this page fails the build because it reads `params` outside `<Suspense>`. Read `params`, `cookies()`, and uncached data in a component inside `<Suspense>`.

## Best Practices

- Fetch data in Server Components, and put `"use client"` only on the components that need state, effects, or browser APIs.
- Run `npx next analyze` (16.1-16.3: `npx next experimental-analyze`) before you optimize bundle size, and start with the largest client module.

## Sources

| Kind | Name | Version | Checked | Source |
|---|---|---|---|---|
| npm | next | 16.5.3 | 2026-12-30 | https://nextjs.org/docs/app/guides/upgrading/version-16 |
| doc | Turbopack | - | 2026-12-30 | https://nextjs.org/docs/app/api-reference/turbopack |
| doc | Proxy | - | 2026-12-30 | https://nextjs.org/docs/app/api-reference/file-conventions/proxy |

Not verified: the file-system cache on a CI provider; the codemod on a real project.
