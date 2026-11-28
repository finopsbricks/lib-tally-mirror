const { getStoryContext } = require('@storybook/test-runner');
const { INITIAL_VIEWPORTS } = require('storybook/viewport');

// Same list as preview.js: Storybook's devices, a 1440 desktop and each side of sm.
const VIEWPORTS = {
  ...INITIAL_VIEWPORTS,
  desktop: { styles: { width: '1440px', height: '900px' } },
  below_sm: { styles: { width: '639px', height: '900px' } },
  at_sm: { styles: { width: '640px', height: '900px' } },
};

module.exports = {
  async preVisit(page, context) {
    // Size the page from the story's viewport global; without it every story runs at desktop width.
    const story_context = await getStoryContext(page, context);
    const viewport_key = story_context.storyGlobals?.viewport?.value;
    const styles = viewport_key && VIEWPORTS[viewport_key]?.styles;
    await page.setViewportSize(styles
      ? { width: parseInt(styles.width), height: parseInt(styles.height) }
      : { width: 1366, height: 768 });
  },
};
