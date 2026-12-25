import * as http from "http";

/**
 * Local stand-in for the five external ISBN/cover services. The Next.js server
 * is pointed at it via ISBN_MOCK_BASE (only in E2E_TEST_MODE, see
 * lib/isbn-services/types.ts), so specs control exactly what each service
 * answers and never touch the real internet.
 *
 * Each service is addressed by its path prefix and has a mode:
 *   found   - 200 with a book (google, openlibrary only)
 *   catalog - like found, but per ISBN (google only)
 *   empty   - 200 with a well-formed "no result" body
 *   status  - the given HTTP status (e.g. 429, 500) with a small body
 *   malformed - 200 with a body the parser cannot read
 *   reset   - connection dropped mid-request
 */
export type MockService =
  | "google"
  | "openlibrary"
  | "dnb-sru"
  | "isbnsearch"
  | "dnb-portal";

export type MockMode =
  | { mode: "found"; title?: string; author?: string; pages?: number }
  | {
      // google only: answers per ISBN, "empty" for any ISBN not listed
      mode: "catalog";
      books: Record<string, { title: string; author: string }>;
    }
  | { mode: "empty" }
  | { mode: "status"; status: number }
  | { mode: "malformed" }
  | { mode: "reset" };

export type MockConfig = Partial<Record<MockService, MockMode>>;

const DEFAULT: MockMode = { mode: "empty" };

let server: http.Server | null = null;
let config: MockConfig = {};
let requests: { service: string; url: string }[] = [];

function body(service: MockService, mode: MockMode, url: URL): string {
  const isbn =
    url.searchParams.get("q")?.replace("isbn:", "") ??
    url.searchParams.get("bibkeys")?.replace("ISBN:", "") ??
    "0000000000000";

  if (service === "google") {
    if (mode.mode === "catalog") {
      const hit = mode.books[isbn];
      return hit
        ? body(service, { mode: "found", ...hit }, url)
        : JSON.stringify({ totalItems: 0 });
    }
    if (mode.mode === "found") {
      return JSON.stringify({
        totalItems: 1,
        items: [
          {
            volumeInfo: {
              title: mode.title ?? "Mock: Der Test",
              authors: [mode.author ?? "Muster, Maria"],
              pageCount: mode.pages ?? 123,
              industryIdentifiers: [{ type: "ISBN_13", identifier: isbn }],
            },
          },
        ],
      });
    }
    return mode.mode === "malformed"
      ? "<html>not json</html>"
      : JSON.stringify({ totalItems: 0 });
  }

  if (service === "openlibrary") {
    if (mode.mode === "found") {
      return JSON.stringify({
        [`ISBN:${isbn}`]: {
          title: mode.title ?? "Mock: Der Test",
          authors: [{ name: mode.author ?? "Muster, Maria" }],
          number_of_pages: mode.pages ?? 123,
        },
      });
    }
    return mode.mode === "malformed" ? "<html>not json</html>" : "{}";
  }

  if (service === "dnb-sru") {
    return mode.mode === "malformed"
      ? "not xml at all"
      : `<?xml version="1.0"?><searchRetrieveResponse><numberOfRecords>0</numberOfRecords></searchRetrieveResponse>`;
  }

  // isbnsearch and dnb-portal: an HTML page without any result markup
  return "<html><body><p>nothing here</p></body></html>";
}

function handle(req: http.IncomingMessage, res: http.ServerResponse) {
  const url = new URL(req.url ?? "/", "http://localhost");
  const service = url.pathname.split("/")[1] as MockService;
  requests.push({ service, url: req.url ?? "" });

  const mode = config[service] ?? DEFAULT;

  if (mode.mode === "reset") {
    req.socket.destroy();
    return;
  }
  if (mode.mode === "status") {
    res.writeHead(mode.status, { "Content-Type": "text/plain" });
    res.end(`mock status ${mode.status}`);
    return;
  }
  res.writeHead(200, {
    "Content-Type":
      service === "dnb-sru"
        ? "application/xml"
        : service === "google" || service === "openlibrary"
          ? "application/json"
          : "text/html",
  });
  res.end(body(service, mode, url));
}

export function startIsbnMock(port: number): Promise<void> {
  if (server) return Promise.resolve();
  return new Promise((resolve, reject) => {
    server = http.createServer(handle);
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => resolve());
  });
}

export const isbnMockTasks = {
  "isbnMock:set": (cfg: MockConfig) => {
    config = cfg;
    requests = [];
    return null;
  },
  "isbnMock:reset": () => {
    config = {};
    requests = [];
    return null;
  },
  "isbnMock:requests": () => requests,
};
