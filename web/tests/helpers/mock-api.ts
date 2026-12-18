import { vi } from "vitest";

export type RouteBody = unknown;
export type RouteHandler = (req: { url: URL; method: string; body: unknown }) => RouteBody | Promise<RouteBody>;

/**
 * Maps "METHOD /path" to a JSON body, or to a function that returns one. Query
 * strings are ignored when matching. Unknown routes answer 404 in the API's
 * error shape, so screens that handle a missing endpoint can be tested.
 */
export function mockApi(routes: Record<string, RouteBody | RouteHandler>) {
  const calls: { method: string; path: string; search: string; body: unknown }[] = [];

  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(typeof input === "string" ? input : input.toString(), "http://localhost");
    const method = (init?.method ?? "GET").toUpperCase();
    const key = `${method} ${url.pathname}`;
    const body = typeof init?.body === "string" ? JSON.parse(init.body) : init?.body;
    calls.push({ method, path: url.pathname, search: url.search, body });

    if (!(key in routes)) {
      return jsonResponse(404, {
        code: "RESOURCE_NOT_FOUND",
        message: "Resource not found.",
        timestamp: new Date().toISOString(),
        requestId: "test",
      });
    }
    const handler = routes[key];
    const payload =
      typeof handler === "function" ? await (handler as RouteHandler)({ url, method, body }) : handler;
    if (payload instanceof ErrorBody) {
      return jsonResponse(payload.status, payload.body);
    }
    return jsonResponse(200, payload);
  });

  vi.stubGlobal("fetch", fetchMock);
  // Uploads go through XMLHttpRequest (for the progress bar), so answer them from the same routes.
  // A test that already spies on XMLHttpRequest.prototype.send keeps its own answer.
  if (!vi.isMockFunction(XMLHttpRequest.prototype.send)) {
    vi.stubGlobal("XMLHttpRequest", fakeXhr(fetchMock));
  }
  return { fetch: fetchMock, calls };
}

/** Return this from a handler to answer with an error in the API's shape. */
export class ErrorBody {
  constructor(
    readonly status: number,
    readonly body: { code: string; message: string },
  ) {}
}

export function apiError(status: number, code: string, message = code): ErrorBody {
  return new ErrorBody(status, {
    code,
    message,
    timestamp: new Date().toISOString(),
    requestId: "test",
  } as { code: string; message: string });
}

function jsonResponse(status: number, body: unknown): Response {
  const text = body === undefined ? "" : JSON.stringify(body);
  return new Response(text, {
    status,
    headers: { "Content-Type": "application/json", Date: new Date().toUTCString() },
  });
}

/** A small XMLHttpRequest that sends its request through the fetch mock, so a mocked route answers an upload too. */
function fakeXhr(fetchMock: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>) {
  return class FakeXhr {
    status = 0;
    responseText = "";
    withCredentials = false;
    upload: { onprogress: ((event: ProgressEvent) => void) | null } = { onprogress: null };
    onload: ((event: ProgressEvent) => void) | null = null;
    onerror: ((event: ProgressEvent) => void) | null = null;
    onabort: ((event: ProgressEvent) => void) | null = null;
    private method = "GET";
    private url = "";
    private headers = "";
    open(method: string, url: string) {
      this.method = method;
      this.url = url;
    }
    setRequestHeader() {}
    getAllResponseHeaders() {
      return this.headers;
    }
    abort() {
      this.onabort?.(new ProgressEvent("abort"));
    }
    send(body: unknown) {
      void fetchMock(this.url, { method: this.method, body: body as BodyInit }).then(async (response) => {
        Object.defineProperty(this, "status", { value: response.status, configurable: true, writable: true });
        this.responseText = await response.text();
        this.headers = `date: ${response.headers.get("Date") ?? ""}\r\n`;
        this.onload?.(new ProgressEvent("load"));
      });
    }
  };
}
