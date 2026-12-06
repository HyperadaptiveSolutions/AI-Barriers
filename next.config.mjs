/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  devIndicators: false,
  poweredByHeader: false,
  // pdfkit reads its font metrics from its own folder at runtime, so it must not be bundled (the map PDF, Dec 6).
  serverExternalPackages: ["pdfkit"],
  outputFileTracingIncludes: { "/api/map/pdf": ["./node_modules/pdfkit/js/data/**", "./src/server/map/assets/**"] }
};

export default nextConfig;
