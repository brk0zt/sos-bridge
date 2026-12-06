/**
 * Server-Sent Events hub. The dashboard keeps one EventSource open and gets
 * alert/stat updates without polling.
 */
export class EventHub {
  constructor() {
    /** @type {Set<import('node:http').ServerResponse>} */
    this.clients = new Set();
    this.heartbeat = setInterval(() => this.ping(), 20_000);
    this.heartbeat.unref?.();
  }

  /**
   * @param {import('node:http').IncomingMessage} req
   * @param {import('node:http').ServerResponse} res
   */
  attach(req, res) {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.write('retry: 3000\n\n');
    res.write(`event: hello\ndata: ${JSON.stringify({ at: new Date().toISOString() })}\n\n`);
    this.clients.add(res);

    const cleanup = () => this.clients.delete(res);
    req.on('close', cleanup);
    req.on('error', cleanup);
  }

  /** @param {string} event @param {unknown} data */
  broadcast(event, data) {
    const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const res of this.clients) {
      try {
        res.write(payload);
      } catch {
        this.clients.delete(res);
      }
    }
  }

  ping() {
    if (this.clients.size === 0) return;
    for (const res of this.clients) {
      try {
        res.write(`: ping ${Date.now()}\n\n`);
      } catch {
        this.clients.delete(res);
      }
    }
  }

  close() {
    clearInterval(this.heartbeat);
    for (const res of this.clients) {
      try {
        res.end();
      } catch {
        // already closed
      }
    }
    this.clients.clear();
  }
}
