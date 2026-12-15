// The tracker is a fully client-side application. The parent application owns
// all API, OpenAPI-client and WebSocket integration, so server-side rendering
// and prerendering are both disabled. adapter-static emits a single fallback
// index.html and the app boots in the browser.
export const ssr = false;
export const prerender = false;
