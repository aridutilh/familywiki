import type { NextConfig } from 'next'

const config: NextConfig = {
  poweredByHeader: false,
  // Articles are read from disk at request time, so they must ship with the server bundle.
  outputFileTracingIncludes: { '/**': ['./family/**/*', './world/**/*'] },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive, nosnippet, noimageindex' },
          { key: 'Referrer-Policy', value: 'same-origin' },
          { key: 'X-Frame-Options', value: process.env.NODE_ENV === 'development' ? 'SAMEORIGIN' : 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
          { key: 'Permissions-Policy', value: 'interest-cohort=(), browsing-topics=()' },
        ],
      },
    ]
  },
}

export default config
