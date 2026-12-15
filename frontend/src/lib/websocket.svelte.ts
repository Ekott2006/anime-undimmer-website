type Status = "closed" | "connecting" | "open" | "error";

export class WSClient<T = unknown> {
  status = $state<Status>("closed");
  // messages = $state<T[]>([]);
  latestMessage = $state<T>();
  error = $state<string | null>(null);

  #url: string;
  #socket: WebSocket | null = null;
  #shouldReconnect = true;
  #attempt = 0;
  #timer: ReturnType<typeof setTimeout> | null = null;
  #queue: T[] = []; // messages sent before open

  constructor(url: string) {
    this.#url = url;
  }

  connect() {
    if (typeof window === "undefined") return; // SSR guard
    if (this.#socket && this.#socket.readyState <= WebSocket.OPEN) return;

    this.status = "connecting";
    this.error = null;
    const ws = new WebSocket(this.#url);
    this.#socket = ws;

    ws.onopen = () => {
      this.status = "open";
      this.#attempt = 0;
      for (const m of this.#queue.splice(0)) ws.send(JSON.stringify(m));
    };

    ws.onmessage = (ev) => {
      try {
        this.latestMessage = this.parseWsPayload(ev.data);
      } catch (error) {
        console.log(error);
        // this.messages.push(ev.data as T);
      }
    };

    ws.onerror = () => {
      this.status = "error";
      this.error = "WebSocket error";
    };

    ws.onclose = () => {
      this.status = "closed";
      this.#socket = null;
      if (this.#shouldReconnect) this.#scheduleReconnect();
    };
  }

  #scheduleReconnect() {
    const delay = Math.min(1000 * 2 ** this.#attempt, 30_000); // exponential backoff
    this.#attempt++;
    this.#timer = setTimeout(() => this.connect(), delay);
  }

  send(msg: T) {
    if (this.#socket?.readyState === WebSocket.OPEN) {
      this.#socket.send(JSON.stringify(msg));
    } else {
      this.#queue.push(msg); // flush on next open
    }
  }

  disconnect() {
    this.#shouldReconnect = false;
    if (this.#timer) clearTimeout(this.#timer);
    this.#socket?.close();
    this.#socket = null;
  }

  parseWsPayload<T>(raw: unknown): T {
    if (typeof raw !== "string") {
      return raw as T;
    }

    let parsed: unknown = JSON.parse(raw);

    // If the first parse produced another JSON string, parse one more time
    if (typeof parsed === "string") {
      parsed = JSON.parse(parsed);
    }

    return parsed as T;
  }
}
