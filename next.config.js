/** @type {import('next').NextConfig} */
const nextConfig = {
  // Public release identifier only. Never forward the remaining deployment env.
  env: {
    NEXT_PUBLIC_JL_RELEASE_ID: /^dpl_[A-Za-z0-9]{8,80}$/.test(process.env.VERCEL_DEPLOYMENT_ID || "")
      ? process.env.VERCEL_DEPLOYMENT_ID
      : /^[a-f0-9]{40}$/i.test(process.env.VERCEL_GIT_COMMIT_SHA || "") ? process.env.VERCEL_GIT_COMMIT_SHA : "",
  },
  outputFileTracingIncludes: {
    "/api/revier/boundaries/regional": ["./data/geodata/regional-v1/*/*.json", "./data/geodata/outlines-v1/*/*.json"],
    "/api/revier/boundaries": [
          "./data/geodata/ag-jagdreviere-20190101.json.gz",
          "./data/geodata/k-jagdgebiete-20260217-v1/index.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-00.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-01.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-02.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-03.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-04.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-05.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-06.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-07.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-08.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-09.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-10.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-11.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-12.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-13.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-14.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-15.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-16.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-17.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-18.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-19.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-20.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-21.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-22.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-23.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-24.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-25.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-26.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-27.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-28.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-29.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-30.json"
    ],
    "/api/revier/boundaries/kaernten": [
          "./data/geodata/k-jagdgebiete-20260217-v1/index.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-00.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-01.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-02.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-03.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-04.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-05.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-06.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-07.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-08.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-09.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-10.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-11.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-12.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-13.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-14.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-15.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-16.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-17.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-18.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-19.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-20.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-21.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-22.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-23.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-24.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-25.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-26.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-27.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-28.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-29.json",
          "./data/geodata/k-jagdgebiete-20260217-v1/page-30.json"
    ],
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
      {
        protocol: "https",
        hostname: "plus.unsplash.com",
      },
      {
        protocol: "https",
        hostname: "source.unsplash.com",
      },
      {
        protocol: "https",
        hostname: "upload.wikimedia.org",
      },
    ],
  },

  async headers() {
    return [{
      source: "/:path*",
      headers: [
        // Controls who may embed Jagdlatein, not the video/PDF frames it loads.
        { key: "Content-Security-Policy", value: "frame-ancestors 'self';" },
        { key: "X-Frame-Options", value: "SAMEORIGIN" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "X-Content-Type-Options", value: "nosniff" },
      ],
    }, {
      // Keep the self-contained store privacy document available at its original URL.
      source: "/datenschutzerklaerung.html",
      headers: [
        { key: "Link", value: '<https://jagdlatein.de/datenschutz>; rel="canonical"' },
      ],
    }, {
      source: "/werbung/jagdlatein-15s-2026-11-01.mp4",
      has: [{ type: "query", key: "download", value: "1" }],
      headers: [
        { key: "Content-Disposition", value: 'attachment; filename="Jagdlatein-15s.mp4"' },
      ],
    }, {
      source: "/werbung/jagdlatein-15s-2026-11-01.zip",
      headers: [
        { key: "Content-Disposition", value: 'attachment; filename="Jagdlatein-15s-Werbepaket.zip"' },
      ],
    }, {
      source: "/werbung/jagdlatein-reel-30s-2026-11-01.mp4",
      has: [{ type: "query", key: "download", value: "1" }],
      headers: [
        { key: "Content-Disposition", value: 'attachment; filename="Jagdlatein-Reel-30s.mp4"' },
      ],
    }, {
      source: "/werbung/jagdlatein-reel-30s-2026-11-01.zip",
      headers: [
        { key: "Content-Disposition", value: 'attachment; filename="Jagdlatein-Reel-30s-Paket.zip"' },
      ],
    }, {
      source: "/werbung/jagdlatein-story-2026-11-07-30s.mp4",
      has: [{ type: "query", key: "download", value: "1" }],
      headers: [
        { key: "Content-Disposition", value: 'attachment; filename="Jagdlatein-Story-30s.mp4"' },
      ],
    }, {
      source: "/werbung/jagdlatein-story-2026-11-07-15s.mp4",
      has: [{ type: "query", key: "download", value: "1" }],
      headers: [
        { key: "Content-Disposition", value: 'attachment; filename="Jagdlatein-Story-15s.mp4"' },
      ],
    }, {
      source: "/werbung/jagdlatein-story-2026-11-07.zip",
      headers: [
        { key: "Content-Disposition", value: 'attachment; filename="Jagdlatein-Story-Paket.zip"' },
      ],
    }, {
      source: "/werbung/jagdlatein-wildkunde-quiz-2026-11-12.mp4",
      has: [{ type: "query", key: "download", value: "1" }],
      headers: [
        { key: "Content-Disposition", value: 'attachment; filename="Jagdlatein-Wildkunde-Quiz.mp4"' },
      ],
    }, {
      source: "/werbung/jagdlatein-wildkunde-4antworten-2026-11-12.mp4",
      has: [{ type: "query", key: "download", value: "1" }],
      headers: [
        { key: "Content-Disposition", value: 'attachment; filename="Jagdlatein-Wildkunde-4-Antworten.mp4"' },
      ],
    }, {
      source: "/werbung/jagdlatein-dein-moment-2026-11-15.mp4",
      has: [{ type: "query", key: "download", value: "1" }],
      headers: [
        { key: "Content-Disposition", value: 'attachment; filename="jagdlatein-werbevideo.mp4"' },
      ],
    }, {
      source: "/werbung/jagdlatein-dein-moment-2026-11-15.zip",
      headers: [
        { key: "Content-Disposition", value: 'attachment; filename="Jagdlatein-Dein-Moment.zip"' },
      ],
    }];
  },

  async redirects() {
    return [
      {
        source: "/quiz",
        destination: "/quiz-app",
        permanent: true,
      },
      {
        source: "/quiz/run",
        destination: "/quiz-app/run",
        permanent: true,
      },
      {
        source: "/quiz/leaderboard",
        destination: "/quiz-app/leaderboard",
        permanent: true,
      },
      {
        source: "/quiz/stats",
        destination: "/quiz-app/stats",
        permanent: true,
      },
      {
        source: "/quiz/username",
        destination: "/quiz-app/username",
        permanent: true,
      },
    ];
  },
};

module.exports = nextConfig;
