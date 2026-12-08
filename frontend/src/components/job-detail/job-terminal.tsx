import { For, Match, Show, Switch, createEffect, createSignal, type Accessor } from "solid-js";
import { ArrowDown, Download } from "@lucide/solid";
import { Button, buttonVariants } from "~/components/ui/button";
import { cn } from "~/lib/utils";
import { Job } from "~/websocket/utils";
import { LogLine, LogModel, toPercent, basename, narrow, formatDuration, toMs } from "./job-log";

/* ------------------------------ rows ------------------------------ */

function Glyph(props: { class?: string; children: string }) {
    return (
        <span class={cn("w-5 shrink-0 select-none text-center", props.class)} aria-hidden="true">
            {props.children}
        </span>
    );
}

function ProgressRow(props: { line: Extract<LogLine, { kind: "progress" }>; log: LogModel }) {
    const state = () => props.log.progress(props.line.key);
    const pct = () => toPercent(state()?.value ?? 0);
    const done = () => pct() >= 100;
    const id = () => props.line.key.slice(2);

    return (
        <div class="flex items-center gap-0">
            <Glyph class={done() ? "text-emerald-400" : "animate-pulse text-sky-400"}>
                {done() ? "✔" : "◐"}
            </Glyph>
            <div class="flex min-w-0 flex-1 items-center gap-3">
                <span class={cn("min-w-0 truncate", done() ? "text-muted-foreground" : "text-foreground")}>
                    {state()?.description || `task ${id()}`}
                </span>
                <div class="h-1.5 min-w-16 max-w-xs flex-1 overflow-hidden rounded-full bg-muted">
                    <div
                        class={cn(
                            "h-full rounded-full transition-[width] duration-500 ease-out",
                            done() ? "bg-emerald-400" : "bg-sky-400",
                        )}
                        style={{ width: `${pct()}%` }}
                    />
                </div>
                <span class="w-10 shrink-0 text-right tabular-nums text-muted-foreground">{pct()}%</span>
            </div>
        </div>
    );
}

function DownloadRow(props: { line: Extract<LogLine, { kind: "download" }> }) {
    return (
        <div class="flex flex-wrap items-center gap-x-3 gap-y-1 py-1">
            <div class="flex items-center">
                <Glyph class="text-emerald-400">↓</Glyph>
                <span class="text-muted-foreground">ready to download</span>
            </div>
            <a
                href={props.line.link}
                download
                target="_blank"
                rel="noreferrer"
                class={cn(buttonVariants({ variant: "outline", size: "sm" }), "h-7 gap-2 font-mono text-xs")}
            >
                <Download class="size-3.5" />
                {basename(props.line.link)}
            </a>
        </div>
    );
}

function LogRow(props: { line: Accessor<LogLine>; log: LogModel }) {
    // In Solid 1.x, <For> passes the item itself – drop the `()` after `line` there.
    const line = () => props.line();
    return (
        <Switch>
            <Match when={narrow(line(), "basic")}>
                {(l) => (
                    <div class="flex">
                        <Glyph class="text-muted-foreground">›</Glyph>
                        <span class="min-w-0 whitespace-pre-wrap break-words">{l().text}</span>
                    </div>
                )}
            </Match>
            <Match when={narrow(line(), "error")}>
                {(l) => (
                    <div class="flex text-destructive">
                        <Glyph>✘</Glyph>
                        <span class="min-w-0 whitespace-pre-wrap break-words">{l().message}</span>
                    </div>
                )}
            </Match>
            <Match when={narrow(line(), "progress")}>
                {(l) => <ProgressRow line={l()} log={props.log} />}
            </Match>
            <Match when={narrow(line(), "download")}>{(l) => <DownloadRow line={l()} />}</Match>
        </Switch>
    );
}

/* ------------------------------ terminal ------------------------------ */

export function JobTerminal(props: { job: Job; log: LogModel }) {
    let scroller!: HTMLDivElement;
    const [pinned, setPinned] = createSignal(true);

    const active = () => props.job.status === "running" || props.job.status === "queued";

    const scrollToEnd = (smooth = false) =>
        scroller.scrollTo({ top: scroller.scrollHeight, behavior: smooth ? "smooth" : "auto" });

    // Stick to the bottom while new lines arrive – unless the user scrolled up to read.
    createEffect(
        () => props.log.lines().length,
        () => {
            if (pinned()) requestAnimationFrame(() => scrollToEnd());
        },
    );

    const onScroll = () => {
        const gap = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight;
        setPinned(gap < 48);
    };

    const exitLine = () => {
        const { status, started_at, finished_at } = props.job;
        const took =
            started_at != null && finished_at != null
                ? ` in ${formatDuration(toMs(finished_at) - toMs(started_at))}`
                : "";
        if (status === "completed") return { glyph: "✔", text: `job completed${took}`, cls: "text-emerald-400" };
        if (status === "failed") return { glyph: "✘", text: `job failed${took}`, cls: "text-destructive" };
        if (status === "cancelled") return { glyph: "■", text: `job cancelled${took}`, cls: "text-amber-400" };
        return null;
    };

    return (
        <div class="relative flex min-h-0 flex-1 flex-col">
            {/* title bar */}
            <div class="flex items-center gap-3 border-b bg-card px-4 py-2.5">
                <div class="flex gap-1.5" aria-hidden="true">
                    <span class="size-3 rounded-full bg-red-500/70" />
                    <span class="size-3 rounded-full bg-amber-400/70" />
                    <span class="size-3 rounded-full bg-emerald-500/70" />
                </div>
                <span class="flex-1 truncate text-center font-mono text-xs text-muted-foreground">
                    job-{props.job.id.slice(0, 8)} — output
                </span>
                <span class="w-14 text-right font-mono text-xs tabular-nums text-muted-foreground">
                    {props.log.lines().length} lines
                </span>
            </div>

            {/* screen */}
            <div
                ref={scroller}
                onScroll={onScroll}
                class="h-[28rem] overflow-y-auto bg-background px-4 py-3 font-mono text-[13px] leading-6 selection:bg-sky-400/30 lg:h-[34rem]"
                role="log"
                aria-live="polite"
            >
                <Show
                    when={props.log.lines().length > 0}
                    fallback={
                        <div class="flex text-muted-foreground">
                            <Glyph>$</Glyph>
                            <span>waiting for output</span>
                            <span class="ml-1 animate-pulse">▍</span>
                        </div>
                    }
                >
                    <div class="space-y-0.5">
                        <For each={props.log.lines()}>{(line) => <LogRow line={line} log={props.log} />}</For>
                    </div>
                </Show>

                <Show when={active() && props.log.lines().length > 0}>
                    <div class="flex text-muted-foreground">
                        <Glyph>$</Glyph>
                        <span class="animate-pulse">▍</span>
                    </div>
                </Show>

                <Show when={exitLine()}>
                    {(exit) => (
                        <div class={cn("mt-2 flex border-t border-dashed pt-2", exit().cls)}>
                            <Glyph>{exit().glyph}</Glyph>
                            <span>{exit().text}</span>
                        </div>
                    )}
                </Show>
            </div>

            {/* jump to latest */}
            <Show when={!pinned()}>
                <Button
                    size="sm"
                    variant="secondary"
                    class="absolute bottom-4 right-6 h-8 gap-1.5 rounded-full shadow-lg"
                    onClick={() => {
                        setPinned(true);
                        scrollToEnd(true);
                    }}
                >
                    <ArrowDown class="size-3.5" />
                    Jump to latest
                </Button>
            </Show>
        </div>
    );
}