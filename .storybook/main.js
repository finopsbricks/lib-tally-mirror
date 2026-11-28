// Storybook for the mirror's components: regression stories at phone and desktop widths.
const config = {
  framework: '@storybook/nextjs',
  stories: ['../src/**/*.stories.@(js|jsx)'],
  addons: ['storybook/viewport'],
  staticDirs: ['../public'],
  core: { disableTelemetry: true },
};

export default config;
