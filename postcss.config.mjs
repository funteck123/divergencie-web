// @csstools/postcss-cascade-layers flattens Tailwind v4's @layer blocks into
// plain rules with equivalent specificity. Safari 15.3 and older (macOS Big
// Sur and earlier, iOS 15.3 and older) ignore @layer entirely, which dropped
// ~77% of the site's CSS and left pages unstyled. Must run after Tailwind.
const config = {
  plugins: {
    "@tailwindcss/postcss": {},
    // Local dev only skips it: on this setup it dropped every responsive (md:, lg:) rule there, while the production build keeps them.
    ...(process.env.NODE_ENV === "development" ? {} : { "@csstools/postcss-cascade-layers": {} }),
  },
};

export default config;
