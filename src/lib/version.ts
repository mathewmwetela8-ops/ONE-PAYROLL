// Which build of OnePayroll is running. Both are fixed when the app is built (see next.config.ts),
// so a browser that loaded an older build can tell a new one has been deployed.
export const APP_VERSION = process.env.NEXT_PUBLIC_APP_VERSION ?? "dev";
export const BUILD_ID = process.env.NEXT_PUBLIC_BUILD_ID ?? "dev";
