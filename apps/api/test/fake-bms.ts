// A stand-in for the site. Tests decide what each theatre and movie page contains.
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

export async function startFakeSite() {
  const pages = new Map<string, string>();
  const hits: string[] = [];
  const server = createServer((req, res) => {
    const path = req.url ?? "";
    hits.push(path);
    const body = pages.get(path);
    res.statusCode = body === undefined ? 404 : 200;
    res.end(body ?? "not found");
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    pages,
    hits,
    close: () => void server.close(),
  };
}
