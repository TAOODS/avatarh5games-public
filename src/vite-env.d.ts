/// <reference types="vite/client" />

/** package.json version，构建时注入。 */
declare const __APP_VERSION__: string;
/** YYYYMMDD-HHmm-githash，每次打包更新。 */
declare const __BUILD_ID__: string;
