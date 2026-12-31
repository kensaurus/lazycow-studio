/** The two parts of react-dom that preview.tsx uses, so the console's live rough needs no package of its own for types. */
declare module "react-dom" { export function flushSync(work: () => void): void }
declare module "react-dom/client" { export function createRoot(el: Element): { render(node: unknown): void; unmount(): void } }
