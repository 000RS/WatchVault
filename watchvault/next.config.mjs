/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  eslint: { ignoreDuringBuilds: true },
  // Pages folded into others in 5.2.
  async redirects() {
    return [
      { source: '/discover', destination: '/explore', permanent: false },
      { source: '/trips', destination: '/explore', permanent: false },
      { source: '/memories', destination: '/diary', permanent: false },
    ];
  },
};

export default nextConfig;
