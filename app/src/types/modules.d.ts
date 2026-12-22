/**
 * Объявления типов для модулей без встроенных типов.
 */

declare module 'mammoth' {
  interface MammothResult {
    value: string;
    messages: unknown[];
  }
  interface MammothInput {
    arrayBuffer: ArrayBuffer;
  }
  function extractRawText(input: MammothInput): Promise<MammothResult>;
  const mammoth: { extractRawText: typeof extractRawText };
  export default mammoth;
}

declare module 'mammoth/mammoth.browser.js' {
  interface MammothResult {
    value: string;
    messages: unknown[];
  }
  interface MammothInput {
    arrayBuffer: ArrayBuffer;
  }
  function extractRawText(input: MammothInput): Promise<MammothResult>;
  const mammoth: { extractRawText: typeof extractRawText };
  export = mammoth;
}