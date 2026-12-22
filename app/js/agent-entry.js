import { allowTools, defineTool, markUntrusted, openaiCompatible, run, stream } from 'nanoharness';

// Bridge nanoharness into classic scripts used by Tauri, Android WebView and offline browsers.
globalThis.CFHarness = {
  run,
  stream,
  defineTool,
  openaiCompatible,
  allowTools,
  markUntrusted,
};