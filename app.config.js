/**
 * app.json is the real app. The development profile in eas.json sets APP_VARIANT,
 * which gives that build its own name and bundle ID: with the real one it would
 * replace the installed app and open its data, instead of sitting beside it.
 */
module.exports = ({ config }) =>
  process.env.APP_VARIANT === 'development'
    ? {
        ...config,
        name: 'Calendar (Dev)',
        ios: { ...config.ios, bundleIdentifier: `${config.ios.bundleIdentifier}.dev` },
      }
    : config;
