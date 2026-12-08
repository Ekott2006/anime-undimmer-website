import { For, Setter, Show, SourceAccessor, createSignal } from "solid-js";
import { Button } from "./ui/button";
import { ScrollArea } from "./ui/scroll-area";
import { Job } from "~/websocket/utils";
import { cn, localPathToUrl } from "~/lib/utils";

export default function JobList(props: { jobs: SourceAccessor<Job[]>, selectedId: SourceAccessor<string | undefined>, setSelectedId: Setter<string | undefined> }) {
    const { jobs, selectedId, setSelectedId } = props
    console.log("JOBS: ", jobs());


    return <Show when={jobs().length > 0} fallback={<p class="m-0 text-muted">No jobs yet.</p>}>
        {/* <div class="min-h-0 flex-1 space-y-5 overflow-y-auto pr-2"> */}
        <ScrollArea class="min-h-0 flex-1 pr-4 gap-5">
            <div class="grid gap-5 m-1">
                <For each={jobs()}>
                    {(job) => (
                        <JobCard
                            job={job}
                            selected={selectedId}
                            onSelect={setSelectedId}
                        />
                    )}
                </For>
            </div>
        </ScrollArea>
        {/* </div> */}
    </Show>
}


function JobCard(props: { job: Job, selected: SourceAccessor<string | undefined>, onSelect: (job_id: string) => void }) {
    const { data, status, id } = props.job
    const { selected, onSelect } = props
    console.log(props);
    

    // TODO: Text should truncate and the image should not shrink
    return <div class={cn("flex gap-5 p-3 rounded-xl bg-background ring-1 ring-foreground/10 text-card-foreground", selected() === id ? "ring-card-light" : "")} onClick={() => onSelect(id)}>
        <div>
            <img
                alt={data.output_file + " Thumbnail"}
                class="object-cover size-20 rounded-xl"
                src={localPathToUrl(data.thumbnail)}
            />
        </div>
        <div class="flex flex-col justify-around">
            <div>
                <h3 class="text-lg font-semibold truncate">{data.output_file}</h3>
            </div>
            <div>
                <div class="mt-2.5 flex gap-2" onClick={(e) => e.stopPropagation()}>
                    <Button size={"sm"} variant={"outline"}>Edit</Button>
                    <Button size={"sm"} variant={"outline"}>Cancel</Button>
                    <Button size={"sm"} variant={"destructive"}>Delete</Button>
                </div>
            </div>
        </div>
    </div>
}