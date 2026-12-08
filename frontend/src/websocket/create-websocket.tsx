import {
    createEffect,
    createSignal,
    onCleanup,
    onSettled,
    type Accessor,
} from "solid-js";

export type WSStatus = "connecting" | "open" | "closing" | "closed";

export interface CreateWebSocketOptions {
    /** Auto reconnect on unexpected close. Default: true */
    reconnect?: boolean;
    /** Max attempts. Default: Infinity */
    reconnectAttempts?: number;
    /** Delay ms, or fn(attempt) => ms. Default: exponential 1s..30s */
    reconnectInterval?: number | ((attempt: number) => number);
    /** Sub-protocols */
    protocols?: string | string[];
    /** Connect immediately on mount. Default: true */
    immediate?: boolean;
    onOpen?: (ev: Event) => void;
    onMessage?: (ev: MessageEvent) => void;
    onClose?: (ev: CloseEvent) => void;
    onError?: (ev: Event) => void;
}

export default function createWebSocket(
    url: Accessor<string | URL | null>,
    options: CreateWebSocketOptions = {},
) {
    const {
        reconnect = true,
        reconnectAttempts = Infinity,
        reconnectInterval = (n) => Math.min(1000 * 2 ** n, 30_000),
        protocols,
        immediate = true,
    } = options;

    const [status, setStatus] = createSignal<WSStatus>("closed");
    const [lastMessage, setLastMessage] = createSignal<MessageEvent | null>(null);
    const [attempt, setAttempt] = createSignal(0);

    let socket: WebSocket | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let attempts = 0;
    let manualClose = false;
    let disposed = false;

    const clearTimer = () => {
        if (timer) clearTimeout(timer);
        timer = undefined;
    };

    const connect = () => {
        console.log("CONNECT");
        
        if (disposed) return;
        const target = url();
        if (!target) return;

        clearTimer();
        manualClose = true;
        socket?.close();
        socket = null;
        manualClose = false;

        setStatus("connecting");
        const ws = new WebSocket(target.toString(), protocols);
        socket = ws;

        ws.onopen = (e) => {
            attempts = 0;
            setAttempt(0);
            setStatus("open");
            options.onOpen?.(e);
        };
        ws.onmessage = (e) => {
            setLastMessage(e);
            options.onMessage?.(e);
        };
        ws.onerror = (e) => options.onError?.(e);
        ws.onclose = (e) => {
            
            setStatus("closed");
            options.onClose?.(e);
            if (manualClose || !reconnect || disposed || attempts >= reconnectAttempts) return;
            const delay =
                typeof reconnectInterval === "function"
                    ? reconnectInterval(attempts)
                    : reconnectInterval;
            attempts += 1;
            setAttempt(attempts);
            timer = setTimeout(connect, delay);
        };
    };

    const disconnect = (code?: number, reason?: string) => {
        clearTimer();
        manualClose = true;
        if (socket) {
            setStatus("closing");
            socket.close(code, reason);
        }
    };

    const send = (data: string | Blob | BufferSource): boolean => {
        if (socket?.readyState === WebSocket.OPEN) {
            socket.send(data);
            return true;
        }
        return false;
    };

    const sendJson = (data: unknown) => send(JSON.stringify(data));

    onSettled(() => {
        console.log("Hello World");
        
        // connect immediately
        if (immediate) connect();

    })

    // reconnect whenever url() changes
    createEffect(() => ({ url }), ({ url }) => {
        clearTimer();
        console.log(url());

        if (url()) connect();
        else disconnect();
    }, { defer: true })

    onCleanup(() => {
        disposed = true;
        clearTimer();
        manualClose = true;
        socket?.close();
        socket = null;
    });

    return {
        status,
        lastMessage,
        attempt,
        send,
        sendJson,
        connect,
        disconnect,
        get socket() {
            return socket;
        },
    };
}