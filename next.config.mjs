// Storybook only (@storybook/nextjs reads it): lib-ui ships JSX, so it is compiled here. An app
// taking this package lists both in its own transpilePackages.
/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ['@alexjv89/lib-ui'],
};

export default nextConfig;
