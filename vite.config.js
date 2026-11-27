import { defineConfig, loadEnv } from 'vite';

// Static multi-page site: include both index.html and contact.html in the build.
const storefront = {
  build: {
    rollupOptions: {
      input: {
        main: 'index.html',
        menu: 'menu.html',
        work: 'work.html',
        story: 'story.html',
        reviews: 'reviews.html',
        contact: 'contact.html',
        occasionbook: 'occasion-book.html',
        savedate: 'save-date.html',
        messagingterms: 'messaging-terms.html',
        terms: 'terms.html',
        privacy: 'privacy.html',
        account: 'account.html',
      },
    },
  },
};

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_SUPABASE_');
  const expectedUrl = 'https://wktgvbcmcldfcajceyzd.supabase.co';
  if (env.VITE_SUPABASE_URL !== expectedUrl) {
    throw new Error('Set VITE_SUPABASE_URL to the Hazel storefront Supabase origin (' + expectedUrl + ').');
  }
  if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(env.VITE_SUPABASE_PUBLISHABLE_KEY || '')) {
    throw new Error('Set VITE_SUPABASE_PUBLISHABLE_KEY to the project’s public sb_publishable_ key. Never use a secret or service-role key.');
  }

  return storefront;
});
