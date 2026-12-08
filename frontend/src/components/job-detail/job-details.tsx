import { For, Show, createEffect, createMemo, createSignal } from "solid-js";
import { Check, Copy, Film } from "@lucide/solid";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { Separator } from "~/components/ui/separator";
import { cn } from "~/lib/utils";
import { JobTerminal } from "./job-terminal";
import { Job } from "~/websocket/utils";
import { createLogModel, toMs, formatDuration, toPercent, formatTime } from "./job-log";

type Status = Job["status"];

const STATUS: Record<Status, { label: string; text: string; dot: string; live?: boolean }> = {
    queued: { label: "Queued", text: "text-muted-foreground", dot: "bg-muted-foreground" },
    running: { label: "Running", text: "text-sky-400", dot: "bg-sky-400", live: true },
    completed: { label: "Completed", text: "text-emerald-400", dot: "bg-emerald-400" },
    failed: { label: "Failed", text: "text-destructive", dot: "bg-destructive" },
    cancelled: { label: "Cancelled", text: "text-amber-400", dot: "bg-amber-400" },
};

function StatusBadge(props: { status: Status }) {
    const s = () => STATUS[props.status];
    return (
        <Badge variant="outline" class={cn("gap-2 px-3 py-1 text-sm font-medium", s().text)}>
            <span class="relative flex size-2">
                <Show when={s().live}>
                    <span class={cn("absolute inline-flex size-full animate-ping rounded-full opacity-60", s().dot)} />
                </Show>
                <span class={cn("relative inline-flex size-2 rounded-full", s().dot)} />
            </span>
            {s().label}
        </Badge>
    );
}

function CopyButton(props: { value: string }) {
    const [copied, setCopied] = createSignal(false);
    return (
        <Button
            variant="ghost"
            size="icon"
            class="size-7 shrink-0 text-muted-foreground"
            aria-label="Copy"
            onClick={async () => {
                try {
                    await navigator.clipboard.writeText(props.value);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1200);
                } catch {}
            }}
        >
            <Show when={copied()} fallback={<Copy class="size-3.5" />}>
                <Check class="size-3.5 text-emerald-400" />
                      <TbBrandSolidjs size={24} color="#2c4f7c" />

            </Show>
        </Button>
    );
}

function Field(props: { label: string; value: string | null; mono?: boolean; copy?: boolean; empty?: string }) {
    return (
        <div class="space-y-1">
            <dt class="text-xs text-muted-foreground">{props.label}</dt>
            <dd class="flex items-center gap-1">
                <Show
                    when={props.value}
                    fallback={<span class="text-sm text-muted-foreground">{props.empty ?? "—"}</span>}
                >
                    <span
                        class={cn("min-w-0 flex-1 break-all text-sm", props.mono && "font-mono text-[13px]")}
                        title={props.value!}
                    >
                        {props.value}
                    </span>
                    <Show when={props.copy}>
                        <CopyButton value={props.value!} />
                    </Show>
                </Show>
            </dd>
        </div>
    );
}

export function JobDetails(props: { job: Job }) {
    const log = createLogModel(() => props.job.events);
    const [thumbFailed, setThumbFailed] = createSignal(false);

    // live clock, only ticks while the job is running
    const [now, setNow] = createSignal(Date.now());
    createEffect(
        () => props.job.status,
        (status) => {
            if (status !== "running") return;
            const t = setInterval(() => setNow(Date.now()), 1000);
            return () => clearInterval(t);
        },
    );

    const elapsed = () => {
        const { started_at, finished_at } = props.job;
        if (started_at == null) return null;
        const end = finished_at != null ? toMs(finished_at) : now();
        return formatDuration(end - toMs(started_at));
    };

    // header bar follows the most recent progress event; completed always reads 100
    const overall = createMemo(() => {
        if (props.job.status === "completed") return 100;
        return toPercent(log.latest()?.value ?? 0);
    });

    // `Job` is a looseObject, so show any extra fields the backend adds later
    const extras = createMemo(() => {
        const { events, data, ...rest } = props.job;
        return JSON.stringify(rest, null, 2);
    });

    return (
        <div class="mx-auto w-full max-w-6xl space-y-6 p-4 md:p-8">
            {/* header */}
            <Card>
                <CardHeader class="flex flex-row items-start justify-between gap-4 space-y-0">
                    <div class="min-w-0 space-y-1.5">
                        <CardTitle class="text-2xl">Video job</CardTitle>
                        <CardDescription class="flex items-center gap-1">
                            <span class="truncate font-mono text-xs">{props.job.id}</span>
                            <CopyButton value={props.job.id} />
                        </CardDescription>
                    </div>
                    <StatusBadge status={props.job.status} />
                </CardHeader>
                <CardContent class="space-y-3">
                    <div class="h-2 w-full overflow-hidden rounded-full bg-muted">
                        <div
                            class={cn(
                                "h-full rounded-full transition-[width] duration-500 ease-out",
                                props.job.status === "failed" && "bg-destructive",
                                props.job.status === "cancelled" && "bg-amber-400",
                                props.job.status === "completed" && "bg-emerald-400",
                                (props.job.status === "running" || props.job.status === "queued") && "bg-sky-400",
                            )}
                            style={{ width: `${overall()}%` }}
                        />
                    </div>
                    <div class="flex items-center justify-between gap-4 text-sm text-muted-foreground">
                        <span class="min-w-0 truncate">
                            {log.latest()?.description ??
                                (props.job.status === "queued" ? "Waiting for a worker" : "No progress reported yet")}
                        </span>
                        <span class="shrink-0 tabular-nums">
                            {overall()}%{elapsed() && <> · {elapsed()}</>}
                        </span>
                    </div>
                </CardContent>
            </Card>

            <div class="grid gap-6 lg:grid-cols-[340px_minmax(0,1fr)]">
                {/* details */}
                <Card class="h-fit lg:sticky lg:top-6">
                    <CardHeader class="pb-4">
                        <CardTitle class="text-base">Details</CardTitle>
                    </CardHeader>
                    <CardContent class="space-y-5">
                        <div class="aspect-video overflow-hidden rounded-lg border bg-background">
                            <Show
                                when={props.job.data.thumbnail && !thumbFailed()}
                                fallback={
                                    <div class="flex size-full items-center justify-center text-muted-foreground">
                                        <Film class="size-8" />
                                    </div>
                                }
                            >
                                <img
                                    src={props.job.data.thumbnail}
                                    alt="Job thumbnail"
                                    class="size-full object-cover"
                                    onError={() => setThumbFailed(true)}
                                />
                            </Show>
                        </div>

                        <dl class="space-y-4">
                            <Field label="Input file" value={props.job.data.input_file} mono copy />
                            <Field label="Output file" value={props.job.data.output_file} mono copy />
                            <Field label="Output folder" value={props.job.data.output_dir} mono copy />
                            <div class="space-y-1">
                                <dt class="text-xs text-muted-foreground">Mode</dt>
                                <dd>
                                    <Badge variant="secondary">
                                        {props.job.data.only_plot ? "Plot only" : "Full render"}
                                    </Badge>
                                </dd>
                            </div>
                            <Field
                                label="Custom scene"
                                value={props.job.data.custom_scene}
                                mono
                                empty="Default scene"
                            />
                        </dl>

                        <Separator />

                        <dl class="space-y-3 text-sm">
                            <For
                                each={[
                                    ["Created", formatTime(props.job.created_at)],
                                    ["Started", formatTime(props.job.started_at)],
                                    ["Finished", formatTime(props.job.finished_at)],
                                    ["Duration", elapsed() ?? "—"],
                                ]}
                            >
                                {(row) => (
                                    <div class="flex items-baseline justify-between gap-4">
                                        <dt class="text-muted-foreground">{row()[0]}</dt>
                                        <dd class="tabular-nums">{row()[1]}</dd>
                                    </div>
                                )}
                            </For>
                        </dl>

                        <Show when={extras() !== "{}"}>
                            <Separator />
                            <details class="group text-sm">
                                <summary class="cursor-pointer select-none text-muted-foreground hover:text-foreground">
                                    Other fields
                                </summary>
                                <pre class="mt-3 max-h-48 overflow-auto rounded-md border bg-background p-3 font-mono text-xs">
                                    {extras()}
                                </pre>
                            </details>
                        </Show>
                    </CardContent>
                </Card>

                {/* terminal */}
                <Card class="flex min-w-0 flex-col overflow-hidden">
                    <JobTerminal job={props.job} log={log} />
                </Card>
            </div>
        </div>
    );
}