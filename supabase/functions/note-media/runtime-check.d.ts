declare namespace Deno {
  const env: { get(name: string): string | undefined };
  function serve(handler: (req: Request) => Response | Promise<Response>): void;
}

// Type shim for Node-based Edge typecheck; Deno resolves the pinned aws4fetch
// package through note-media/deno.json at runtime.
declare module "aws4fetch" {
  export class AwsClient {
    constructor(options: Record<string, unknown>);
    sign(input: string | URL, init?: RequestInit & { aws?: { signQuery?: boolean; allHeaders?: boolean } }): Promise<Request>;
  }
}
