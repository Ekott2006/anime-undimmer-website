import { JSX } from "@solidjs/web"
import { omit, Show } from "solid-js"

import { Button } from "~/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from "~/components/ui/dialog"

export interface CustomDialogProps {
  trigger: JSX.Element
  title?: JSX.Element
  description?: JSX.Element
  children?: JSX.Element
  footer?: JSX.Element
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
}

export default function CustomDialog(props: CustomDialogProps) {
  const local = props
  const dialogProps = omit(props, "trigger", "title", "description", "children", "footer", "open", "defaultOpen", "onOpenChange")

  return (
    <Dialog
      open={local.open}
      defaultOpen={local.defaultOpen}
      onOpenChange={local.onOpenChange}
      {...dialogProps}
    >
      <DialogTrigger
        render={(partProps) => <Button {...partProps} variant="outline" />}
      >
        {local.trigger}
      </DialogTrigger>

      <DialogContent class="sm:max-w-4xl">
        <Show when={local.title || local.description}>
          <DialogHeader>
            <Show when={local.title}>
              <DialogTitle>{local.title}</DialogTitle>
            </Show>
            <Show when={local.description}>
              <DialogDescription>{local.description}</DialogDescription>
            </Show>
          </DialogHeader>
        </Show>

        <Show when={local.children}>
          <div class="-mx-4 max-h-[75vh] overflow-y-auto px-4">
            {local.children}
          </div>
        </Show>

        <Show when={local.footer}>
          <DialogFooter>{local.footer}</DialogFooter>
        </Show>
      </DialogContent>
    </Dialog>
  )
}