import { INITIAL_VIEWPORTS } from 'storybook/viewport';
import './globals.css';

// A story never leaves its page: a clicked link's own navigation is cancelled after the
// app's handlers ran (closing the phone sheet), or the story's iframe would load the URL.
if (typeof window !== 'undefined') {
  window.addEventListener('click', (event) => {
    if (event.target instanceof Element && event.target.closest('a[href]')) event.preventDefault();
  });
}

const preview = {
  parameters: {
    viewport: {
      options: {
        ...INITIAL_VIEWPORTS,
        desktop: { name: 'Desktop 1440', styles: { width: '1440px', height: '900px' }, type: 'desktop' },
        // Each side of the phone/desktop line (sm, 640).
        below_sm: { name: 'Below sm 639', styles: { width: '639px', height: '900px' }, type: 'tablet' },
        at_sm: { name: 'At sm 640', styles: { width: '640px', height: '900px' }, type: 'tablet' },
      },
    },
    nextjs: { appDirectory: true, navigation: { pathname: '/' } },
    layout: 'fullscreen',
  },
};

export default preview;
