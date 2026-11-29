// Types for `import img from "*.jpg"` and other static image imports.
// next-env.d.ts also references them, but it is gitignored and only generated
// by `next build` / `next dev`, so `eslint .` running first in a clean checkout
// would otherwise see every image import as an error type.
/// <reference types="next/image-types/global" />
