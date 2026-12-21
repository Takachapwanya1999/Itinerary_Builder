/** @type {import("next").NextConfig} */
const nextConfig = {
  serverExternalPackages: ["pdfkit"],
  devIndicators: false,
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
    ],
  },
};

export default nextConfig;
