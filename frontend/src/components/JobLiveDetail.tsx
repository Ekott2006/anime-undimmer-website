import { Show, SourceAccessor } from "solid-js";

import { Job } from "~/websocket/utils";
import { localPathToUrl } from "~/lib/utils";
import CustomDialog from "./custom-dialog";
import { DialogClose } from "./ui/dialog";
import { Button } from "./ui/button";
import { JobDetails } from "./job-detail/job-details";

export default function JobLiveDetail(props: { job: Job | undefined, onOpenChange: (open: boolean) => void }) {
    console.log(props);


    return <Show when={props.job} fallback={<p class="text-muted">Click a job card to subscribe to /ws/jobs/id. </p>}>
        <CustomDialog
            open={!!props.job}
            onOpenChange={props.onOpenChange}
            trigger="Open Dialog"
            title="Terms and Conditions"
        >
            <JobDetails job={props.job} />
        </CustomDialog>
    </Show>
}