// Storybook for the mirror's components: regression stories at phone and desktop widths.
const config = {
  framework: '@storybook/nextjs',
  stories: ['../src/**/*.stories.@(js|jsx)'],
  addons: ['storybook/viewport'],
  staticDirs: ['../public'],
  core: { disableTelemetry: true },
  // The views (src/views) are async server components, as the apps' pages render them.
  features: { experimentalRSC: true },
};

export default config;
