import { createSignal, onCleanup } from "solid-js";

export type WebSocketStatus = "connecting" | "open" | "closing" | "closed";

export interface CreateWebSocketOptions {
  protocols?: string | string[];
  reconnect?: boolean;
  reconnectIntervalMs?: number;
  maxReconnectAttempts?: number;
  onOpen?: (event: Event) => void;
  onMessage?: (event: MessageEvent) => void;
  onClose?: (event: CloseEvent) => void;
  onError?: (event: Event) => void;
}

export function createWebSocket<T = unknown>(
  url: string | (() => string),
  options: CreateWebSocketOptions = {},
) {
  const [status, setStatus] = createSignal<WebSocketStatus>("closed");
  const [lastMessage, setLastMessage] = createSignal<MessageEvent | null>(null);
  const [error, setError] = createSignal<Event | null>(null);

  let socket: WebSocket | null = null;
  let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
  let reconnectAttempts = 0;
  let manuallyClosed = false;

  const resolveUrl = () => (typeof url === "function" ? url() : url);

  const clearReconnectTimer = () => {
    if (reconnectTimer !== undefined) {
      clearTimeout(reconnectTimer);
      reconnectTimer = undefined;
    }
  };

  const connect = () => {
    clearReconnectTimer();
    manuallyClosed = false;

    if (
      socket &&
      (socket.readyState === WebSocket.OPEN ||
        socket.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    const targetUrl = resolveUrl();
    setStatus("connecting");
    setError(null);

    const ws = options.protocols
      ? new WebSocket(targetUrl, options.protocols)
      : new WebSocket(targetUrl);

    socket = ws;

    ws.onopen = (event) => {
      if (socket !== ws) return;
      reconnectAttempts = 0;
      setStatus("open");
      options.onOpen?.(event);
    };

    ws.onmessage = (event) => {
      if (socket !== ws) return;
      setLastMessage(event);


      options.onMessage?.(event);
    };

    ws.onerror = (event) => {
      if (socket !== ws) return;
      setError(event);
      options.onError?.(event);
    };

    ws.onclose = (event) => {
      if (socket !== ws) return;
      setStatus("closed");
      socket = null;
      options.onClose?.(event);

      const shouldReconnect =
        options.reconnect !== false &&
        !manuallyClosed &&
        (options.maxReconnectAttempts === undefined ||
          reconnectAttempts < options.maxReconnectAttempts);

      if (shouldReconnect) {
        reconnectAttempts += 1;
        const delay = options.reconnectIntervalMs ?? 2000;
        reconnectTimer = setTimeout(connect, delay);
      }
    };
  };

  const disconnect = (code?: number, reason?: string) => {
    manuallyClosed = true;
    clearReconnectTimer();
    if (socket) {
      setStatus("closing");
      socket.close(code, reason);
    }
  };

  const send = (payload: string | Blob) => {
    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.send(payload);
      return true;
    }
    return false;
  };

  const sendJson = (value: unknown) => send(JSON.stringify(value));

  connect();

  onCleanup(() => {
    manuallyClosed = true;
    clearReconnectTimer();
    if (socket) {
      socket.onopen = null;
      socket.onmessage = null;
      socket.onerror = null;
      socket.onclose = null;
      socket.close();
      socket = null;
    }
    setStatus("closed");
  });

  return {
    status,
    lastMessage,
    error,
    send,
    sendJson,
    connect,
    disconnect,
  };
}